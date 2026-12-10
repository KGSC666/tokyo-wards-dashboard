// 自分で書く CSS で、Mantine の拡張構文を使えるようにする。
// https://mantine.dev/styles/postcss-preset/
//
//   padding: rem(16px);              → calc(1rem * var(--mantine-scale))
//   @mixin hover { ... }             → ホバーできる端末では :hover、タッチ端末では :active
//   @mixin dark { ... }              → ダークモードのときだけ適用
//   @mixin smaller-than 48em { ... } → @media (max-width: 47.99375em)
//
// ブレークポイントは Mantine の既定値に合わせて em で書く：
//   xs 36em / sm 48em / md 62em / lg 75em / xl 88em
// （$mantine-breakpoint-sm のような変数は Biome が SCSS 構文としてエラーにするため使わない）
module.exports = {
    plugins: {
        'postcss-preset-mantine': {},
    },
};
