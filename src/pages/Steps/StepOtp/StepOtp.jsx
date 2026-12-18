import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Card from '../../../components/shared/Card/Card';
import TextInput from '../../../components/shared/TextInput/TextInput';
import Button from '../../../components/shared/Button/Button';
import styles from './StepOtp.module.css';
import { verifyOtp, sendOtp, errorMessage } from '../../../http';
import { setAuth, setOtp as storeOtp } from '../../../store/authSlice';

const RESEND_AFTER_S = 30;

const StepOtp = () => {
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const [verifying, setVerifying] = useState(false);
    const [resending, setResending] = useState(false);
    const [wait, setWait] = useState(RESEND_AFTER_S);
    const dispatch = useDispatch();
    const { phone, email, hash, channel, devOtp } = useSelector((state) => state.auth.otp);

    // Count down to when a new code may be requested.
    useEffect(() => {
        if (wait <= 0) return undefined;
        const t = setTimeout(() => setWait((w) => w - 1), 1000);
        return () => clearTimeout(t);
    }, [wait]);

    async function submit(code = otp) {
        if (!/^\d{6}$/.test(code)) {
            setError('Enter the 6-digit code');
            return;
        }
        if (!hash) {
            setError('Your code request expired. Go back and request a new one.');
            return;
        }
        setError('');
        setVerifying(true);
        try {
            const { data } = await verifyOtp(phone ? { phone, otp: code, hash } : { email, otp: code, hash });
            dispatch(setAuth(data));
        } catch (err) {
            setError(errorMessage(err, 'Could not verify the code'));
            setVerifying(false);
        }
    }

    async function resend() {
        setResending(true);
        setError('');
        try {
            const { data } = await sendOtp(phone ? { phone } : { email });
            dispatch(storeOtp(data));
            setOtp('');
            setWait(RESEND_AFTER_S);
        } catch (err) {
            setError(errorMessage(err, 'Could not send a new code'));
        } finally {
            setResending(false);
        }
    }

    const sentTo = phone || email;
    const title = email ? 'Enter the code we just emailed you' : 'Enter the code we just texted you';

    return (
        <div className={styles.cardWrapper}>
            <Card title={title} icon="lock-emoji">
                {sentTo && <p className={styles.bottomParagraph}>Sent to {sentTo}</p>}
                {devOtp && channel === 'log' && (
                    <div className={styles.devCode} role="note">
                        <span>
                            Development mode: your code is <strong data-testid="dev-otp">{devOtp}</strong>
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setOtp(devOtp);
                                submit(devOtp);
                            }}
                        >
                            Use it
                        </button>
                    </div>
                )}
                <TextInput
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-label="6-digit code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
                <span className={styles.error}>{error}</span>
                <div className={styles.actionButtonWrap}>
                    <Button onClick={() => submit()} text={verifying ? 'Verifying…' : 'Next'} disabled={verifying} />
                </div>
                <p className={styles.resend}>
                    Didn’t get it?{' '}
                    <button type="button" onClick={resend} disabled={wait > 0 || resending}>
                        {resending ? 'Sending…' : wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
                    </button>
                </p>
                <p className={styles.bottomParagraph}>
                    By entering the code, you’re agreeing to our Terms of Service and Privacy Policy. Thanks!
                </p>
            </Card>
        </div>
    );
};

export default StepOtp;
