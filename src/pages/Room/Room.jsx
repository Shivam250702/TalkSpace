import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { useRoom } from '../../hooks/useRoom';
import { getRoom, getBlocked, startRoom, subscribeRoom, unsubscribeRoom, errorMessage } from '../../http';
import { inviteLink } from '../../utils/invite';
import { formatStart } from '../../utils/time';
import { REACTIONS } from '../../config';
import Loader from '../../components/shared/Loader/Loader';
import Card from '../../components/shared/Card/Card';
import Button from '../../components/shared/Button/Button';
import ReportModal from '../../components/ReportModal/ReportModal';
import styles from './Room.module.css';

const ROLE_LABEL = { host: 'Host', cohost: 'Co-host', speaker: 'Speaker', listener: 'Listener' };
const MOD_ROLES = ['host', 'cohost'];

const STATUS_MESSAGES = {
    ended: 'The host ended this room.',
    kicked: 'The host removed you from this room.',
    replaced: 'You opened this room in another tab or window.',
};

const SCHEDULED_POLL_MS = 10000;

// What `me` may do to participant `p`. The host can act on anyone else; a
// co-host only on speakers and listeners.
function canModerate(me, p) {
    if (!me || p.id === me.id) return false;
    if (me.role === 'host') return true;
    return me.role === 'cohost' && !MOD_ROLES.includes(p.role);
}

