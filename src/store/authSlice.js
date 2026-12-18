import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    isAuth: false,
    user: null,
    otp: {
        phone: '',
        email: '',
        hash: '',
        channel: '',
        // Only in local development: the code itself, to show on screen.
        devOtp: '',
    },
};

export const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        setAuth: (state, action) => {
            const { user } = action.payload;
            state.user = user;
            state.isAuth = Boolean(user);
            if (!user) {
                state.otp = initialState.otp;
            }
        },
        setOtp: (state, action) => {
            const { phone = '', email = '', hash, channel = '', devOtp = '' } = action.payload;
            state.otp = { phone: phone || '', email: email || '', hash, channel, devOtp: devOtp || '' };
        },
    },
});

export const { setAuth, setOtp } = authSlice.actions;

export default authSlice.reducer;
