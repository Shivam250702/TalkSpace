import React, { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import Card from '../../../components/shared/Card/Card';
import Button from '../../../components/shared/Button/Button';
import Loader from '../../../components/shared/Loader/Loader';
import styles from './StepAvatar.module.css';
import { setAvatar } from '../../../store/activateSlice';
import { setAuth } from '../../../store/authSlice';
import { activate, errorMessage } from '../../../http';
import { AVATAR_MAX_BYTES } from '../../../config';

const ALLOWED = ['image/png', 'image/jpeg', 'image/webp'];

const StepAvatar = () => {
    const dispatch = useDispatch();
    const { name, avatar } = useSelector((state) => state.activate);
    const [image, setImage] = useState(avatar || '/images/monkey-avatar.png');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    function captureImage(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!ALLOWED.includes(file.type)) {
            setError('Choose a PNG, JPEG or WebP image');
            return;
        }
        if (file.size > AVATAR_MAX_BYTES) {
            setError('Choose an image of 2 MB or less');
            return;
        }
        setError('');
        const reader = new FileReader();
        reader.onloadend = () => {
            setImage(reader.result);
            dispatch(setAvatar(reader.result));
        };
        reader.readAsDataURL(file);
    }

    async function submit() {
        if (!name) {
            setError('Go back and enter your name');
            return;
        }
        setLoading(true);
        try {
            // The photo is optional: without one, everyone sees the default avatar.
            const { data } = await activate(avatar ? { name, avatar } : { name });
            if (data.auth && mounted.current) {
                dispatch(setAuth(data));
            }
        } catch (err) {
            if (mounted.current) setError(errorMessage(err, 'Could not save your profile'));
        } finally {
            if (mounted.current) setLoading(false);
        }
    }

    if (loading) return <Loader message="Activation in progress..." />;
    return (
        <Card title={`Okay, ${name}`} icon="monkey-emoji">
            <p className={styles.subHeading}>How’s this photo?</p>
            <div className={styles.avatarContainer}>
                <div className={styles.avatarWrapper}>
                    <img className={styles.avatarImage} src={image} alt="avatar" />
                </div>
            </div>
            <div>
                <input
                    onChange={captureImage}
                    id="avatarInput"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className={styles.avatarInput}
                />
                <label className={styles.avatarLabel} htmlFor="avatarInput">
                    Choose a different photo
                </label>
                <span className={styles.error}>{error}</span>
            </div>
            <div>
                <Button onClick={submit} text={avatar ? 'Next' : 'Use this photo'} />
            </div>
        </Card>
    );
};

export default StepAvatar;
