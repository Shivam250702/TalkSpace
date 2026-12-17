import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import Card from '../../../../components/shared/Card/Card';
import Button from '../../../../components/shared/Button/Button';
import TextInput from '../../../../components/shared/TextInput/TextInput';
import styles from '../StepPhoneEmail.module.css';
import { sendOtp, errorMessage } from '../../../../http';
import { setOtp } from '../../../../store/authSlice';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Email = ({ onNext }) => {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [sending, setSending] = useState(false);
    const dispatch = useDispatch();

    async function submit() {
        const value = email.trim().toLowerCase();
        if (!EMAIL_RE.test(value)) {
            setError('Enter a valid email address');
            return;
        }
        setError('');
        setSending(true);
        try {
            const { data } = await sendOtp({ email: value });
            dispatch(setOtp({ email: data.email, hash: data.hash, channel: data.channel }));
            onNext();
        } catch (err) {
            setError(errorMessage(err, 'Could not send the code'));
        } finally {
            setSending(false);
        }
    }

    return (
        <Card title="Enter your email id" icon="email-emoji">
            <TextInput
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <div>
                <span className={styles.error}>{error}</span>
                <div className={styles.actionButtonWrap}>
                    <Button text={sending ? 'Sending…' : 'Next'} onClick={submit} disabled={sending} />
                </div>
                <p className={styles.bottomParagraph}>
                    By entering your email, you’re agreeing to our Terms of Service and Privacy Policy. Thanks!
                </p>
            </div>
        </Card>
    );
};

export default Email;
