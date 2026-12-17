import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import Card from '../../../../components/shared/Card/Card';
import Button from '../../../../components/shared/Button/Button';
import TextInput from '../../../../components/shared/TextInput/TextInput';
import styles from '../StepPhoneEmail.module.css';
import { sendOtp, errorMessage } from '../../../../http';
import { setOtp } from '../../../../store/authSlice';

const PHONE_RE = /^\+?[1-9]\d{7,14}$/;

const Phone = ({ onNext }) => {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [error, setError] = useState('');
    const [sending, setSending] = useState(false);
    const dispatch = useDispatch();

    async function submit() {
        const phone = phoneNumber.replace(/[\s-]/g, '');
        if (!PHONE_RE.test(phone)) {
            setError('Enter your number with country code, e.g. +919876543210');
            return;
        }
        setError('');
        setSending(true);
        try {
            const { data } = await sendOtp({ phone });
            dispatch(setOtp({ phone: data.phone, hash: data.hash, channel: data.channel }));
            onNext();
        } catch (err) {
            setError(errorMessage(err, 'Could not send the code'));
        } finally {
            setSending(false);
        }
    }

    return (
        <Card title="Enter your phone number" icon="phone">
            <TextInput
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <div>
                <span className={styles.error}>{error}</span>
                <div className={styles.actionButtonWrap}>
                    <Button text={sending ? 'Sending…' : 'Next'} onClick={submit} disabled={sending} />
                </div>
                <p className={styles.bottomParagraph}>
                    By entering your number, you’re agreeing to our Terms of Service and Privacy Policy. Thanks!
                </p>
            </div>
        </Card>
    );
};

export default Phone;
