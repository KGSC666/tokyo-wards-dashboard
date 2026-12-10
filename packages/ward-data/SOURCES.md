# データの出典

このパッケージの人口データは、以下の公開統計をもとに作成しています。

- 出典：東京都総務局統計部「住民基本台帳による東京都の世帯と人口」
  - 一覧：https://www.toukei.metro.tokyo.lg.jp/juukiy/jy-index.htm
  - 使用した表：各年の「結果の概要」表1「区市町村、日本人、外国人別人口」（各年1月1日現在）
    - 2020年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2020/jy20qf0001.pdf
    - 2021年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2021/jy21qf0001.pdf
    - 2022年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2022/jy22qf0001.pdf
    - 2023年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2023/jy23qf0001.pdf
    - 2024年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2024/jy24qf0001.pdf
    - 2025年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2025/jy25qf0001.pdf
    - 2026年：https://www.toukei.metro.tokyo.lg.jp/juukiy/2026/jy26qf0001.pdf
- ライセンス：クリエイティブ・コモンズ 表示 4.0 国際（CC BY 4.0）

## 加工の内容

- 23区と区部合計の「総数・日本人・外国人」の3列だけを抜き出し、`raw-population.txt` に転記しました。
- `scripts/build-data.mjs` が、年ごとに次の3点を検証してから `src/population.ts` を生成します。
  1. 23区が過不足なく、統計表と同じ順に並んでいること
  2. 23区の合計が「区部」の値と一致すること（3列すべて）
  3. すべての行で「総数 = 日本人 + 外国人」が成り立つこと

データを追加・修正したときは `pnpm data` で再生成してください。検証に失敗した場合は、どの年のどの値が合わないかが表示されます。
