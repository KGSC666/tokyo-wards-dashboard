/** postMessage を送れる相手（window / iframe.contentWindow） */
export interface MessageTarget {
    postMessage(message: unknown, targetOrigin: string): void;
}

/** MessageEvent のうち、frame-bridge が使う部分だけ */
export interface MessageEventLike {
    data: unknown;
    origin: string;
    source: unknown;
}

/** message イベントを購読できる自分自身の window */
export interface MessageHost {
    addEventListener(type: 'message', listener: (event: MessageEventLike) => void): void;
    removeEventListener(type: 'message', listener: (event: MessageEventLike) => void): void;
}

// biome-ignore lint/suspicious/noExplicitAny: パラメータ型は利用側の契約で決まる
export type MethodMap = Record<string, (params: any) => unknown>;
export type EventMap = Record<string, unknown>;

/**
 * ホストとゲストの間で交わす「契約」。
 * 両側が同じ型を import することで、チャネル名・payload・メソッドの引数と戻り値が
 * コンパイル時にずれないようにする。
 */
export interface BridgeContract {
    /** ホスト → ゲストの通知 */
    hostEvents: EventMap;
    /** ゲスト → ホストの通知 */
    guestEvents: EventMap;
    /** ゲストが実装し、ホストが呼び出すメソッド */
    guestMethods: MethodMap;
    /** ホストが実装し、ゲストが呼び出すメソッド */
    hostMethods: MethodMap;
}

export interface RequestOptions {
    /** 応答を待つ最大時間（ミリ秒）。既定は 5000 */
    timeoutMs?: number;
}

export class BridgeError extends Error {
    constructor(
        readonly code: 'timeout' | 'disposed' | 'session-replaced' | 'remote' | 'not-connected' | 'handshake-timeout',
        message: string,
    ) {
        super(message);
        this.name = 'BridgeError';
    }
}
