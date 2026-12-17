import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './AddRoomModal.module.css';
import TextInput from '../shared/TextInput/TextInput';
import { createRoom as create, errorMessage } from '../../http';

const TYPES = [
    { id: 'open', label: 'Open', icon: 'globe', footer: 'Start a room, open to everyone' },
    { id: 'social', label: 'Social', icon: 'social', footer: 'Start a room where everyone can speak' },
    { id: 'private', label: 'Private', icon: 'lock', footer: 'Start a room for people you invite' },
];

const AddRoomModal = ({ onClose }) => {
    const navigate = useNavigate();
    const [roomType, setRoomType] = useState('open');
    const [topic, setTopic] = useState('');
    const [error, setError] = useState('');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    async function createRoom() {
        if (topic.trim().length < 3) {
            setError('Enter a topic of at least 3 characters');
            return;
        }
        setCreating(true);
        try {
            const { data } = await create({ topic: topic.trim(), roomType });
            const suffix = data.inviteCode ? `?code=${encodeURIComponent(data.inviteCode)}` : '';
            navigate(`/room/${data.id}${suffix}`);
        } catch (err) {
            setError(errorMessage(err, 'Could not create the room'));
            setCreating(false);
        }
    }

    const current = TYPES.find((t) => t.id === roomType);

    return (
        <div className={styles.modalMask} onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className={styles.modalBody} role="dialog" aria-modal="true" aria-labelledby="add-room-title">
                <button onClick={onClose} className={styles.closeButton} aria-label="Close">
                    <img src="/images/close.png" alt="" />
                </button>
                <div className={styles.modalHeader}>
                    <h3 id="add-room-title" className={styles.heading}>
                        Enter the topic to be discussed
                    </h3>
                    <TextInput
                        fullwidth="true"
                        autoFocus
                        maxLength={100}
                        value={topic}
                        onChange={(e) => {
                            setTopic(e.target.value);
                            setError('');
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && createRoom()}
                    />
                    {error && <p className={styles.error}>{error}</p>}
                    <h2 className={styles.subHeading}>Room types</h2>
                    <div className={styles.roomTypes} role="radiogroup">
                        {TYPES.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                role="radio"
                                aria-checked={roomType === t.id}
                                onClick={() => setRoomType(t.id)}
                                className={`${styles.typeBox} ${roomType === t.id ? styles.active : ''}`}
                            >
                                <img src={`/images/${t.icon}.png`} alt="" />
                                <span>{t.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div className={styles.modalFooter}>
                    <h2>{current.footer}</h2>
                    <button onClick={createRoom} disabled={creating} className={styles.footerButton}>
                        <img src="/images/celebration.png" alt="" />
                        <span>{creating ? 'Creating…' : "Let's go"}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AddRoomModal;
