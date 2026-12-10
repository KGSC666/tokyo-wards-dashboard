// raw-population.txt（統計表から転記した値）を検証し、src/population.ts を生成する。
//
// 転記ミスを防ぐため、年ごとに次の3点を検証し、1つでも合わなければ生成を中止する。
//   1. 23区がすべて、決まった順番で揃っていること
//   2. 23区の合計が、統計表に載っている「区部」の値と一致すること（総数・日本人・外国人の3列すべて）
//   3. 各行で 総数 = 日本人 + 外国人 が成り立つこと
//
// 使い方: node packages/ward-data/scripts/build-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const WARD_IDS = {
    千代田区: 'chiyoda',
    中央区: 'chuo',
    港区: 'minato',
    新宿区: 'shinjuku',
    文京区: 'bunkyo',
    台東区: 'taito',
    墨田区: 'sumida',
    江東区: 'koto',
    品川区: 'shinagawa',
    目黒区: 'meguro',
    大田区: 'ota',
    世田谷区: 'setagaya',
    渋谷区: 'shibuya',
    中野区: 'nakano',
    杉並区: 'suginami',
    豊島区: 'toshima',
    北区: 'kita',
    荒川区: 'arakawa',
    板橋区: 'itabashi',
    練馬区: 'nerima',
    足立区: 'adachi',
    葛飾区: 'katsushika',
    江戸川区: 'edogawa',
};
const WARD_NAMES = Object.keys(WARD_IDS);

/** @returns {Map<number, { total: number[], wards: { name: string, values: number[] }[] }>} */
function parse(text) {
    const years = new Map();
    let current = null;
    for (const raw of text.split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith('#')) {
            current = { total: null, wards: [] };
            years.set(Number(line.slice(1)), current);
            continue;
        }
        const [name, ...rest] = line.split(',');
        const values = rest.map(Number);
        if (values.length !== 3 || values.some((v) => !Number.isInteger(v))) {
            throw new Error(`数値として読めない行があります: "${line}"`);
        }
        if (name === '区部') current.total = values;
        else current.wards.push({ name, values });
    }
    return years;
}

function validate(year, { total, wards }) {
    const errors = [];
    const names = wards.map((w) => w.name);
    if (names.join() !== WARD_NAMES.join()) errors.push('23区の並び・過不足が想定と異なる');
    if (!total) errors.push('区部の行がない');
    for (const [i, label] of ['総数', '日本人', '外国人'].entries()) {
        const sum = wards.reduce((acc, w) => acc + w.values[i], 0);
        if (total && sum !== total[i]) errors.push(`${label}: 23区の合計 ${sum} ≠ 区部 ${total[i]}`);
    }
    for (const { name, values } of [{ name: '区部', values: total ?? [0, 0, 0] }, ...wards]) {
        const [t, j, f] = values;
        if (t !== j + f) errors.push(`${name}: 総数 ${t} ≠ 日本人 ${j} + 外国人 ${f}`);
    }
    if (errors.length) {
        throw new Error(`${year}年のデータに不整合があります:\n  - ${errors.join('\n  - ')}`);
    }
}

function render(years) {
    const ys = [...years.keys()].sort((a, b) => a - b);
    const tuple = (v) => `[${v.join(', ')}]`;
    const lines = [
        '// このファイルは scripts/build-data.mjs で生成しています。直接編集しないでください。',
        '// 出典: 東京都総務局統計部「住民基本台帳による東京都の世帯と人口」（各年1月1日現在）結果の概要 表1',
        '// ライセンス: CC BY 4.0（詳細は packages/ward-data/SOURCES.md）',
        '',
        `export const YEARS = [${ys.join(', ')}] as const;`,
        'export type Year = (typeof YEARS)[number];',
        '',
        'export const WARDS = [',
        ...WARD_NAMES.map((n) => `  { id: '${WARD_IDS[n]}', name: '${n}' },`),
        '] as const;',
        "export type WardId = (typeof WARDS)[number]['id'];",
        '',
        '/** [総数, 日本人, 外国人] */',
        'export type PopulationTuple = readonly [total: number, japanese: number, foreign: number];',
        '',
        '/** 年 → 区部（23区）合計 */',
        'export const WARD_AREA_TOTAL: Record<Year, PopulationTuple> = {',
        ...ys.map((y) => `  ${y}: ${tuple(years.get(y).total)},`),
        '};',
        '',
        '/** 年 → 区ID → 人口 */',
        'export const POPULATION: Record<Year, Record<WardId, PopulationTuple>> = {',
        ...ys.flatMap((y) => [
            `  ${y}: {`,
            ...years.get(y).wards.map((w) => `    ${WARD_IDS[w.name]}: ${tuple(w.values)},`),
            '  },',
        ]),
        '};',
        '',
    ];
    return lines.join('\n');
}

const years = parse(readFileSync(resolve(root, 'raw-population.txt'), 'utf8'));
for (const [year, data] of years) validate(year, data);
writeFileSync(resolve(root, 'src/population.ts'), render(years));
console.log(`OK: ${[...years.keys()].join(', ')} 年分を検証し、src/population.ts を生成しました`);
