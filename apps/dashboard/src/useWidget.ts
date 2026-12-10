import { BridgeError, createHost, type HostConnection, withBridgeToken } from '@twf/frame-bridge';
import type { WardId } from '@twf/ward-data';
import type { ChartKind, Filter, WidgetContract, WidgetMeta, WidgetStatus } from '@twf/widget-contract';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { log } from './log';

export const WIDGETS_BASE = new URL(process.env.WIDGETS_URL, window.location.href);

export function widgetUrl(kind: ChartKind, params: Record<string, string> = {}): string {
    const url = new URL(WIDGETS_BASE);
    url.searchParams.set('chart', kind);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return url.toString();
}

type Connection = 'connecting' | 'connected' | 'failed';

/**
 * 1枚のカード（iframe）との接続を管理する。
 *
 * 流れ：
 *   1. iframe を src なしで描画しておく
 *   2. createHost で待ち受けを始めてから src を設定する（トークンは URL で渡す）
 *   3. ゲストから hello が届いたら接続完了 → 現在の filter を送る
 *   4. 以後、filter が変わるたびに送る。ゲストからは status / meta / selectWard が届く
 */
export function useWidget(
    kind: ChartKind,
    iframe: RefObject<HTMLIFrameElement | null>,
    filter: Filter,
    onSelectWard: (ward: WardId) => void,
) {
    const [connection, setConnection] = useState<Connection>('connecting');
    const [status, setStatus] = useState<WidgetStatus>({ state: 'loading' });
    const [meta, setMeta] = useState<WidgetMeta | null>(null);
    const host = useRef<HostConnection<WidgetContract> | null>(null);

    // 最新の値を ref に置き、接続を張り直さずにコールバックから参照する
    const filterRef = useRef(filter);
    filterRef.current = filter;
    const selectRef = useRef(onSelectWard);
    selectRef.current = onSelectWard;

    useEffect(() => {
        const frame = iframe.current;
        if (!frame) return;
        const card = kind;
        const origin = WIDGETS_BASE.origin;
        const conn = createHost<WidgetContract>({ frame, origin });
        host.current = conn;
        setConnection('connecting');
        setStatus({ state: 'loading' });

        const offs = [
            conn.onConnect((sessionId) => {
                log(card, '•', '接続', { sessionId });
                setConnection('connected');
                conn.emit('filter', filterRef.current);
                log(card, '→', 'filter', filterRef.current);
            }),
            conn.on('status', (s) => {
                log(card, '←', 'status', s);
                setStatus(s);
            }),
            conn.on('meta', (m) => {
                log(card, '←', 'meta', { title: m.title, actions: m.actions });
                setMeta(m);
            }),
            conn.on('selectWard', ({ ward }) => {
                log(card, '←', 'selectWard', { ward });
                selectRef.current(ward);
            }),
        ];

        conn.ready.catch((e) => {
            if (e instanceof BridgeError && e.code === 'disposed') return;
            log(card, '•', '接続できませんでした', e instanceof Error ? e.message : String(e));
            setConnection('failed');
        });

        // 待ち受けを始めてから読み込む
        frame.src = withBridgeToken(widgetUrl(kind), conn.token);

        return () => {
            for (const off of offs) off();
            conn.dispose();
            host.current = null;
        };
    }, [kind, iframe]);

    // filter が変わったら送る（未接続のときは接続時に onConnect で送る）
    useEffect(() => {
        const conn = host.current;
        if (!conn?.connected) return;
        conn.emit('filter', filter);
        log(kind, '→', 'filter', filter);
    }, [filter, kind]);

    const exportCsv = useCallback(async () => {
        const conn = host.current;
        if (!conn) return;
        log(kind, '→', 'request exportCsv');
        const { filename, csv } = await conn.request('exportCsv', undefined, { timeoutMs: 3000 });
        log(kind, '←', 'response exportCsv', { filename, bytes: csv.length });
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: filename });
        a.click();
        URL.revokeObjectURL(url);
    }, [kind]);

    /**
     * iframe の中身だけを再読み込みする。
     * ホスト側の接続はそのままで、ゲストが新しい hello を送ってくるので、新しいセッションとしてつながり直す。
     */
    const reload = useCallback(() => {
        const frame = iframe.current;
        if (!frame) return;
        log(kind, '•', 'iframe を再読み込み');
        setConnection('connecting');
        setStatus({ state: 'loading' });
        // 同じ URL を設定し直すと iframe が再読み込みされる
        const src = frame.src;
        frame.src = src;
    }, [iframe, kind]);

    return { connection, status, meta, exportCsv, reload };
}
