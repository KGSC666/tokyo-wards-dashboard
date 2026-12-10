import type { BridgeContract } from '@twf/frame-bridge';
import type { WardId, Year } from '@twf/ward-data';

/**
 * ダッシュボード（ホスト）とウィジェット（iframe）の間の通信契約。
 * 両方のアプリがこの型を import するので、片方だけを変更するとコンパイルエラーになる。
 */

export type ChartKind = 'trend' | 'ranking' | 'foreign' | 'change';

export const CHART_KINDS: readonly ChartKind[] = ['trend', 'ranking', 'foreign', 'change'];

export function isChartKind(value: unknown): value is ChartKind {
    return CHART_KINDS.includes(value as ChartKind);
}

/** ダッシュボード全体で共有する絞り込み条件 */
export interface Filter {
    year: Year;
    /** 選択中の区。null なら区部全体 */
    ward: WardId | null;
}

export type WidgetStatus = { state: 'loading' } | { state: 'ready' } | { state: 'error'; message: string };

/** ウィジェットが対応している操作。ダッシュボードはこれを見てボタンを出し分ける */
export type WidgetAction = 'exportCsv';

export interface WidgetMeta {
    title: string;
    description: string;
    actions: WidgetAction[];
}

export interface WidgetContract extends BridgeContract {
    hostEvents: {
        /** 絞り込み条件が変わった */
        filter: Filter;
    };
    guestEvents: {
        /** 読み込み状態 */
        status: WidgetStatus;
        /** 自己紹介：タイトルと対応している操作 */
        meta: WidgetMeta;
        /** グラフ上で区がクリックされた */
        selectWard: { ward: WardId };
    };
    guestMethods: {
        /** 表示中のデータを CSV で返す */
        exportCsv: (params: undefined) => { filename: string; csv: string };
    };
    // ホスト側が実装するメソッドは今のところない
    hostMethods: Record<never, never>;
}
