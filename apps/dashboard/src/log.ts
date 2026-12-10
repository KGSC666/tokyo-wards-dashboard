import { useSyncExternalStore } from 'react';

/** 画面下部の「通信ログ」に表示する1行 */
export interface LogEntry {
    id: number;
    time: string;
    card: string;
    direction: '→' | '←' | '•';
    label: string;
    detail?: string;
}

const MAX = 80;
let entries: LogEntry[] = [];
let seq = 0;
const subscribers = new Set<() => void>();

export function log(card: string, direction: LogEntry['direction'], label: string, detail?: unknown) {
    const time = new Date().toLocaleTimeString('ja-JP', { hour12: false });
    const text = detail === undefined ? undefined : JSON.stringify(detail);
    entries = [{ id: ++seq, time, card, direction, label, detail: text }, ...entries].slice(0, MAX);
    for (const fn of subscribers) fn();
}

export function clearLog() {
    entries = [];
    for (const fn of subscribers) fn();
}

export function useLog(): LogEntry[] {
    return useSyncExternalStore(
        (fn) => {
            subscribers.add(fn);
            return () => subscribers.delete(fn);
        },
        () => entries,
    );
}
