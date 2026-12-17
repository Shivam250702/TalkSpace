import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useRoom } from '../../hooks/useRoom';
import { getRoom, errorMessage } from '../../http';
import { inviteLink } from '../../utils/invite';
import { REACTIONS } from '../../config';
import Loader from '../../components/shared/Loader/Loader';
import Card from '../../components/shared/Card/Card';
import Button from '../../components/shared/Button/Button';
import styles from './Room.module.css';

const ROLE_LABEL = { host: 'Host', speaker: 'Speaker', listener: 'Listener' };

const STATUS_MESSAGES = {
    ended: 'The host ended this room.',
    kicked: 'The host removed you from this room.',
    replaced: 'You opened this room in another tab or window.',
};

function Participant({ p, me, speaking, reaction, provideRef, actions, onMuteSelf }) {
    const isMe = me && p.id === me.id;
    const iAmHost = me?.role === 'host';
    const canSpeak = p.role !== 'listener';

    const run = async (fn, okMessage) => {
        const res = await fn(p.id);
        if (res && res.ok === false) toast.error(res.error);
        else if (okMessage) toast.success(okMessage);
    };

    return (
        <div className={styles.client}>
            <div className={`${styles.userHead} ${speaking && !p.muted ? styles.speaking : ''}`}>
                <img className={styles.userAvatar} src={p.avatar || '/images/monkey-avatar.png'} alt="" />
                {/* Our own audio element stays muted so we don't hear ourselves. */}
                <audio autoPlay muted={isMe} ref={(el) => provideRef(p.id, el)} />
                {canSpeak && (
                    <button
                        onClick={isMe ? onMuteSelf : undefined}
                        disabled={!isMe}
                        className={styles.micBtn}
                        aria-label={isMe ? (p.muted ? 'Unmute' : 'Mute') : p.muted ? 'Muted' : 'Speaking'}
                    >
                        <img
                            className={styles.micImg}
                            src={p.muted ? '/images/mic-mute.png' : '/images/mic.png'}
                            alt=""
                        />
                    </button>
                )}
                {p.handRaised && (
                    <span className={styles.hand} title="Hand raised">
                        ✋
                    </span>
                )}
                {reaction && (
                    <span key={reaction.id} className={styles.reactionBubble}>
                        {reaction.emoji}
                    </span>
                )}
            </div>
            <h4 className={styles.name}>
                {p.name}
                {isMe ? ' (you)' : ''}
            </h4>
            {p.role === 'host' && <span className={styles.roleTag}>{ROLE_LABEL.host}</span>}
            {iAmHost && !isMe && (
                <div className={styles.hostControls}>
                    {p.role === 'listener' && (
                        <button onClick={() => run(actions.promote)} className={p.handRaised ? styles.primary : ''}>
                            Invite to speak
                        </button>
                    )}
                    {p.role === 'speaker' && (
                        <>
                            {!p.muted && <button onClick={() => run(actions.hostMute)}>Mute</button>}
                            <button onClick={() => run(actions.demote)}>Move to audience</button>
                        </>
                    )}
                    <button
                        className={styles.danger}
                        onClick={() => {
                            if (window.confirm(`Remove ${p.name} from this room? They won't be able to rejoin.`)) {
                                run(actions.kick, `${p.name} was removed`);
                            }
                        }}
                    >
                        Remove
                    </button>
                </div>
            )}
        </div>
    );
}

function Chat({ messages, onSend, meId }) {
    const [text, setText] = useState('');
    const listRef = useRef(null);

    useEffect(() => {
        const el = listRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages.length]);

    async function submit(e) {
        e.preventDefault();
        const value = text.trim();
        if (!value) return;
        const res = await onSend(value);
        if (res?.ok === false) {
            toast.error(res.error);
            return;
        }
        setText('');
    }

    return (
        <aside className={styles.chat} aria-label="Room chat">
            <h3 className={styles.chatTitle}>Chat</h3>
            <div className={styles.chatList} ref={listRef}>
                {messages.length === 0 && <p className={styles.chatEmpty}>No messages yet. Say hi!</p>}
                {messages.map((m) => (
                    <div key={m.id} className={`${styles.chatMsg} ${m.user.id === meId ? styles.mine : ''}`}>
                        <img src={m.user.avatar || '/images/monkey-avatar.png'} alt="" />
                        <div>
                            <span className={styles.chatName}>{m.user.name}</span>
                            <p>{m.text}</p>
                        </div>
                    </div>
                ))}
            </div>
            <form className={styles.chatForm} onSubmit={submit}>
                <input
                    aria-label="Message"
                    placeholder="Type a message"
                    maxLength={500}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                />
                <button type="submit">Send</button>
            </form>
        </aside>
    );
}

