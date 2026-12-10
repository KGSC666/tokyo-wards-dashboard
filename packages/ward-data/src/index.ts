import { POPULATION, type PopulationTuple, WARD_AREA_TOTAL, WARDS, type WardId, YEARS, type Year } from './population';

export type { PopulationTuple, WardId, Year };
export { POPULATION, WARD_AREA_TOTAL, WARDS, YEARS };

export const FIRST_YEAR = YEARS[0];
export const LATEST_YEAR = YEARS[YEARS.length - 1] as Year;

export interface WardRecord {
    id: WardId;
    name: string;
    total: number;
    japanese: number;
    foreign: number;
}

const NAMES = new Map<WardId, string>(WARDS.map((w) => [w.id, w.name]));

export function isYear(value: unknown): value is Year {
    return (YEARS as readonly unknown[]).includes(value);
}

export function isWardId(value: unknown): value is WardId {
    return typeof value === 'string' && NAMES.has(value as WardId);
}

export function wardName(id: WardId): string {
    return NAMES.get(id) ?? id;
}

/** 指定した年の23区の人口（区の並びは統計表と同じ） */
export function recordsOf(year: Year): WardRecord[] {
    return WARDS.map(({ id, name }) => {
        const [total, japanese, foreign] = POPULATION[year][id];
        return { id, name, total, japanese, foreign };
    });
}

/** from 年 → to 年 の増減率（%） */
export function growthRate(id: WardId, from: Year, to: Year): number {
    const a = POPULATION[from][id][0];
    const b = POPULATION[to][id][0];
    return ((b - a) / a) * 100;
}

/** 外国人の割合（%） */
export function foreignShare(id: WardId, year: Year): number {
    const [total, , foreign] = POPULATION[year][id];
    return (foreign / total) * 100;
}

export const SOURCE = {
    title: '東京都総務局統計部「住民基本台帳による東京都の世帯と人口」',
    url: 'https://www.toukei.metro.tokyo.lg.jp/juukiy/jy-index.htm',
    license: 'CC BY 4.0',
    note: '各年1月1日現在。結果の概要 表1「区市町村、日本人、外国人別人口」をもとに作成',
} as const;
