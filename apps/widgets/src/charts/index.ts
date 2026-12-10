import {
    FIRST_YEAR,
    foreignShare,
    growthRate,
    POPULATION,
    recordsOf,
    WARD_AREA_TOTAL,
    type WardId,
    wardName,
    YEARS,
    type Year,
} from '@twf/ward-data';
import type { ChartKind, Filter, WidgetMeta } from '@twf/widget-contract';
import type { EChartsCoreOption } from 'echarts/core';
import { COLORS, FONT, formatMan, formatPeople, formatPercent, toCsv } from './theme';

export interface ChartSpec {
    meta: WidgetMeta;
    option: EChartsCoreOption;
    /** 空なら「表示できるデータがない」状態 */
    emptyMessage?: string;
    csv: () => { filename: string; csv: string };
}

const base = {
    textStyle: { fontFamily: FONT, color: COLORS.ink },
    animationDuration: 300,
    animationDurationUpdate: 300,
};

const tooltip = {
    backgroundColor: '#ffffff',
    borderColor: COLORS.grid,
    textStyle: { color: COLORS.ink, fontSize: 12 },
};

const index = (value: number, origin: number) => (value / origin) * 100;

// ---- 人口の推移（2020年 = 100 とした指数） ----------------------------------------
function trend({ year, ward }: Filter): ChartSpec {
    type Line = { name: string; color: string; values: number[]; width: number };
    const lines: Line[] = ward
        ? [
              {
                  name: '区部全体',
                  color: COLORS.base,
                  values: YEARS.map((y) => WARD_AREA_TOTAL[y][0]),
                  width: 2,
              },
              {
                  name: wardName(ward),
                  color: COLORS.accent,
                  values: YEARS.map((y) => POPULATION[y][ward][0]),
                  width: 3,
              },
          ]
        : [
              { name: '日本人', color: COLORS.base, values: YEARS.map((y) => WARD_AREA_TOTAL[y][1]), width: 2 },
              { name: '外国人', color: COLORS.accent, values: YEARS.map((y) => WARD_AREA_TOTAL[y][2]), width: 3 },
          ];

    return {
        meta: {
            title: ward ? `${wardName(ward)}と区部全体の人口推移` : '区部の日本人・外国人人口の推移',
            description: `${FIRST_YEAR}年を100とした指数。各年1月1日現在`,
            actions: ['exportCsv'],
        },
        option: {
            ...base,
            grid: { left: 44, right: 16, top: 36, bottom: 28 },
            legend: { top: 0, left: 0, itemWidth: 14, itemHeight: 3, icon: 'rect', textStyle: { color: COLORS.muted } },
            tooltip: {
                ...tooltip,
                trigger: 'axis',
                valueFormatter: (v: unknown) => (typeof v === 'number' ? v.toFixed(1) : String(v)),
            },
            xAxis: {
                type: 'category',
                data: YEARS.map(String),
                axisLine: { lineStyle: { color: COLORS.grid } },
                axisTick: { show: false },
                axisLabel: { color: COLORS.muted },
            },
            yAxis: {
                type: 'value',
                scale: true,
                splitLine: { lineStyle: { color: COLORS.grid } },
                axisLabel: { color: COLORS.muted },
            },
            series: lines.map((l, i) => ({
                name: l.name,
                type: 'line',
                data: l.values.map((v) => Number(index(v, l.values[0] as number).toFixed(2))),
                symbolSize: 6,
                lineStyle: { width: l.width, color: l.color },
                itemStyle: { color: l.color },
                emphasis: { focus: 'series' },
                // 選択中の年に縦線を引く（1本目の系列にだけ付ける）
                ...(i === 0 && {
                    markLine: {
                        silent: true,
                        symbol: 'none',
                        label: { show: false },
                        lineStyle: { color: COLORS.muted, type: 'dashed' },
                        data: [{ xAxis: String(year) }],
                    },
                }),
            })),
        },
        csv: () => ({
            filename: `trend_${ward ?? 'all'}.csv`,
            csv: toCsv([
                ['年', ...lines.map((l) => `${l.name}（人）`), ...lines.map((l) => `${l.name}（指数）`)],
                ...YEARS.map((y, i) => [
                    y,
                    ...lines.map((l) => l.values[i] as number),
                    ...lines.map((l) => index(l.values[i] as number, l.values[0] as number).toFixed(2)),
                ]),
            ]),
        }),
    };
}

// ---- 横棒グラフ（区ごとの値を大きい順に並べる）の共通部分 ------------------------
interface BarRow {
    id: WardId;
    name: string;
    value: number;
}

