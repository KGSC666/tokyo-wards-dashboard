import { afterEach, describe, expect, it } from 'vitest';
import type { GuestConnection, HostConnection } from '../src';
import { BridgeError, createGuest, createHost, withBridgeToken } from '../src';
import { createPage, flush } from './fake-window';

interface Contract {
    hostEvents: { filter: { year: number } };
    guestEvents: { status: 'loading' | 'ready'; select: { ward: string } };
    guestMethods: {
        exportCsv: (p: { year: number }) => string;
        fail: (p: undefined) => never;
        slow: (p: undefined) => Promise<string>;
    };
    hostMethods: { getTheme: (p: undefined) => 'light' | 'dark' };
}

const PARENT = 'https://dashboard.example';
const CHILD = 'https://widgets.example';

const cleanups: (() => void)[] = [];
afterEach(() => {
    for (const fn of cleanups.splice(0)) fn();
});

function setup(opts: { childOrigin?: string; allowedOrigins?: string[]; token?: string } = {}) {
    const page = createPage(PARENT);
    const f = page.addFrame(opts.childOrigin ?? CHILD);
    const host = createHost<Contract>({ frame: f.frame, origin: CHILD, self: page.parent, handshakeTimeoutMs: 200 });
    const makeGuest = () =>
        createGuest<Contract>({
            allowedOrigins: opts.allowedOrigins ?? [PARENT],
            token: opts.token ?? host.token,
            self: f.child,
            parent: f.parentRef,
            retryIntervalMs: 10,
            handshakeTimeoutMs: 200,
        });
    const guest = makeGuest();
    cleanups.push(
        () => host.dispose(),
        () => guest.dispose(),
    );
    return { page, f, host, guest, makeGuest };
}

async function connect(host: HostConnection<Contract>, guest: GuestConnection<Contract>) {
    const ok = guest.connect();
    await host.ready;
    await ok;
}

describe('handshake', () => {
    it('connects and both sides share the same session id', async () => {
        const { host, guest } = setup();
        await connect(host, guest);
        expect(host.connected).toBe(true);
        expect(guest.connected).toBe(true);
        expect(guest.sessionId).toBe(host.sessionId);
    });

    it('keeps retrying hello until the host starts listening', async () => {
        const page = createPage(PARENT);
        const f = page.addFrame(CHILD);
        const token = 'fixed-token';
        const guest = createGuest<Contract>({
            allowedOrigins: [PARENT],
            token,
            self: f.child,
            parent: f.parentRef,
            retryIntervalMs: 5,
        });
        const connected = guest.connect();
        await new Promise((r) => setTimeout(r, 30)); // ホストより先にゲストが動き出した状況
        const host = createHost<Contract>({ frame: f.frame, origin: CHILD, token, self: page.parent });
        cleanups.push(
            () => host.dispose(),
            () => guest.dispose(),
        );
        await expect(connected).resolves.toBe(true);
        expect(host.sessionId).toBe(guest.sessionId);
    });

    it('creates only one session even though hello is sent repeatedly', async () => {
        const { host, guest } = setup();
        let connects = 0;
        host.onConnect(() => connects++);
        await connect(host, guest);
        await new Promise((r) => setTimeout(r, 50));
        expect(connects).toBe(1);
    });

    it('rejects a frame from an unexpected origin', async () => {
        const { host, guest } = setup({ childOrigin: 'https://evil.example' });
        void guest.connect().catch(() => {});
        await expect(host.ready).rejects.toMatchObject({ code: 'handshake-timeout' });
        expect(host.connected).toBe(false);
    });

    it('rejects a wrong token', async () => {
        const { host, guest } = setup({ token: 'guessed' });
        void guest.connect().catch(() => {});
        await expect(host.ready).rejects.toBeInstanceOf(BridgeError);
    });

    it('ignores welcome from a parent origin that is not allowed', async () => {
        const { guest } = setup({ allowedOrigins: ['https://other.example'] });
        await expect(guest.connect()).rejects.toMatchObject({ code: 'handshake-timeout' });
    });

    it('works standalone when not embedded', async () => {
        const guest = createGuest<Contract>({
            allowedOrigins: [PARENT],
            token: null,
            parent: null,
            self: createPage(CHILD).parent,
        });
        cleanups.push(() => guest.dispose());
        expect(guest.embedded).toBe(false);
        await expect(guest.connect()).resolves.toBe(false);
    });
});