const Room = () => {
    const { id: roomId } = useParams();
    const [searchParams] = useSearchParams();
    const code = searchParams.get('code') || undefined;
    const navigate = useNavigate();

    const [room, setRoom] = useState(null);
    const [roomError, setRoomError] = useState('');

    const { status, error, me, participants, chat, speaking, reactions, micError, provideRef, actions } = useRoom(
        roomId,
        code
    );

    useEffect(() => {
        let cancelled = false;
        getRoom(roomId, code)
            .then(({ data }) => !cancelled && setRoom(data))
            .catch((err) => !cancelled && setRoomError(errorMessage(err, 'Could not load this room')));
        return () => {
            cancelled = true;
        };
    }, [roomId, code]);

    useEffect(() => {
        if (micError) toast.warn(micError, { toastId: 'mic' });
    }, [micError]);

    const leave = () => navigate('/rooms');

    const problem = roomError || (status === 'error' && error) || STATUS_MESSAGES[status];
    if (problem) {
        return (
            <div className="cardWrapper">
                <Card title="You're not in this room" icon="win">
                    <p className={styles.statusText}>{problem}</p>
                    <Button text="Back to all rooms" onClick={leave} />
                </Card>
            </div>
        );
    }
    if (status === 'connecting' || !me) {
        return <Loader message="Joining the room..." />;
    }

    const stage = participants.filter((p) => p.role !== 'listener');
    const audience = participants
        .filter((p) => p.role === 'listener')
        .sort((a, b) => Number(b.handRaised) - Number(a.handRaised));
    const raisedHands = audience.filter((p) => p.handRaised).length;
    const lastReaction = (userId) => [...reactions].reverse().find((r) => r.userId === userId);

    const copyInvite = async () => {
        const inviteCode = room?.inviteCode || code;
        if (!inviteCode) return;
        try {
            await navigator.clipboard.writeText(inviteLink(roomId, inviteCode));
            toast.success('Invite link copied');
        } catch {
            toast.info(inviteLink(roomId, inviteCode), { autoClose: false });
        }
    };

    const endRoom = async () => {
        if (!window.confirm('End this room for everyone?')) return;
        const res = await actions.endRoom();
        if (res?.ok === false) {
            toast.error(res.error);
            return;
        }
        // The host chose to end it: take them back to the list, not the "room ended" notice.
        toast.success('Room ended');
        leave();
    };

    const renderList = (list) =>
        list.map((p) => (
            <Participant
                key={p.id}
                p={p}
                me={me}
                speaking={speaking.has(p.id)}
                reaction={lastReaction(p.id)}
                provideRef={provideRef}
                actions={actions}
                onMuteSelf={actions.toggleMute}
            />
        ));

    return (
        <div>
            <div className="container">
                <button onClick={leave} className={styles.goBack}>
                    <img src="/images/arrow-left.png" alt="" />
                    <span>All voice rooms</span>
                </button>
            </div>
            <div className={styles.layout}>
                <section className={styles.clientsWrap}>
                    <div className={styles.header}>
                        <div>
                            {room && <h2 className={styles.topic}>{room.topic}</h2>}
                            <span className={styles.meta}>
                                {room?.roomType && `${room.roomType[0].toUpperCase()}${room.roomType.slice(1)} room · `}
                                {participants.length} {participants.length === 1 ? 'person' : 'people'} · you are{' '}
                                {ROLE_LABEL[me.role].toLowerCase()}
                            </span>
                        </div>
                        <div className={styles.actions}>
                            {me.role === 'listener' && (
                                <button
                                    onClick={me.handRaised ? actions.lowerHand : actions.raiseHand}
                                    className={`${styles.actionBtn} ${me.handRaised ? styles.activeBtn : ''}`}
                                >
                                    <img src="/images/palm.png" alt="" />
                                    <span>{me.handRaised ? 'Lower hand' : 'Raise hand'}</span>
                                </button>
                            )}
                            {me.role !== 'listener' && (
                                <button onClick={actions.toggleMute} className={styles.actionBtn}>
                                    <img src={me.muted ? '/images/mic-mute.png' : '/images/mic.png'} alt="" />
                                    <span>{me.muted ? 'Unmute' : 'Mute'}</span>
                                </button>
                            )}
                            {room?.roomType === 'private' && (
                                <button onClick={copyInvite} className={styles.actionBtn}>
                                    <span>Copy invite link</span>
                                </button>
                            )}
                            {me.role === 'host' && (
                                <button onClick={endRoom} className={`${styles.actionBtn} ${styles.dangerBtn}`}>
                                    <span>End room</span>
                                </button>
                            )}
                            <button onClick={leave} className={styles.actionBtn}>
                                <img src="/images/win.png" alt="" />
                                <span>Leave quietly</span>
                            </button>
                        </div>
                    </div>

                    <div className={styles.reactionBar} aria-label="Reactions">
                        {REACTIONS.map((emoji) => (
                            <button key={emoji} onClick={() => actions.sendReaction(emoji)} aria-label={`React ${emoji}`}>
                                {emoji}
                            </button>
                        ))}
                    </div>

                    <h3 className={styles.sectionTitle}>On stage</h3>
                    <div className={styles.clientsList}>{renderList(stage)}</div>

                    <h3 className={styles.sectionTitle}>
                        Listening
                        {me.role === 'host' && raisedHands > 0 && (
                            <span className={styles.handCount}>
                                {' '}
                                · ✋ {raisedHands} {raisedHands === 1 ? 'hand' : 'hands'} raised
                            </span>
                        )}
                    </h3>
                    {audience.length === 0 ? (
                        <p className={styles.emptyNote}>No listeners yet.</p>
                    ) : (
                        <div className={styles.clientsList}>{renderList(audience)}</div>
                    )}
                </section>
                <Chat messages={chat} onSend={actions.sendChat} meId={me.id} />
            </div>
        </div>
    );
};

export default Room;
