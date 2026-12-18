import { parseInvite } from './invite';

test('accepts a bare code', () => {
    expect(parseInvite('  AbC123_-xyz ')).toEqual({ code: 'AbC123_-xyz' });
});

test('accepts a full invite link', () => {
    expect(parseInvite('https://talkspace.app/room/507f1f77bcf86cd799439011?code=Zx9_k')).toEqual({
        roomId: '507f1f77bcf86cd799439011',
        code: 'Zx9_k',
    });
});

test('rejects junk', () => {
    expect(parseInvite('')).toBeNull();
    expect(parseInvite('no spaces allowed')).toBeNull();
    expect(parseInvite('https://talkspace.app/rooms')).toBeNull();
});
