import { describe, expect, it } from 'vitest';
import { foreignShare, growthRate, POPULATION, recordsOf, WARD_AREA_TOTAL, WARDS, YEARS } from '../src';

describe('population data', () => {
    it.each(YEARS)('%i: 23区の合計が区部の値と一致する', (year) => {
        const rows = recordsOf(year);
        expect(rows).toHaveLength(23);
        const sum = rows.reduce<[number, number, number]>(
            ([t, j, f], r) => [t + r.total, j + r.japanese, f + r.foreign],
            [0, 0, 0],
        );
        expect(sum).toEqual([...WARD_AREA_TOTAL[year]]);
    });

    it('すべての行で 総数 = 日本人 + 外国人', () => {
        for (const year of YEARS) {
            for (const { id } of WARDS) {
                const [t, j, f] = POPULATION[year][id];
                expect(t).toBe(j + f);
            }
        }
    });

    it('派生値を計算できる', () => {
        expect(growthRate('kita', 2025, 2026)).toBeCloseTo(((367432 - 362089) / 362089) * 100, 10);
        expect(foreignShare('shinjuku', 2026)).toBeCloseTo((51357 / 355125) * 100, 10);
    });
});
