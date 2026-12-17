// Accepts a bare invite code or a pasted invite link and returns the parts.
//   "AbC123xyz"                                 -> { code: 'AbC123xyz' }
//   "https://site/room/<id>?code=AbC123xyz"     -> { roomId: '<id>', code: 'AbC123xyz' }
export function parseInvite(input) {
    const value = (input || '').trim();
    if (!value) return null;
    try {
        const url = new URL(value);
        const code = url.searchParams.get('code');
        const match = url.pathname.match(/\/room\/([a-f0-9]{24})/i);
        if (!code) return null;
        return match ? { roomId: match[1], code } : { code };
    } catch {
        return /^[A-Za-z0-9_-]{4,64}$/.test(value) ? { code: value } : null;
    }
}

export function inviteLink(roomId, code) {
    return `${window.location.origin}/room/${roomId}?code=${encodeURIComponent(code)}`;
}
