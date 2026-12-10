/** グラフで使う色。ダッシュボード側の CSS 変数と揃えている */
export const COLORS = {
    ink: '#1c2430',
    muted: '#6b7685',
    grid: '#e6e9ee',
    bar: '#c7ced8',
    accent: '#d1452a',
    base: '#2f5d8a',
    positive: '#2f7a5b',
    negative: '#b8562f',
} as const;

export const FONT = '"Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';

export const formatPeople = (n: number) => `${n.toLocaleString('ja-JP')}人`;
export const formatMan = (n: number) => `${Math.round(n / 10000)}万`;
export const formatPercent = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

const BOM = String.fromCharCode(0xfeff);

export function toCsv(rows: (string | number)[][]): string {
    const escapeCell = (v: string | number) => {
        const s = String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // Excel で文字化けしないよう BOM を付ける
    return `${BOM}${rows.map((r) => r.map(escapeCell).join(',')).join('\n')}\n`;
}
