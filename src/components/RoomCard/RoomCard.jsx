import React from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './RoomCard.module.css';

const TYPE_LABEL = { open: 'Open', social: 'Social', private: 'Private' };

const RoomCard = ({ room }) => {
    const navigate = useNavigate();
    // Show at most two speakers; the overlap layout is designed for two.
    const speakers = (room.speakers || []).slice(0, 2);
    const open = () => navigate(`/room/${room.id}`);

    return (
        <div
            role="link"
            tabIndex={0}
            onClick={open}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && open()}
            className={styles.card}
        >
            <div className={styles.cardTop}>
                <h3 className={styles.topic}>{room.topic}</h3>
                <span className={`${styles.badge} ${styles[room.roomType] || ''}`}>{TYPE_LABEL[room.roomType]}</span>
            </div>
            <div className={`${styles.speakers} ${speakers.length === 1 ? styles.singleSpeaker : ''}`}>
                <div className={styles.avatars}>
                    {speakers.map((speaker) => (
                        <img
                            key={speaker.id}
                            src={speaker.avatar || '/images/monkey-avatar.png'}
                            alt=""
                        />
                    ))}
                </div>
                <div className={styles.names}>
                    {speakers.map((speaker) => (
                        <div key={speaker.id} className={styles.nameWrapper}>
                            <span>{speaker.name}</span>
                            <img src="/images/chat-bubble.png" alt="" />
                        </div>
                    ))}
                    {room.speakers.length > 2 && (
                        <span className={styles.more}>+{room.speakers.length - 2} more</span>
                    )}
                </div>
            </div>
            <div className={styles.peopleCount}>
                <span>{room.totalPeople ?? 0}</span>
                <img src="/images/user-icon.png" alt="people in the room" />
            </div>
        </div>
    );
};

export default RoomCard;