function horizontalBars(
    rows: BarRow[],
    { ward }: Filter,
    opts: {
        format: (v: number) => string;
        axisFormat: (v: number) => string;
        color?: (row: BarRow) => string;
        /** 基準線（区部全体の値など）。説明はカードの description に書く */
        markLine?: { value: number };
    },
): EChartsCoreOption {
    const sorted = [...rows].sort((a, b) => b.value - a.value);
    return {
        ...base,
        grid: { left: 64, right: 56, top: 8, bottom: 20 },
        tooltip: {
            ...tooltip,
            trigger: 'item',
            formatter: (p: { name: string; value: number }) => `${p.name}<br/><b>${opts.format(p.value)}</b>`,
        },
        xAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: COLORS.grid } },
            axisLabel: { color: COLORS.muted, formatter: opts.axisFormat },
        },
        yAxis: {
            type: 'category',
            inverse: true,
            data: sorted.map((r) => r.name),
            axisTick: { show: false },
            axisLine: { lineStyle: { color: COLORS.grid } },
            axisLabel: {
                fontSize: 10,
                color: COLORS.muted,
                // 選択中の区のラベルだけ強調する
                formatter: (name: string) => (ward && name === wardName(ward) ? `{hl|${name}}` : name),
                rich: { hl: { color: COLORS.accent, fontWeight: 'bold', fontSize: 10 } },
            },
        },
        series: [
            {
                type: 'bar',
                barCategoryGap: '25%',
                cursor: 'pointer',
                data: sorted.map((r) => ({
                    name: r.name,
                    value: r.value,
                    wardId: r.id,
                    itemStyle: {
                        color: r.id === ward ? COLORS.accent : (opts.color?.(r) ?? COLORS.bar),
                        borderRadius: 2,
                    },
                })),
                label: {
                    show: true,
                    position: 'right',
                    fontSize: 10,
                    color: COLORS.muted,
                    formatter: (p: { value: number; data: { wardId: WardId } }) =>
                        p.data.wardId === ward ? opts.format(p.value) : '',
                },
                ...(opts.markLine && {
                    markLine: {
                        silent: true,
                        symbol: 'none',
                        lineStyle: { color: COLORS.base, type: 'dashed' },
                        label: { show: false },
                        data: [{ xAxis: opts.markLine.value }],
                    },
                }),
            },
        ],
    };
}

// ---- 区別人口ランキング ------------------------------------------------------
function ranking(filter: Filter): ChartSpec {
    const rows = recordsOf(filter.year).map((r) => ({ id: r.id, name: r.name, value: r.total }));
    return {
        meta: {
            title: `区別人口（${filter.year}年）`,
            description: '各年1月1日現在。クリックで区を選択',
            actions: ['exportCsv'],
        },
        option: horizontalBars(rows, filter, { format: formatPeople, axisFormat: formatMan }),
        csv: () => ({
            filename: `population_${filter.year}.csv`,
            csv: toCsv([
                ['区', '総数（人）', '日本人（人）', '外国人（人）'],
                ...recordsOf(filter.year).map((r) => [r.name, r.total, r.japanese, r.foreign]),
            ]),
        }),
    };
}

// ---- 外国人の割合 ------------------------------------------------------------
function foreign(filter: Filter): ChartSpec {
    const { year } = filter;
    const rows = recordsOf(year).map((r) => ({ id: r.id, name: r.name, value: foreignShare(r.id, year) }));
    const [areaTotal, , areaForeign] = WARD_AREA_TOTAL[year];
    const average = (areaForeign / areaTotal) * 100;
    return {
        meta: {
            title: `外国人住民の割合（${year}年）`,
            description: `破線は区部全体（${formatPercent(average)}）`,
            actions: ['exportCsv'],
        },
        option: horizontalBars(rows, filter, {
            format: (v) => formatPercent(v),
            axisFormat: (v) => `${v}%`,
            markLine: { value: average },
        }),
        csv: () => ({
            filename: `foreign_share_${year}.csv`,
            csv: toCsv([
                ['区', '外国人（人）', '総数（人）', '割合（%）'],
                ...recordsOf(year).map((r) => [r.name, r.foreign, r.total, ((r.foreign / r.total) * 100).toFixed(2)]),
            ]),
        }),
    };
}

// ---- 前年からの増減率 ----------------------------------------------------------
function change(filter: Filter): ChartSpec {
    const { year } = filter;
    const prev = (year - 1) as Year;
    const meta: WidgetMeta = {
        title: `人口の前年比（${prev}→${year}年）`,
        description: '各年1月1日現在の比較',
        actions: ['exportCsv'],
    };
    if (year === FIRST_YEAR) {
        return {
            meta: { ...meta, title: '人口の前年比', actions: [] },
            option: { ...base },
            emptyMessage: `${FIRST_YEAR}年は前年のデータがないため表示できません`,
            csv: () => ({ filename: 'change.csv', csv: toCsv([['区', '増減率（%）']]) }),
        };
    }
    const rows = recordsOf(year).map((r) => ({ id: r.id, name: r.name, value: growthRate(r.id, prev, year) }));
    return {
        meta,
        option: horizontalBars(rows, filter, {
            format: (v) => `${v > 0 ? '+' : ''}${formatPercent(v, 2)}`,
            axisFormat: (v) => `${v}%`,
            color: (r) => (r.value >= 0 ? '#9fc3b2' : '#e0b29e'),
        }),
        csv: () => ({
            filename: `change_${prev}_${year}.csv`,
            csv: toCsv([
                ['区', `${prev}年（人）`, `${year}年（人）`, '増減率（%）'],
                ...rows.map((r) => [r.name, POPULATION[prev][r.id][0], POPULATION[year][r.id][0], r.value.toFixed(3)]),
            ]),
        }),
    };
}

const builders: Record<ChartKind, (filter: Filter) => ChartSpec> = { trend, ranking, foreign, change };

export function buildChart(kind: ChartKind, filter: Filter): ChartSpec {
    return builders[kind](filter);
}
