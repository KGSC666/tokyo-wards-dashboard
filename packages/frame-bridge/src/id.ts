/** 推測されにくいランダムな文字列（URL に入れても安全な base64url） */
export function createToken(bytes = 16): string {
    const buf = new Uint8Array(bytes);
    crypto.getRandomValues(buf);
    let s = '';
    for (const b of buf) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createId(): string {
    return createToken(12);
}
