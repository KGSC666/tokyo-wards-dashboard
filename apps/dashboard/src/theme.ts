import { createTheme } from '@mantine/core';

const FONT = '"Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';

/** グラフ側（apps/widgets/src/charts/theme.ts）と揃えた色 */
export const COLORS = {
    paper: '#f4f2ee',
    accent: '#d1452a',
    base: '#2f5d8a',
    ok: '#2f7a5b',
    warn: '#d9a441',
} as const;

export const theme = createTheme({
    fontFamily: FONT,
    fontFamilyMonospace: 'ui-monospace, "SF Mono", Menlo, monospace',
    headings: { fontFamily: FONT, fontWeight: '800' },
    primaryColor: 'dark',
    defaultRadius: 'md',
});
