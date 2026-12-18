import reducer, { setAuth, setOtp } from './authSlice';

test('setAuth signs in and out', () => {
    let state = reducer(undefined, setOtp({ phone: '+919876543210', hash: 'h.1', channel: 'sms' }));
    state = reducer(state, setAuth({ user: { id: '1', activated: false } }));
    expect(state.isAuth).toBe(true);
    state = reducer(state, setAuth({ user: null }));
    expect(state.isAuth).toBe(false);
    expect(state.otp.hash).toBe('');
});

test('setOtp keeps phone or email', () => {
    const state = reducer(undefined, setOtp({ email: 'a@b.co', hash: 'h.1' }));
    expect(state.otp).toEqual({ phone: '', email: 'a@b.co', hash: 'h.1', channel: '', devOtp: '' });
});
