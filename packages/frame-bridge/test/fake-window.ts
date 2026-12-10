import type { MessageEventLike, MessageHost, MessageTarget } from '../src/types';

/**
 * テスト用の最小限の window。
 * ブラウザの postMessage と同じく、
 *   - 受け取り側の event.origin は「送った側の origin」
 *   - event.source は「受け取り側から見た送り手の参照」
 *   - targetOrigin が受け取り側の origin と違えば届かない
 *   - 配送は非同期、データは構造化複製される
 * という振る舞いを再現する。
 */
export class FakeWindow implements MessageHost {
    private readonly listeners = new Set<(e: MessageEventLike) => void>();
    /** 他の window から見た、この window への参照 */
    private readonly refs = new Map<FakeWindow, MessageTarget>();

    constructor(readonly origin: string) {}

    addEventListener(_type: 'message', listener: (e: MessageEventLike) => void): void {
        this.listeners.add(listener);
    }

    removeEventListener(_type: 'message', listener: (e: MessageEventLike) => void): void {
        this.listeners.delete(listener);
    }

    get listenerCount(): number {
        return this.listeners.size;
    }

    /** `viewer` が持つ、この window への参照（iframe.contentWindow や window.parent に相当） */
    refFrom(viewer: FakeWindow): MessageTarget {
        let ref = this.refs.get(viewer);
        if (!ref) {
            ref = {
                postMessage: (data: unknown, targetOrigin: string) => {
                    if (targetOrigin !== '*' && targetOrigin !== this.origin) return;
                    const event: MessageEventLike = {
                        data: structuredClone(data),
                        origin: viewer.origin,
                        source: viewer.refFrom(this),
                    };
                    setTimeout(() => {
                        for (const fn of [...this.listeners]) fn(event);
                    }, 0);
                },
            };
            this.refs.set(viewer, ref);
        }
        return ref;
    }
}

/** 親ページと、その中の iframe を作る */
export function createPage(parentOrigin: string) {
    const parent = new FakeWindow(parentOrigin);
    return {
        parent,
        /** iframe を1つ追加する。reload() で中身を新しい window に入れ替えられる */
        addFrame(childOrigin: string) {
            let child = new FakeWindow(childOrigin);
            const frame = {
                get contentWindow() {
                    return child.refFrom(parent);
                },
            };
            return {
                frame,
                get child() {
                    return child;
                },
                get parentRef() {
                    return parent.refFrom(child);
                },
                reload() {
                    child = new FakeWindow(childOrigin);
                },
            };
        },
    };
}

/** 保留中の setTimeout(0) による配送をすべて流す */
export async function flush(times = 10): Promise<void> {
    for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0));
}
