import { createConfig } from '../../rspack.shared.mjs';

export default createConfig({
    appDir: import.meta.dirname,
    title: 'Widget',
    port: 3001,
    publicPath: '/widgets/',
    env: (isDev) => ({
        // 埋め込みを許可する親ページの origin（カンマ区切り）。空なら自分と同じ origin のみ
        ALLOWED_PARENT_ORIGINS: process.env.ALLOWED_PARENT_ORIGINS ?? (isDev ? 'http://localhost:3000' : ''),
    }),
});
