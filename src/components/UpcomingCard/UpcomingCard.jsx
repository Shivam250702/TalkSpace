import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { subscribeRoom, unsubscribeRoom, startRoom, errorMessage } from '../../http';
import { formatStart } from '../../utils/time';
import styles from './UpcomingCard.module.css';

// A scheduled room: when it starts, who hosts it, and "Notify me" or "Start now".
const UpcomingCard = ({ room, meId, onChange }) => {
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [subscribed, setSubscribed] = useState(Boolean(room.subscribed));
    const [count, setCount] = useState(room.subscriberCount || 0);
    const isOwner = room.ownerId === meId;

    async function toggleNotify() {
        setBusy(true);
        try {
            const { data } = subscribed ? await unsubscribeRoom(room.id) : await subscribeRoom(room.id, room.inviteCode);
            setSubscribed(data.subscribed);
            setCount(data.subscriberCount);
            if (data.subscribed) toast.success('We’ll let you know when it starts');
        } catch (err) {
            toast.error(errorMessage(err, 'Could not update'));
        } finally {
            setBusy(false);
        }
    }

    async function start() {
        setBusy(true);
        try {
            const { data } = await startRoom(room.id);
            const suffix = data.inviteCode ? `?code=${encodeURIComponent(data.inviteCode)}` : '';
            navigate(`/room/${data.id}${suffix}`);
        } catch (err) {
            toast.error(errorMessage(err, 'Could not start the room'));
            setBusy(false);
            onChange?.();
        }
    }

    return (
        <div className={styles.card}>
            <span className={styles.when}>{formatStart(room.scheduledFor)}</span>
            <h3 className={styles.topic}>{room.topic}</h3>
            {room.description && <p className={styles.description}>{room.description}</p>}
            <div className={styles.footer}>
                <span className={styles.host}>
                    <img src={room.owner?.avatar || '/images/monkey-avatar.png'} alt="" />
                    {isOwner ? 'You' : room.owner?.name}
                    {room.roomType === 'private' && <span className={styles.badge}>Private</span>}
                </span>
                <span className={styles.count}>{count} interested</span>
            </div>
            {isOwner ? (
                <button className={styles.primary} disabled={busy} onClick={start}>
                    Start now
                </button>
            ) : (
                <button className={subscribed ? styles.secondary : styles.primary} disabled={busy} onClick={toggleNotify}>
                    {subscribed ? '✓ You’ll be notified' : 'Notify me'}
                </button>
            )}
        </div>
    );
};

export default UpcomingCard;
