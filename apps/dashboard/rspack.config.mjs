import { createConfig } from '../../rspack.shared.mjs';

export default createConfig({
    appDir: import.meta.dirname,
    title: '東京23区 人口ダッシュボード',
    port: 3000,
    publicPath: '/',
    // Mantine の CSS 拡張（@mixin hover / rem() など）を使えるようにする。設定は postcss.config.cjs
    postcss: true,
    env: (isDev) => ({
        // ウィジェット（iframe）の URL。開発時は別ポート＝別 origin で動かし、本番と同じ条件で通信を確認する
        WIDGETS_URL: process.env.WIDGETS_URL ?? (isDev ? 'http://localhost:3001/' : '/widgets/'),
    }),
});
