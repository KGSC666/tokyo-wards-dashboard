// 2つのアプリのビルド結果を1つのサイトにまとめる。
//   dist/          ← apps/dashboard/dist
//   dist/widgets/  ← apps/widgets/dist
// 本番では同じ origin に置くので、ウィジェットは「自分と同じ origin の親」だけを許可すればよい。
import { cpSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'dist');
const dashboard = resolve(root, 'apps/dashboard/dist');
const widgets = resolve(root, 'apps/widgets/dist');

for (const dir of [dashboard, widgets]) {
    if (!existsSync(dir)) throw new Error(`${dir} がありません。先に各アプリをビルドしてください`);
}

rmSync(out, { recursive: true, force: true });
cpSync(dashboard, out, { recursive: true });
cpSync(widgets, resolve(out, 'widgets'), { recursive: true });
console.log('dist/ にまとめました');
