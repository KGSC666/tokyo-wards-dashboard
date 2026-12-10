import { type Outgoing, PROTOCOL, type SessionMessage } from './protocol';
import { BridgeError, type EventMap, type MessageTarget, type MethodMap, type RequestOptions } from './types';

const DEFAULT_TIMEOUT_MS = 5000;

interface Pending {
    resolve: (value: unknown) => void;
    reject: (reason: unknown) => void;
    timer: ReturnType<typeof setTimeout>;
}

interface Session {
    id: string;
    peer: MessageTarget;
    origin: string;
}

/**
 * ハンドシェイク後の通信（イベント・リクエスト/レスポンス）を受け持つ共通部分。
 * ホスト側・ゲスト側の両方がこのクラスを使い、違いはハンドシェイクの手順だけにしている。
 *
 * - OutEvents / InEvents : 自分が送る通知 / 受け取る通知
 * - Remote / Local       : 相手が実装するメソッド / 自分が実装するメソッド
 */
export class Endpoint<
    OutEvents extends EventMap,
    InEvents extends EventMap,
    Remote extends MethodMap,
    Local extends MethodMap,
> {
    private session: Session | null = null;
    private disposed = false;
    private requestSeq = 0;
    private readonly listeners = new Map<string, Set<(payload: unknown) => void>>();
    private readonly handlers = new Map<string, (params: unknown) => unknown>();
    private readonly pending = new Map<string, Pending>();
    /** 接続前に emit されたイベント。接続した時点でまとめて送る */
    private outbox: { channel: string; payload: unknown }[] = [];

    get connected(): boolean {
        return this.session !== null;
    }

    get sessionId(): string | null {
        return this.session?.id ?? null;
    }

    /** 相手へ一方通行の通知を送る。未接続のときは接続後に送られる */
    emit<K extends keyof OutEvents & string>(channel: K, payload: OutEvents[K]): void {
        if (this.disposed) return;
        if (!this.session) {
            this.outbox.push({ channel, payload });
            return;
        }
        this.post({ type: 'event', sessionId: this.session.id, channel, payload });
    }

    /** 相手からの通知を購読する。戻り値の関数で購読を解除できる */
    on<K extends keyof InEvents & string>(channel: K, handler: (payload: InEvents[K]) => void): () => void {
        let set = this.listeners.get(channel);
        if (!set) {
            set = new Set();
            this.listeners.set(channel, set);
        }
        const fn = handler as (payload: unknown) => void;
        set.add(fn);
        return () => set.delete(fn);
    }

    /** 相手が実装しているメソッドを呼び出し、結果を待つ */
    request<K extends keyof Remote & string>(
        method: K,
        params: Parameters<Remote[K]>[0],
        options: RequestOptions = {},
    ): Promise<Awaited<ReturnType<Remote[K]>>> {
        if (this.disposed) return Promise.reject(new BridgeError('disposed', 'Bridge is disposed'));
        if (!this.session) {
            return Promise.reject(new BridgeError('not-connected', `Cannot call "${method}" before handshake`));
        }
        const session = this.session;
        const id = `${session.id}:${++this.requestSeq}`;
        const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new BridgeError('timeout', `"${method}" timed out after ${timeoutMs}ms`));
            }, timeoutMs);
            this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
            this.post({ type: 'request', sessionId: session.id, id, method, params });
        });
    }

    /** 相手から呼び出されるメソッドを実装する。戻り値の関数で登録を解除できる */
    handle<K extends keyof Local & string>(method: K, impl: Local[K]): () => void {
        this.handlers.set(method, impl as (params: unknown) => unknown);
        return () => {
            if (this.handlers.get(method) === impl) this.handlers.delete(method);
        };
    }

    // ---- ここから下はホスト / ゲストの実装から使う内部 API ----

    /** @internal ハンドシェイク完了時に呼ぶ。以前のセッションは破棄する */
    attach(session: Session): void {
        this.rejectAllPending('session-replaced', 'Session was replaced (the frame reconnected)');
        this.session = session;
        const queued = this.outbox;
        this.outbox = [];
        for (const { channel, payload } of queued) {
            this.post({ type: 'event', sessionId: session.id, channel, payload });
        }
    }

    /** @internal 受信したメッセージが現在のセッション宛てかを判定する */
    accepts(message: SessionMessage, origin: string, source: unknown): boolean {
        const s = this.session;
        return !!s && message.sessionId === s.id && origin === s.origin && source === s.peer;
    }

    /** @internal 検証済みのセッションメッセージを処理する */
    dispatch(message: SessionMessage): void {
        switch (message.type) {
            case 'event':
                for (const fn of this.listeners.get(message.channel) ?? []) fn(message.payload);
                return;
            case 'response': {
                const p = this.pending.get(message.id);
                if (!p) return; // タイムアウト済みなど
                this.pending.delete(message.id);
                clearTimeout(p.timer);
                if (message.ok) p.resolve(message.result);
                else p.reject(new BridgeError('remote', message.error));
                return;
            }
            case 'request':
                void this.respond(message.sessionId, message.id, message.method, message.params);
                return;
        }
    }

    /** @internal */
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.rejectAllPending('disposed', 'Bridge is disposed');
        this.listeners.clear();
        this.handlers.clear();
        this.outbox = [];
        this.session = null;
    }

    private async respond(sessionId: string, id: string, method: string, params: unknown): Promise<void> {
        const handler = this.handlers.get(method);
        try {
            if (!handler) throw new Error(`No handler for "${method}"`);
            const result = await handler(params);
            this.postTo(sessionId, { type: 'response', sessionId, id, ok: true, result });
        } catch (e) {
            const error = e instanceof Error ? e.message : String(e);
            this.postTo(sessionId, { type: 'response', sessionId, id, ok: false, error });
        }
    }

    /** 応答を返す間に再接続が起きていたら、古いセッション宛ての応答は捨てる */
    private postTo(sessionId: string, message: Outgoing<SessionMessage>): void {
        if (this.session?.id === sessionId) this.post(message);
    }

    private post(message: Outgoing<SessionMessage>): void {
        const s = this.session;
        if (!s) return;
        // 送信先 origin を固定し、iframe が別サイトに遷移していた場合に中身が漏れないようにする
        s.peer.postMessage({ protocol: PROTOCOL, ...message }, s.origin);
    }

    private rejectAllPending(code: 'disposed' | 'session-replaced', reason: string): void {
        for (const p of this.pending.values()) {
            clearTimeout(p.timer);
            p.reject(new BridgeError(code, reason));
        }
        this.pending.clear();
    }
}
