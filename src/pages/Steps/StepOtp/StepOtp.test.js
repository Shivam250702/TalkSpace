import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import auth, { setOtp } from '../../../store/authSlice';
import StepOtp from './StepOtp';
import * as http from '../../../http';

jest.mock('../../../http', () => ({
    verifyOtp: jest.fn(),
    sendOtp: jest.fn(),
    errorMessage: (e, f) => f,
}));

function setup(otp) {
    const store = configureStore({ reducer: { auth } });
    store.dispatch(setOtp(otp));
    render(
        <Provider store={store}>
            <StepOtp />
        </Provider>
    );
    return store;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('shows the development code and signs in with it', async () => {
    http.verifyOtp.mockResolvedValue({ data: { user: { id: 'u1', activated: false }, auth: true } });
    const store = setup({ phone: '+919876543210', hash: 'h.1', channel: 'log', devOtp: '123456' });
    expect(screen.getByTestId('dev-otp')).toHaveTextContent('123456');
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Use it' }));
    });
    expect(http.verifyOtp).toHaveBeenCalledWith({ phone: '+919876543210', otp: '123456', hash: 'h.1' });
    expect(store.getState().auth.isAuth).toBe(true);
});

test('hides the code when it went out by SMS', () => {
    setup({ phone: '+919876543210', hash: 'h.1', channel: 'sms' });
    expect(screen.queryByTestId('dev-otp')).toBeNull();
});

test('resend waits 30 seconds, then sends a new code', async () => {
    http.sendOtp.mockResolvedValue({ data: { phone: '+919876543210', hash: 'h.2', channel: 'sms' } });
    const store = setup({ phone: '+919876543210', hash: 'h.1', channel: 'sms' });
    const button = screen.getByRole('button', { name: /Resend code in 30s/ });
    expect(button).toBeDisabled();
    for (let i = 0; i < 30; i++) {
        // eslint-disable-next-line no-await-in-loop
        await act(async () => {
            jest.advanceTimersByTime(1000);
        });
    }
    const ready = screen.getByRole('button', { name: 'Resend code' });
    expect(ready).toBeEnabled();
    await act(async () => {
        fireEvent.click(ready);
    });
    expect(http.sendOtp).toHaveBeenCalledWith({ phone: '+919876543210' });
    expect(store.getState().auth.otp.hash).toBe('h.2');
    expect(screen.getByRole('button', { name: /Resend code in 30s/ })).toBeDisabled();
});