describe('events', () => {
    it('delivers events in both directions', async () => {
        const { host, guest } = setup();
        const got: unknown[] = [];
        host.on('select', (p) => got.push(['host', p]));
        guest.on('filter', (p) => got.push(['guest', p]));
        await connect(host, guest);

        guest.emit('select', { ward: 'kita' });
        host.emit('filter', { year: 2026 });
        await flush();

        expect(got).toEqual([
            ['host', { ward: 'kita' }],
            ['guest', { year: 2026 }],
        ]);
    });

    it('queues events emitted before the handshake and sends them after', async () => {
        const { host, guest } = setup();
        const statuses: string[] = [];
        host.on('status', (s) => statuses.push(s));
        guest.emit('status', 'loading'); // まだ接続していない
        await connect(host, guest);
        await flush();
        expect(statuses).toEqual(['loading']);
    });

    it('keeps two frames of the same origin isolated', async () => {
        const page = createPage(PARENT);
        const a = page.addFrame(CHILD);
        const b = page.addFrame(CHILD);
        const make = (f: typeof a) => {
            const host = createHost<Contract>({ frame: f.frame, origin: CHILD, self: page.parent });
            const guest = createGuest<Contract>({
                allowedOrigins: [PARENT],
                token: host.token,
                self: f.child,
                parent: f.parentRef,
                retryIntervalMs: 10,
            });
            cleanups.push(
                () => host.dispose(),
                () => guest.dispose(),
            );
            return { host, guest };
        };
        const A = make(a);
        const B = make(b);
        await Promise.all([connect(A.host, A.guest), connect(B.host, B.guest)]);

        const seenByA: unknown[] = [];
        const seenByB: unknown[] = [];
        A.host.on('select', (p) => seenByA.push(p));
        B.host.on('select', (p) => seenByB.push(p));
        A.guest.emit('select', { ward: 'a' });
        B.guest.emit('select', { ward: 'b' });
        await flush();

        expect(seenByA).toEqual([{ ward: 'a' }]);
        expect(seenByB).toEqual([{ ward: 'b' }]);
    });
});

describe('request / response', () => {
    it('returns the handler result', async () => {
        const { host, guest } = setup();
        guest.handle('exportCsv', ({ year }) => `year,${year}`);
        host.handle('getTheme', () => 'dark');
        await connect(host, guest);

        await expect(host.request('exportCsv', { year: 2026 })).resolves.toBe('year,2026');
        await expect(guest.request('getTheme', undefined)).resolves.toBe('dark');
    });

    it('propagates handler errors as BridgeError("remote")', async () => {
        const { host, guest } = setup();
        guest.handle('fail', () => {
            throw new Error('boom');
        });
        await connect(host, guest);
        await expect(host.request('fail', undefined)).rejects.toMatchObject({ code: 'remote', message: 'boom' });
    });

    it('reports a missing handler', async () => {
        const { host, guest } = setup();
        await connect(host, guest);
        await expect(host.request('exportCsv', { year: 2020 })).rejects.toMatchObject({ code: 'remote' });
    });

    it('times out when there is no answer', async () => {
        const { host, guest } = setup();
        guest.handle('slow', () => new Promise(() => {}));
        await connect(host, guest);
        await expect(host.request('slow', undefined, { timeoutMs: 20 })).rejects.toMatchObject({ code: 'timeout' });
    });

    it('refuses to send before the handshake', async () => {
        const { host } = setup();
        await expect(host.request('exportCsv', { year: 2020 })).rejects.toMatchObject({ code: 'not-connected' });
    });
});

describe('lifecycle', () => {
    it('starts a new session when the frame reloads, and fails requests of the old one', async () => {
        const { host, guest, f, makeGuest } = setup();
        guest.handle('slow', () => new Promise(() => {}));
        await connect(host, guest);
        const firstSession = host.sessionId;
        const pending = expect(host.request('slow', undefined, { timeoutMs: 1000 })).rejects.toMatchObject({
            code: 'session-replaced',
        });

        f.reload();
        const reloaded = makeGuest();
        cleanups.push(() => reloaded.dispose());
        await reloaded.connect();

        await pending;
        expect(host.sessionId).not.toBe(firstSession);
        expect(host.sessionId).toBe(reloaded.sessionId);
    });

    it('removes its message listener on dispose', async () => {
        const { host, guest, page, f } = setup();
        await connect(host, guest);
        host.dispose();
        guest.dispose();
        expect(page.parent.listenerCount).toBe(0);
        expect(f.child.listenerCount).toBe(0);
    });

    it('rejects pending requests on dispose', async () => {
        const { host, guest } = setup();
        guest.handle('slow', () => new Promise(() => {}));
        await connect(host, guest);
        const pending = host.request('slow', undefined);
        host.dispose();
        await expect(pending).rejects.toMatchObject({ code: 'disposed' });
    });
});

describe('withBridgeToken', () => {
    it('keeps existing query and hash', () => {
        expect(withBridgeToken('https://w.example/chart?type=trend#top', 'abc')).toBe(
            'https://w.example/chart?type=trend&fb_token=abc#top',
        );
    });

    it('resolves relative paths against a base', () => {
        expect(withBridgeToken('/widgets/?chart=ranking', 't', 'https://d.example/app/')).toBe(
            'https://d.example/widgets/?chart=ranking&fb_token=t',
        );
    });
});
