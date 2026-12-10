# 東京23区 人口ダッシュボード

東京23区の人口（2020〜2026年、住民基本台帳）を可視化するダッシュボードです。

各グラフは**別のページとして iframe で読み込み**、親ページとの通信には自作のライブラリ **frame-bridge** を使っています。
「複数のプロダクトのグラフを1つの画面に埋め込み、親ページから操作する」という実務でよくある構成を、公開データで再現しました。

![スクリーンショット](docs/screenshot.png)

- デモ：https://tokyo-wards-dashboard.vercel.app/
- 使用技術：React 19 / TypeScript / Mantine 9 / ECharts 6 / Rspack 2 / Vitest / Biome / pnpm workspace

## 見てほしいところ

| | 内容 | 場所 |
| --- | --- | --- |
| 1 | iframe と親ページを型安全につなぐ通信ライブラリ（ハンドシェイク、リクエスト/レスポンス、再接続） | [`packages/frame-bridge`](packages/frame-bridge/src) |
| 2 | 親と子が同じ「契約」の型を import し、通信内容のずれをコンパイル時に検出する | [`packages/widget-contract`](packages/widget-contract/src/index.ts) |
| 3 | 公開統計を転記したデータを、合計値との突き合わせで自動検証してから使う | [`packages/ward-data`](packages/ward-data) |
| 4 | 2つのアプリで共通化した Rspack の設定 | [`rspack.shared.mjs`](rspack.shared.mjs) |

ダッシュボードの UI には Mantine を使っています。更新の多い画面なので、実行時にスタイルを生成する CSS-in-JS ではなく、ビルド時に CSS が確定するライブラリを選びました。Mantine の配布 CSS はビルド済みのため、PostCSS（[`postcss.config.cjs`](apps/dashboard/postcss.config.cjs)）は自分で書く CSS だけに適用しています。グラフ側（iframe）は4枚それぞれが独立したページとして読み込まれるため、UI ライブラリは入れていません。

画面下の「通信ログ」を開くと、親ページとグラフの間でやり取りされるメッセージをその場で確認できます。

## 構成

```mermaid
flowchart LR
  subgraph dashboard["apps/dashboard（親ページ）"]
    state["絞り込み条件<br/>（年・区）"]
    H1["createHost"]
    H2["createHost"]
  end
  subgraph widgets["apps/widgets（iframe）"]
    G1["createGuest<br/>人口の推移"]
    G2["createGuest<br/>区別人口"]
  end
  state -- "filter" --> H1 & H2
  H1 <-- "postMessage" --> G1
  H2 <-- "postMessage" --> G2
  G2 -- "selectWard" --> H2 --> state
```

```
apps/
  dashboard/       親ページ。絞り込み条件を持ち、4枚のカード（iframe）を管理する
  widgets/         iframe の中身。?chart=trend|ranking|foreign|change でグラフを切り替える
packages/
  frame-bridge/    iframe 通信ライブラリ（このリポジトリの中心）
  widget-contract/ dashboard と widgets の間の通信契約（型のみ）
  ward-data/       23区の人口データと、その検証・生成スクリプト
```

**状態は親だけが持ちます。** グラフ上で区をクリックすると、グラフは自分の表示を変えずに `selectWard` を親へ送ります。親が条件を更新して全カードへ `filter` を配り直し、その結果としてクリックしたグラフも含めた全カードが更新されます。状態の持ち主を1か所にすることで、カード同士の表示がずれないようにしています。

## frame-bridge の設計

### 接続の流れ

```mermaid
sequenceDiagram
  participant P as 親ページ（host）
  participant F as iframe（guest）
  P->>P: createHost() で待ち受け開始
  P->>F: src を設定（URL に fb_token を付ける）
  loop welcome が届くまで再送
    F->>P: hello { token, instance }
  end
  P->>P: origin・送信元・token を確認
  P->>F: welcome { sessionId }
  Note over P,F: 以後のメッセージはすべて sessionId 付き
  P->>F: event filter
  F->>P: event status / meta / selectWard
  P->>F: request exportCsv (id: 1)
  F->>P: response (id: 1) { csv }
```

### 設計判断

