import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './AddRoomModal.module.css';
import TextInput from '../shared/TextInput/TextInput';
import { createRoom as create, errorMessage } from '../../http';
import { toLocalInput } from '../../utils/time';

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
    const [description, setDescription] = useState('');
    const [later, setLater] = useState(false);
    // Default to the next whole hour.
    const [when, setWhen] = useState(() => {
        const d = new Date(Date.now() + 60 * 60 * 1000);
        d.setMinutes(0, 0, 0);
        return toLocalInput(d);
    });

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
        let scheduledFor;
        if (later) {
            const at = new Date(when);
            if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() + 60 * 1000) {
                setError('Pick a start time in the future');
                return;
            }
            scheduledFor = at.toISOString();
        }
        setCreating(true);
        try {
            const body = { topic: topic.trim(), roomType };
            if (description.trim()) body.description = description.trim();
            if (scheduledFor) body.scheduledFor = scheduledFor;
            const { data } = await create(body);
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
                    <textarea
                        className={styles.description}
                        aria-label="Description (optional)"
                        placeholder="What will you talk about? (optional)"
                        maxLength={300}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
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
                <div className={styles.schedule}>
                    <label className={styles.laterToggle}>
                        <input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} />
                        Schedule for later
                    </label>
                    {later && (
                        <input
                            type="datetime-local"
                            aria-label="Start time"
                            className={styles.when}
                            value={when}
                            min={toLocalInput(new Date())}
                            onChange={(e) => setWhen(e.target.value)}
                        />
                    )}
                </div>
                <div className={styles.modalFooter}>
                    <h2>{later ? 'People can ask to be notified when it starts' : current.footer}</h2>
                    <button onClick={createRoom} disabled={creating} className={styles.footerButton}>
                        <img src="/images/celebration.png" alt="" />
                        <span>{creating ? 'Creating…' : later ? 'Schedule' : "Let's go"}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AddRoomModal;
