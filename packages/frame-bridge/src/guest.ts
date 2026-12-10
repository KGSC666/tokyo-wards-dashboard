import { Endpoint } from './endpoint';
import { createId } from './id';
import { isBridgeMessage, isSessionMessage, PROTOCOL, TOKEN_PARAM } from './protocol';
import { type BridgeContract, BridgeError, type MessageEventLike, type MessageHost, type MessageTarget } from './types';

export interface GuestOptions {
    /** 埋め込みを許可する親ページの origin。ワイルドカードは受け付けない */
    allowedOrigins: readonly string[];
    /** hello を再送する間隔（ミリ秒）。既定は 200 */
    retryIntervalMs?: number;
    /** 接続を諦めるまでの時間（ミリ秒）。既定は 10000 */
    handshakeTimeoutMs?: number;
    /** テスト用。省略時は URL の fb_token */
    token?: string | null;
    /** テスト用。省略時は window */
    self?: MessageHost;
    /** テスト用。省略時は window.parent（埋め込まれていなければ null） */
    parent?: MessageTarget | null;
}

export interface GuestConnection<C extends BridgeContract>
    extends Pick<
        Endpoint<C['guestEvents'], C['hostEvents'], C['hostMethods'], C['guestMethods']>,
        'emit' | 'on' | 'request' | 'handle' | 'connected' | 'sessionId'
    > {
    /** iframe の中で、トークン付きで開かれているか */
    readonly embedded: boolean;
    /**
     * 親ページに接続する。
     * 埋め込まれていない（単体で開かれた）場合は false で resolve し、
     * ページは通信なしで単体表示できる。
     */
    connect(): Promise<boolean>;
    dispose(): void;
}

/**
 * iframe 側の接続を作る。
 *
 * 接続はゲストから始める（hello → welcome）。
 * 親は iframe の読み込み完了を正確には知れないが、ゲストは自分の準備ができたことを知っている。
 * そのため「準備できた側から声をかける」ことで、読み込みタイミングによる取りこぼしをなくしている。
 * 親側の待ち受けが遅れた場合に備えて、welcome を受け取るまで hello を再送する。
 */
export function createGuest<C extends BridgeContract>(options: GuestOptions): GuestConnection<C> {
    const self = options.self ?? (window as unknown as MessageHost);
    const parent =
        options.parent !== undefined
            ? options.parent
            : typeof window !== 'undefined' && window.parent !== window
              ? (window.parent as MessageTarget)
              : null;
    const token =
        options.token !== undefined ? options.token : new URLSearchParams(globalThis.location?.search).get(TOKEN_PARAM);
    const allowed = new Set(options.allowedOrigins);
    if (allowed.has('*')) throw new Error('frame-bridge: "*" is not allowed in allowedOrigins');

    const endpoint = new Endpoint<C['guestEvents'], C['hostEvents'], C['hostMethods'], C['guestMethods']>();
    const embedded = !!parent && !!token;
    const instance = createId();

    let retryTimer: ReturnType<typeof setInterval> | undefined;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    let settle: ((ok: boolean) => void) | undefined;
    let fail: ((e: unknown) => void) | undefined;
    let connecting: Promise<boolean> | undefined;

    const stopRetry = () => {
        clearInterval(retryTimer);
        clearTimeout(timeoutTimer);
    };

    const sendHello = () => {
        if (!parent || !token) return;
        // postMessage の宛先 origin は1つしか指定できないので、許可した origin ごとに送る。
        // 実際に届くのは、親の origin と一致した1通だけ。
        for (const origin of allowed) {
            parent.postMessage({ protocol: PROTOCOL, type: 'hello', token, instance }, origin);
        }
    };

    const onMessage = (event: MessageEventLike) => {
        const message = event.data;
        if (!isBridgeMessage(message)) return;

        if (message.type === 'welcome') {
            if (!parent || event.source !== parent || !allowed.has(event.origin) || message.token !== token) return;
            // 再送した hello への重複 welcome は無視する
            if (endpoint.sessionId === message.sessionId) return;
            endpoint.attach({ id: message.sessionId, peer: parent, origin: event.origin });
            stopRetry();
            settle?.(true);
            return;
        }

        if (isSessionMessage(message) && endpoint.accepts(message, event.origin, event.source)) {
            endpoint.dispatch(message);
        }
    };

    self.addEventListener('message', onMessage);

    return {
        embedded,
        get connected() {
            return endpoint.connected;
        },
        get sessionId() {
            return endpoint.sessionId;
        },
        emit: endpoint.emit.bind(endpoint),
        on: endpoint.on.bind(endpoint),
        request: endpoint.request.bind(endpoint),
        handle: endpoint.handle.bind(endpoint),
        connect() {
            if (!embedded) return Promise.resolve(false);
            if (connecting) return connecting;
            connecting = new Promise<boolean>((resolve, reject) => {
                settle = resolve;
                fail = reject;
            });
            sendHello();
            retryTimer = setInterval(sendHello, options.retryIntervalMs ?? 200);
            timeoutTimer = setTimeout(() => {
                stopRetry();
                fail?.(new BridgeError('handshake-timeout', 'The parent page did not respond'));
            }, options.handshakeTimeoutMs ?? 10_000);
            return connecting;
        },
        dispose() {
            stopRetry();
            fail?.(new BridgeError('disposed', 'Bridge is disposed'));
            self.removeEventListener('message', onMessage);
            endpoint.dispose();
        },
    };
}