| 課題 | 対応 | 理由 |
| --- | --- | --- |
| 親は iframe の準備完了のタイミングを正確に知れない | **iframe 側から** hello を送る。welcome が届くまで再送する | 準備ができたことを知っているのは iframe 自身なので、準備できた側から声をかければ取りこぼしが起きない |
| 再送により hello が重複する | hello にページ読み込みごとの `instance` を付け、同じ instance なら同じセッションを返す | 重複のたびに新しいセッションを作ると、送信中のリクエストが無駄に失敗する |
| 同じ origin の iframe が複数ある | `event.source` が自分の iframe か、URL で渡した token を知っているかも確認する | origin だけでは、どの iframe からのメッセージか区別できない |
| 想定外のページからの埋め込み・なりすまし | 許可した origin 以外は無視する。`*` は設定できない。送信先 origin も固定する | iframe が別サイトへ遷移していても、データが漏れないようにする |
| 応答を待つ呼び出しが必要（CSV の取得など） | リクエストに id を付けて応答と対応付ける。タイムアウトあり | 一方通行の通知だけでは「結果を受け取る」処理が書けない |
| iframe の再読み込み | 新しい instance として接続し直し、古いセッションの待機中リクエストは `session-replaced` で失敗させる | 古い応答が新しい画面に混ざらないようにする |
| 接続前に送ったイベント | キューに貯めて、接続した時点で送る | 「接続を待ってから送る」処理を利用側に書かせない |
| リスナーの解除漏れ | 登録と解除で同じ関数参照を使う。`dispose()` で待機中のリクエストもすべて終わらせる | `bind` した関数を渡すと `removeEventListener` が効かず、リークの原因になる |
| 単体で開いたとき | 埋め込まれていなければ `connect()` が `false` を返し、通信なしで表示する | グラフ単体でも確認・共有できるようにする |

### 使い方

```ts
// 共通の契約（両方のアプリが import する）
interface WidgetContract extends BridgeContract {
  hostEvents: { filter: Filter };
  guestEvents: { status: WidgetStatus; selectWard: { ward: WardId } };
  guestMethods: { exportCsv: (p: undefined) => { filename: string; csv: string } };
  hostMethods: Record<never, never>;
}

// 親ページ
const host = createHost<WidgetContract>({ frame: iframe, origin: 'https://widgets.example' });
iframe.src = withBridgeToken('https://widgets.example/?chart=ranking', host.token);
host.on('selectWard', ({ ward }) => setWard(ward)); // ward は WardId 型
const { csv } = await host.request('exportCsv', undefined, { timeoutMs: 3000 });

// iframe 側
const guest = createGuest<WidgetContract>({ allowedOrigins: ['https://dashboard.example'] });
guest.on('filter', render);
guest.handle('exportCsv', () => ({ filename: 'data.csv', csv }));
await guest.connect();
```

### テスト

ブラウザの postMessage の振る舞い（`event.origin` は送り手の origin、`targetOrigin` が違えば届かない、配送は非同期で構造化複製される）を再現した [テスト用の window](packages/frame-bridge/test/fake-window.ts) を作り、次のようなケースを確認しています。

- ホストより先に iframe が動き出しても、再送によって接続できる
- 想定外の origin・誤った token・許可していない親からの接続を拒否する
- 同じ origin の iframe が2つあっても、メッセージが混ざらない
- 応答がなければタイムアウトし、iframe を再読み込みすると古いリクエストは失敗する
- `dispose()` でリスナーが残らない

## データ

出典：東京都総務局統計部「[住民基本台帳による東京都の世帯と人口](https://www.toukei.metro.tokyo.lg.jp/juukiy/jy-index.htm)」（CC BY 4.0）。各年1月1日現在の「区市町村、日本人、外国人別人口」をもとに作成しました。

統計表の値を [`raw-population.txt`](packages/ward-data/raw-population.txt) に転記し、[`build-data.mjs`](packages/ward-data/scripts/build-data.mjs) が次の点を検証してから TypeScript のデータを生成します。

1. 23区が過不足なく、統計表と同じ順に並んでいる
2. 23区の合計が統計表の「区部」の値と一致する（総数・日本人・外国人の3列すべて）
3. すべての行で「総数 = 日本人 + 外国人」が成り立つ

転記ミスがあると、どの年のどの値が合わないかを表示して生成を止めます。詳しくは [SOURCES.md](packages/ward-data/SOURCES.md) を参照してください。

## 開発

Node.js 20 以上と pnpm が必要です。

```bash
pnpm install
pnpm dev        # dashboard: http://localhost:3000 / widgets: http://localhost:3001
pnpm test       # Vitest
pnpm typecheck  # tsc
pnpm lint       # Biome
pnpm build      # dist/ にまとめて出力（dashboard を /、widgets を /widgets/ に配置）
pnpm preview    # dist/ を http://localhost:4173 で確認
```

開発時は dashboard と widgets を**別のポート＝別の origin** で動かしています。本番では同じ origin に置きますが、開発中から origin の確認を含めた本番に近い条件で通信を確かめられるようにしています。

| 環境変数 | 対象 | 説明 |
| --- | --- | --- |
| `WIDGETS_URL` | dashboard | ウィジェットの URL。既定は開発時 `http://localhost:3001/`、本番 `/widgets/` |
| `ALLOWED_PARENT_ORIGINS` | widgets | 埋め込みを許可する親の origin（カンマ区切り）。既定は開発時 `http://localhost:3000`、本番は同じ origin のみ |

## 今後やりたいこと

- iframe の中身の高さに合わせて、カードの高さを自動で調整する
- ホスト側から複数のウィジェットへまとめて送る API
- Playwright による E2E テスト（別 origin 構成での接続・CSV 取得・再接続）
