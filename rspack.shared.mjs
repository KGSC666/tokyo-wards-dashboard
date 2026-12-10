// 2つのアプリ（dashboard / widgets）で共通の Rspack 設定。
// アプリごとの違い（ポート・公開パス・注入する環境変数）だけを引数で受け取る。
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

/**
 * @param {object} options
 * @param {string} options.appDir   アプリのディレクトリ（import.meta.dirname）
 * @param {string} options.title    HTML の <title>
 * @param {number} options.port     開発サーバーのポート
 * @param {string} options.publicPath 本番ビルドの公開パス（例: "/" や "/widgets/"）
 * @param {(isDev: boolean) => Record<string, string>} options.env  ビルド時に埋め込む値（process.env.XXX で参照）
 * @param {boolean} [options.postcss] 自分で書いた CSS に PostCSS を通すか（アプリ側に postcss.config.cjs が必要）
 */
export function createConfig({ appDir, title, port, publicPath, env, postcss = false }) {
    // Rspack 関連のパッケージは各アプリの依存関係なので、ルートからではなくアプリの場所から読み込む
    const requireFromApp = createRequire(resolve(appDir, 'package.json'));
    const { rspack } = requireFromApp('@rspack/core');
    const { ReactRefreshRspackPlugin } = requireFromApp('@rspack/plugin-react-refresh');

    return (_, argv) => {
        const isDev = argv.mode !== 'production' && process.env.NODE_ENV !== 'production';

        /** @type {import('@rspack/core').Configuration} */
        const config = {
            mode: isDev ? 'development' : 'production',
            context: appDir,
            entry: { main: './src/main.tsx' },
            output: {
                path: resolve(appDir, 'dist'),
                publicPath: isDev ? '/' : publicPath,
                filename: isDev ? '[name].js' : 'assets/[name].[contenthash:8].js',
                cssFilename: isDev ? '[name].css' : 'assets/[name].[contenthash:8].css',
                clean: true,
            },
            resolve: {
                extensions: ['.tsx', '.ts', '.js'],
            },
            devtool: isDev ? 'eval-cheap-module-source-map' : 'source-map',
            module: {
                // CSS Modules を `import classes from './X.module.css'` の形で読み込めるようにする（Mantine の公式ドキュメントと同じ書き方）
                parser: { 'css/auto': { namedExports: false } },
                rules: [
                    {
                        test: /\.tsx?$/,
                        exclude: /node_modules/,
                        loader: 'builtin:swc-loader',
                        /** @type {import('@rspack/core').SwcLoaderOptions} */
                        options: {
                            jsc: {
                                parser: { syntax: 'typescript', tsx: true },
                                transform: { react: { runtime: 'automatic', development: isDev, refresh: isDev } },
                            },
                            env: { targets: 'chrome >= 100, safari >= 15, firefox >= 100' },
                        },
                        type: 'javascript/auto',
                    },
                    // Rspack 2 のネイティブ CSS。*.module.css は CSS Modules として扱われる
                    // node_modules の CSS（Mantine など）はビルド済みなので、そのまま読み込む
                    { test: /\.css$/, include: /node_modules/, type: 'css/auto' },
                    // 自分で書いた CSS は PostCSS を通す（Mantine の @mixin や rem() などを普通の CSS に変換する）
                    {
                        test: /\.css$/,
                        exclude: /node_modules/,
                        type: 'css/auto',
                        use: postcss ? [{ loader: requireFromApp.resolve('postcss-loader') }] : [],
                    },
                ],
            },
            plugins: [
                new rspack.HtmlRspackPlugin({ title, template: resolve(appDir, 'index.html') }),
                new rspack.DefinePlugin(
                    Object.fromEntries(
                        Object.entries(env(isDev)).map(([k, v]) => [`process.env.${k}`, JSON.stringify(v)]),
                    ),
                ),
                isDev && new ReactRefreshRspackPlugin(),
            ].filter(Boolean),
            optimization: {
                splitChunks: { chunks: 'all' },
            },
            performance: { hints: false },
            devServer: {
                port,
                hot: true,
                historyApiFallback: true,
                headers: { 'Access-Control-Allow-Origin': '*' },
            },
        };
        return config;
    };
}
