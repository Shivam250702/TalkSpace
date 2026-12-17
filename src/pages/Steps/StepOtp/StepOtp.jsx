import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Card from '../../../components/shared/Card/Card';
import TextInput from '../../../components/shared/TextInput/TextInput';
import Button from '../../../components/shared/Button/Button';
import styles from './StepOtp.module.css';
import { verifyOtp, errorMessage } from '../../../http';
import { setAuth } from '../../../store/authSlice';

const StepOtp = () => {
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const [verifying, setVerifying] = useState(false);
    const dispatch = useDispatch();
    const { phone, email, hash, channel } = useSelector((state) => state.auth.otp);

    async function submit() {
        if (!/^\d{6}$/.test(otp)) {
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
            const { data } = await verifyOtp(phone ? { phone, otp, hash } : { email, otp, hash });
            dispatch(setAuth(data));
        } catch (err) {
            setError(errorMessage(err, 'Could not verify the code'));
            setVerifying(false);
        }
    }

    const sentTo = phone || email;
    const title = email ? 'Enter the code we just emailed you' : 'Enter the code we just texted you';

    return (
        <div className={styles.cardWrapper}>
            <Card title={title} icon="lock-emoji">
                {sentTo && (
                    <p className={styles.bottomParagraph}>
                        Sent to {sentTo}
                        {channel === 'log' ? ' (development mode: the code is in the server log)' : ''}
                    </p>
                )}
                <TextInput
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
                <span className={styles.error}>{error}</span>
                <div className={styles.actionButtonWrap}>
                    <Button onClick={submit} text={verifying ? 'Verifying…' : 'Next'} disabled={verifying} />
                </div>
                <p className={styles.bottomParagraph}>
                    By entering the code, you’re agreeing to our Terms of Service and Privacy Policy. Thanks!
                </p>
            </Card>
        </div>
    );
};

export default StepOtp;
