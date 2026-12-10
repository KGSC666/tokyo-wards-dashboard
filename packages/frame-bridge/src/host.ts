import { Endpoint } from './endpoint';
import { createId, createToken } from './id';
import { isBridgeMessage, isSessionMessage, PROTOCOL, TOKEN_PARAM } from './protocol';
import { type BridgeContract, BridgeError, type MessageEventLike, type MessageHost, type MessageTarget } from './types';

export interface HostOptions {
    /** 接続先の iframe。contentWindow を通信相手の確認に使う */
    frame: { readonly contentWindow: MessageTarget | null };
    /** iframe のコンテンツの origin。これ以外からのメッセージは無視する */
    origin: string;
    /** ゲストに URL で渡すトークン。省略時は自動生成 */
    token?: string;
    /** ゲストからの接続を待つ時間（ミリ秒）。既定は 10000 */
    handshakeTimeoutMs?: number;
    /** テスト用。省略時は window */
    self?: MessageHost;
}

export interface HostConnection<C extends BridgeContract>
    extends Pick<
        Endpoint<C['hostEvents'], C['guestEvents'], C['guestMethods'], C['hostMethods']>,
        'emit' | 'on' | 'request' | 'handle' | 'connected' | 'sessionId'
    > {
    /** iframe の URL に付けるトークン */
    readonly token: string;
    /** 最初の接続が完了したら resolve。時間内に接続がなければ reject */
    readonly ready: Promise<void>;
    /** 接続（iframe の再読み込みによる再接続を含む）のたびに呼ばれる */
    onConnect(listener: (sessionId: string) => void): () => void;
    /** リスナーを外し、待機中のリクエストをすべて reject する */
    dispose(): void;
}

/**
 * 親ページ側の接続を作る。
 *
 * iframe の src を設定する「前」に呼ぶこと。
 * ゲスト側から hello を送る方式なので、仮に順番が前後しても
 * ゲストの再送でつながるが、先に待ち受けておく方が速い。
 */
export function createHost<C extends BridgeContract>(options: HostOptions): HostConnection<C> {
    const self = options.self ?? (window as unknown as MessageHost);
    const token = options.token ?? createToken();
    const endpoint = new Endpoint<C['hostEvents'], C['guestEvents'], C['guestMethods'], C['hostMethods']>();
    const connectListeners = new Set<(sessionId: string) => void>();
    let current: { instance: string; sessionId: string } | null = null;

    let resolveReady!: () => void;
    let rejectReady!: (e: unknown) => void;
    const ready = new Promise<void>((res, rej) => {
        resolveReady = res;
        rejectReady = rej;
    });
    // 誰も await していない場合に unhandled rejection にしない
    ready.catch(() => {});

    const handshakeTimer = setTimeout(() => {
        rejectReady(new BridgeError('handshake-timeout', 'The frame did not connect in time'));
    }, options.handshakeTimeoutMs ?? 10_000);

    const onMessage = (event: MessageEventLike) => {
        const message = event.data;
        if (!isBridgeMessage(message)) return;

        if (message.type === 'hello') {
            const peer = options.frame.contentWindow;
            // 3つすべてが一致したときだけ接続を受け付ける：
            //   origin   … 想定したサイトのコンテンツか
            //   source   … この iframe からのメッセージか（同じ origin の iframe が複数あっても区別できる）
            //   token    … この iframe に渡したトークンを知っているか
            if (event.origin !== options.origin || !peer || event.source !== peer || message.token !== token) return;

            // 同じページからの再送 hello：welcome が届かなかった可能性があるので、同じセッションで返し直す
            if (current?.instance === message.instance) {
                peer.postMessage(
                    { protocol: PROTOCOL, type: 'welcome', token, sessionId: current.sessionId },
                    options.origin,
                );
                return;
            }

            const sessionId = createId();
            current = { instance: message.instance, sessionId };
            endpoint.attach({ id: sessionId, peer, origin: options.origin });
            peer.postMessage({ protocol: PROTOCOL, type: 'welcome', token, sessionId }, options.origin);
            clearTimeout(handshakeTimer);
            resolveReady();
            for (const fn of connectListeners) fn(sessionId);
            return;
        }

        if (isSessionMessage(message) && endpoint.accepts(message, event.origin, event.source)) {
            endpoint.dispatch(message);
        }
    };

    // 登録と解除で同じ関数参照を使う（bind した別の関数を渡すと removeEventListener が効かない）
    self.addEventListener('message', onMessage);

    return {
        token,
        ready,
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
        onConnect(listener) {
            connectListeners.add(listener);
            return () => connectListeners.delete(listener);
        },
        dispose() {
            clearTimeout(handshakeTimer);
            rejectReady(new BridgeError('disposed', 'Bridge is disposed'));
            self.removeEventListener('message', onMessage);
            connectListeners.clear();
            endpoint.dispose();
        },
    };
}

/** iframe 用の URL にトークンを付ける。既存のクエリやハッシュは保持する */
export function withBridgeToken(src: string, token: string, base?: string): string {
    const url = new URL(src, base ?? globalThis.location?.href);
    url.searchParams.set(TOKEN_PARAM, token);
    return url.toString();
}
