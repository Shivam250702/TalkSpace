import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    isAuth: false,
    user: null,
    otp: {
        phone: '',
        email: '',
        hash: '',
        channel: '',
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
            const { phone = '', email = '', hash, channel = '' } = action.payload;
            state.otp = { phone: phone || '', email: email || '', hash, channel };
        },
    },
});

export const { setAuth, setOtp } = authSlice.actions;

export default authSlice.reducer;