function Participant({ p, me, speaking, reaction, handPosition, provideRef, actions, onMuteSelf, onReport }) {
    const isMe = me && p.id === me.id;
    const canSpeak = p.role !== 'listener';
    const mod = canModerate(me, p);
    const iAmHost = me?.role === 'host';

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
                        <img className={styles.micImg} src={p.muted ? '/images/mic-mute.png' : '/images/mic.png'} alt="" />
                    </button>
                )}
                {p.handRaised && (
                    <span className={styles.hand} title={handPosition ? `Hand raised, number ${handPosition} in line` : 'Hand raised'}>
                        ✋{handPosition ? <small>{handPosition}</small> : null}
                    </span>
                )}
                {reaction && (
                    <span key={reaction.id} className={styles.reactionBubble}>
                        {reaction.emoji}
                    </span>
                )}
            </div>
            <h4 className={styles.name}>
                {isMe ? (
                    `${p.name} (you)`
                ) : (
                    <Link to={`/profile/${p.id}`} target="_blank" rel="noopener" title="Open profile in a new tab">
                        {p.name}
                    </Link>
                )}
            </h4>
            {MOD_ROLES.includes(p.role) && <span className={styles.roleTag}>{ROLE_LABEL[p.role]}</span>}
            {mod && (
                <div className={styles.hostControls}>
                    {p.role === 'listener' && (
                        <button onClick={() => run(actions.promote)} className={p.handRaised ? styles.primary : ''}>
                            Invite to speak
                        </button>
                    )}
                    {(p.role === 'speaker' || p.role === 'cohost') && !p.muted && (
                        <button onClick={() => run(actions.hostMute)}>Mute</button>
                    )}
                    {(p.role === 'speaker' || p.role === 'cohost') && (
                        <button onClick={() => run(actions.demote)}>Move to audience</button>
                    )}
                    {iAmHost && p.role !== 'cohost' && (
                        <button onClick={() => run(actions.makeCohost, `${p.name} is now a co-host`)}>Make co-host</button>
                    )}
                    {iAmHost && p.role === 'cohost' && (
                        <button onClick={() => run(actions.removeCohost)}>Remove co-host</button>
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
            {!isMe && (
                <button className={styles.reportLink} onClick={() => onReport(p)}>
                    Report
                </button>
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

// Links the host or a co-host pinned for everyone. Moderators can add and remove them.
function PinnedLinks({ links, canEdit, onPin, onUnpin }) {
    const [adding, setAdding] = useState(false);
    const [title, setTitle] = useState('');
    const [url, setUrl] = useState('');

    async function submit(e) {
        e.preventDefault();
        const res = await onPin(title.trim(), url.trim());
        if (res?.ok === false) {
            toast.error(res.error);
            return;
        }
        setTitle('');
        setUrl('');
        setAdding(false);
    }

    if (!links.length && !canEdit) return null;
    return (
        <div className={styles.links} aria-label="Pinned links">
            {links.map((l) => (
                <span key={l.id} className={styles.link}>
                    <span aria-hidden="true">📌</span>
                    <a href={l.url} target="_blank" rel="noopener noreferrer nofollow">
                        {l.title}
                    </a>
                    {canEdit && (
                        <button aria-label={`Unpin ${l.title}`} onClick={() => onUnpin(l.id)}>
                            ✕
                        </button>
                    )}
                </span>
            ))}
            {canEdit && links.length < 3 && !adding && (
                <button className={styles.pinButton} onClick={() => setAdding(true)}>
                    + Pin a link
                </button>
            )}
            {adding && (
                <form className={styles.pinForm} onSubmit={submit}>
                    <input aria-label="Link title" placeholder="Title" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
                    <input aria-label="Link URL" placeholder="https://…" maxLength={500} value={url} onChange={(e) => setUrl(e.target.value)} />
                    <button type="submit">Pin</button>
                    <button type="button" onClick={() => setAdding(false)}>
                        Cancel
                    </button>
                </form>
            )}
        </div>
    );
}

// A room that has not started: when, what, and "Notify me" or "Start now".
function ScheduledRoom({ room, code, onStarted }) {
    const navigate = useNavigate();
    const meId = useSelector((state) => state.auth.user?.id);
    const isOwner = room.ownerId === meId;
    const [subscribed, setSubscribed] = useState(Boolean(room.subscribed));
    const [count, setCount] = useState(room.subscriberCount || 0);
    const [busy, setBusy] = useState(false);

    // Flip to the live room as soon as the host starts it.
    useEffect(() => {
        const t = setInterval(async () => {
            try {
                const { data } = await getRoom(room.id, code);
                if (data.status !== 'scheduled') onStarted(data);
            } catch {
                // Keep showing the schedule; the next poll may work.
            }
        }, SCHEDULED_POLL_MS);
        return () => clearInterval(t);
    }, [room.id, code, onStarted]);

    async function toggle() {
        setBusy(true);
        try {
            const { data } = subscribed ? await unsubscribeRoom(room.id) : await subscribeRoom(room.id, code);
            setSubscribed(data.subscribed);
            setCount(data.subscriberCount);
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
            onStarted(data);
        } catch (err) {
            toast.error(errorMessage(err, 'Could not start the room'));
            setBusy(false);
        }
    }

    return (
        <div className="cardWrapper">
            <Card title={room.topic} icon="celebration">
                <p className={styles.scheduledWhen}>Starts {formatStart(room.scheduledFor).replace(/^(Today|Tomorrow)/, (w) => w.toLowerCase())}</p>
                {room.description && <p className={styles.statusText}>{room.description}</p>}
                <p className={styles.statusText}>
                    Hosted by {isOwner ? 'you' : room.owner?.name} · {count} interested
                </p>
                <div className={styles.scheduledActions}>
                    {isOwner ? (
                        <Button text={busy ? 'Starting…' : 'Start now'} onClick={start} disabled={busy} />
                    ) : (
                        <Button
                            text={subscribed ? '✓ You’ll be notified' : 'Notify me'}
                            onClick={toggle}
                            disabled={busy}
                        />
                    )}
                    <button className={styles.goBackPlain} onClick={() => navigate('/rooms')}>
                        Back to all rooms
                    </button>
                </div>
            </Card>
        </div>
    );
}

function LiveRoom({ room, roomId, code }) {
    const navigate = useNavigate();
    const { status, error, me, participants, chat, links, speaking, reactions, micError, provideRef, actions } = useRoom(
        roomId,
        code
    );
    const [blocked, setBlocked] = useState(() => new Set());
    const [reporting, setReporting] = useState(null);

    // People you blocked: their chat messages stay hidden here.
    useEffect(() => {
        getBlocked()
            .then(({ data }) => setBlocked(new Set(data.map((u) => u.id))))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (micError) toast.warn(micError, { toastId: 'mic' });
    }, [micError]);

    const leave = () => navigate('/rooms');

    const problem = (status === 'error' && error) || STATUS_MESSAGES[status];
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
    // Raised hands first, in the order they went up; then everyone else.
    const raised = participants
        .filter((p) => p.role === 'listener' && p.handRaised)
        .sort((a, b) => (a.handRaisedAt || 0) - (b.handRaisedAt || 0));
    const audience = [...raised, ...participants.filter((p) => p.role === 'listener' && !p.handRaised)];
    const handPosition = (p) => (MOD_ROLES.includes(me.role) ? raised.indexOf(p) + 1 || null : null);
    const lastReaction = (userId) => [...reactions].reverse().find((r) => r.userId === userId);
    const pinned = links || room.links || [];
    const iModerate = MOD_ROLES.includes(me.role);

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
                handPosition={handPosition(p)}
                provideRef={provideRef}
                actions={actions}
                onMuteSelf={actions.toggleMute}
                onReport={setReporting}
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
                            <h2 className={styles.topic}>{room.topic}</h2>
                            <span className={styles.meta}>
                                {room.roomType && `${room.roomType[0].toUpperCase()}${room.roomType.slice(1)} room · `}
                                {participants.length} {participants.length === 1 ? 'person' : 'people'} · you are{' '}
                                {ROLE_LABEL[me.role].toLowerCase()}
                            </span>
                            {room.description && <p className={styles.description}>{room.description}</p>}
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
                            {room.roomType === 'private' && (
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

                    <PinnedLinks links={pinned} canEdit={iModerate} onPin={actions.pinLink} onUnpin={actions.unpinLink} />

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
                        {iModerate && raised.length > 0 && (
                            <span className={styles.handCount}>
                                {' '}
                                · ✋ {raised.length} {raised.length === 1 ? 'hand' : 'hands'} raised
                            </span>
                        )}
                    </h3>
                    {audience.length === 0 ? (
                        <p className={styles.emptyNote}>No listeners yet.</p>
                    ) : (
                        <div className={styles.clientsList}>{renderList(audience)}</div>
                    )}
                </section>
                <Chat messages={chat.filter((m) => !blocked.has(m.user.id))} onSend={actions.sendChat} meId={me.id} />
            </div>
            {reporting && <ReportModal user={reporting} roomId={roomId} onClose={() => setReporting(null)} />}
        </div>
    );
}

const Room = () => {
    const { id: roomId } = useParams();
    const [searchParams] = useSearchParams();
    const code = searchParams.get('code') || undefined;
    const navigate = useNavigate();

    const [room, setRoom] = useState(null);
    const [roomError, setRoomError] = useState('');

    useEffect(() => {
        let cancelled = false;
        setRoom(null);
        setRoomError('');
        getRoom(roomId, code)
            .then(({ data }) => !cancelled && setRoom(data))
            .catch((err) => !cancelled && setRoomError(errorMessage(err, 'Could not load this room')));
        return () => {
            cancelled = true;
        };
    }, [roomId, code]);

    const onStarted = useCallback((data) => {
        toast.success('The room is live');
        setRoom(data);
    }, []);

    if (roomError) {
        return (
            <div className="cardWrapper">
                <Card title="You're not in this room" icon="win">
                    <p className={styles.statusText}>{roomError}</p>
                    <Button text="Back to all rooms" onClick={() => navigate('/rooms')} />
                </Card>
            </div>
        );
    }
    if (!room) return <Loader message="Loading the room..." />;
    if (room.status === 'scheduled') return <ScheduledRoom room={room} code={code} onStarted={onStarted} />;
    return <LiveRoom room={room} roomId={roomId} code={code} />;
};

export default Room;
