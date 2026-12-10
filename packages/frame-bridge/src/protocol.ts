/**
 * frame-bridge が postMessage でやり取りするメッセージ（エンベロープ）の定義。
 *
 * すべてのメッセージに `protocol` を付け、同じページで動く他のライブラリや
 * ブラウザ拡張の postMessage と取り違えないようにしている。
 */
export const PROTOCOL = 'frame-bridge/v1' as const;

/** iframe の URL でトークンを渡すクエリパラメータ名 */
export const TOKEN_PARAM = 'fb_token';

/** ゲスト（iframe）→ ホスト：接続要求。URL で受け取ったトークンを添える */
export interface HelloMessage {
    protocol: typeof PROTOCOL;
    type: 'hello';
    token: string;
    /**
     * ゲストのページ読み込みごとに変わる ID。
     * hello は再送されるため、同じ instance からの重複 hello では新しいセッションを作らない。
     * iframe が再読み込みされると instance が変わり、新しいセッションになる。
     */
    instance: string;
}

/** ホスト → ゲスト：接続許可。以後のメッセージはすべてこの sessionId を持つ */
export interface WelcomeMessage {
    protocol: typeof PROTOCOL;
    type: 'welcome';
    token: string;
    sessionId: string;
}

/** 一方通行の通知 */
export interface EventMessage {
    protocol: typeof PROTOCOL;
    type: 'event';
    sessionId: string;
    channel: string;
    payload: unknown;
}

/** 応答を期待する呼び出し。id で応答と対応付ける */
export interface RequestMessage {
    protocol: typeof PROTOCOL;
    type: 'request';
    sessionId: string;
    id: string;
    method: string;
    params: unknown;
}

interface ResponseBase {
    protocol: typeof PROTOCOL;
    type: 'response';
    sessionId: string;
    /** 対応する RequestMessage の id */
    id: string;
}

export type ResponseMessage =
    | (ResponseBase & { ok: true; result: unknown })
    | (ResponseBase & { ok: false; error: string });

export type SessionMessage = EventMessage | RequestMessage | ResponseMessage;
export type BridgeMessage = HelloMessage | WelcomeMessage | SessionMessage;

/** protocol を除いた形（送信時に付け足す）。union の各メンバーごとに Omit する */
export type Outgoing<T> = T extends unknown ? Omit<T, 'protocol'> : never;

const TYPES = new Set<BridgeMessage['type']>(['hello', 'welcome', 'event', 'request', 'response']);

export function isBridgeMessage(data: unknown): data is BridgeMessage {
    if (typeof data !== 'object' || data === null) return false;
    const m = data as Record<string, unknown>;
    return m.protocol === PROTOCOL && TYPES.has(m.type as BridgeMessage['type']);
}

export function isSessionMessage(data: BridgeMessage): data is SessionMessage {
    return data.type === 'event' || data.type === 'request' || data.type === 'response';
}
