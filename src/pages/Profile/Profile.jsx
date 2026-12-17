import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
    getProfile,
    getFollowers,
    getFollowing,
    getBlocked,
    follow,
    unfollow,
    block,
    unblock,
    updateMe,
    errorMessage,
} from '../../http';
import { setAuth } from '../../store/authSlice';
import { AVATAR_MAX_BYTES } from '../../config';
import { pushSupported, pushStatus, enablePush, disablePush } from '../../utils/push';
import Loader from '../../components/shared/Loader/Loader';
import RoomCard from '../../components/RoomCard/RoomCard';
import ReportModal from '../../components/ReportModal/ReportModal';
import styles from './Profile.module.css';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const avatarOf = (u) => u?.avatar || '/images/monkey-avatar.png';

function PeopleList({ people, empty }) {
    if (!people) return <p className={styles.muted}>Loading…</p>;
    if (people.length === 0) return <p className={styles.muted}>{empty}</p>;
    return (
        <ul className={styles.people}>
            {people.map((p) => (
                <li key={p.id}>
                    <Link to={`/profile/${p.id}`}>
                        <img src={avatarOf(p)} alt="" />
                        <div>
                            <strong>{p.name}</strong>
                            {p.bio && <span>{p.bio}</span>}
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function EditProfile({ profile, onSaved, onCancel }) {
    const dispatch = useDispatch();
    const [name, setName] = useState(profile.name || '');
    const [bio, setBio] = useState(profile.bio || '');
    const [avatar, setAvatar] = useState(null);
    const [saving, setSaving] = useState(false);

    function pickPhoto(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!IMAGE_TYPES.includes(file.type)) return toast.error('Choose a PNG, JPEG or WebP image');
        if (file.size > AVATAR_MAX_BYTES) return toast.error('Choose an image of 2 MB or less');
        const reader = new FileReader();
        reader.onloadend = () => setAvatar(reader.result);
        reader.readAsDataURL(file);
        return undefined;
    }

    async function save(e) {
        e.preventDefault();
        if (!name.trim()) return toast.error('Your name cannot be empty');
        setSaving(true);
        try {
            const body = { name: name.trim(), bio: bio.trim() };
            if (avatar) body.avatar = avatar;
            const { data } = await updateMe(body);
            dispatch(setAuth(data));
            toast.success('Profile saved');
            onSaved();
        } catch (err) {
            toast.error(errorMessage(err, 'Could not save your profile'));
            setSaving(false);
        }
        return undefined;
    }

    return (
        <form className={styles.editForm} onSubmit={save}>
            <div className={styles.editPhoto}>
                <img src={avatar || avatarOf(profile)} alt="" />
                <label htmlFor="profilePhoto">Change photo</label>
                <input id="profilePhoto" type="file" accept="image/png,image/jpeg,image/webp" onChange={pickPhoto} />
            </div>
            <label>
                Name
                <input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
                Bio <span className={styles.muted}>{bio.length}/160</span>
                <textarea
                    value={bio}
                    maxLength={160}
                    placeholder="A line about you and what you like to talk about"
                    onChange={(e) => setBio(e.target.value)}
                />
            </label>
            <div className={styles.row}>
                <button type="button" className={styles.secondary} onClick={onCancel}>
                    Cancel
                </button>
                <button type="submit" className={styles.primary} disabled={saving}>
                    {saving ? 'Saving…' : 'Save'}
                </button>
            </div>
        </form>
    );
}

function NotificationsToggle() {
    const [state, setState] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!pushSupported()) {
            setState({ supported: false });
            return;
        }
        pushStatus()
            .then(setState)
            .catch(() => setState({ supported: true, enabled: false }));
    }, []);

    if (!state) return null;
    let note = null;
    if (!state.supported) note = 'This browser does not support notifications.';
    else if (!state.enabled) note = 'Browser notifications are not set up on this server. You still get notices while TalkSpace is open.';
    else if (state.permission === 'denied') note = 'Notifications are blocked in your browser settings.';

    async function toggle() {
        setBusy(true);
        try {
            if (state.subscribed) {
                await disablePush();
                toast.info('Browser notifications turned off');
            } else {
                await enablePush();
                toast.success('You’ll get a notification when people you follow go live');
            }
            setState(await pushStatus());
        } catch (err) {
            toast.error(err.message || 'Could not change notifications');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className={styles.section}>
            <h3>Notifications</h3>
            {note ? (
                <p className={styles.muted}>{note}</p>
            ) : (
                <div className={styles.row}>
                    <span>Tell me when people I follow go live, or a room I asked about starts.</span>
                    <button className={state.subscribed ? styles.secondary : styles.primary} disabled={busy} onClick={toggle}>
                        {state.subscribed ? 'Turn off' : 'Turn on'}
                    </button>
                </div>
            )}
        </section>
    );
}

function BlockedPeople() {
    const [people, setPeople] = useState(null);
    const load = useCallback(() => {
        getBlocked()
            .then(({ data }) => setPeople(data))
            .catch(() => setPeople([]));
    }, []);
    useEffect(load, [load]);

    async function undo(p) {
        try {
            await unblock(p.id);
            toast.success(`${p.name} is unblocked`);
            load();
        } catch (err) {
            toast.error(errorMessage(err, 'Could not unblock'));
        }
    }

    return (
        <section className={styles.section}>
            <h3>Blocked people</h3>
            {people && people.length === 0 && <p className={styles.muted}>You haven’t blocked anyone.</p>}
            <ul className={styles.people}>
                {(people || []).map((p) => (
                    <li key={p.id}>
                        <div className={styles.personStatic}>
                            <img src={avatarOf(p)} alt="" />
                            <strong>{p.name}</strong>
                        </div>
                        <button className={styles.secondary} onClick={() => undo(p)}>
                            Unblock
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

const Profile = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const me = useSelector((state) => state.auth.user);
    const userId = id === 'me' ? me?.id : id;

    const [profile, setProfile] = useState(null);
    const [error, setError] = useState('');
    const [tab, setTab] = useState('rooms');
    const [lists, setLists] = useState({ followers: null, following: null });
    const [editing, setEditing] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await getProfile(userId);
            setProfile(data);
            setError('');
        } catch (err) {
            setError(errorMessage(err, 'Could not load this profile'));
        }
    }, [userId]);

    useEffect(() => {
        setProfile(null);
        setTab('rooms');
        setEditing(false);
        setLists({ followers: null, following: null });
        load();
    }, [load]);

    useEffect(() => {
        if (tab === 'rooms' || lists[tab]) return;
        const fetcher = tab === 'followers' ? getFollowers : getFollowing;
        fetcher(userId)
            .then(({ data }) => setLists((l) => ({ ...l, [tab]: data })))
            .catch(() => setLists((l) => ({ ...l, [tab]: [] })));
    }, [tab, userId, lists]);

    async function toggleFollow() {
        setBusy(true);
        try {
            const { data } = profile.isFollowing ? await unfollow(userId) : await follow(userId);
            setProfile((p) => ({ ...p, isFollowing: data.isFollowing, followers: data.followers }));
            setLists((l) => ({ ...l, followers: null }));
        } catch (err) {
            toast.error(errorMessage(err, 'Could not update'));
        } finally {
            setBusy(false);
        }
    }

    async function toggleBlock() {
        if (!profile.blocked && !window.confirm(`Block ${profile.name}? They won’t be able to join your rooms, and you won’t see their rooms or messages.`)) {
            return;
        }
        setBusy(true);
        try {
            if (profile.blocked) {
                await unblock(userId);
                toast.success(`${profile.name} is unblocked`);
            } else {
                await block(userId);
                toast.success(`${profile.name} is blocked`);
            }
            await load();
        } catch (err) {
            toast.error(errorMessage(err, 'Could not update'));
        } finally {
            setBusy(false);
        }
    }

    if (error) {
        return (
            <div className="container">
                <p className={styles.errorBox}>{error}</p>
                <button className={styles.secondary} onClick={() => navigate('/rooms')}>
                    Back to rooms
                </button>
            </div>
        );
    }
    if (!profile) return <Loader message="Loading profile…" />;

    return (
        <div className="container">
            <div className={styles.card}>
                {editing ? (
                    <EditProfile
                        profile={profile}
                        onCancel={() => setEditing(false)}
                        onSaved={() => {
                            setEditing(false);
                            load();
                        }}
                    />
                ) : (
                    <div className={styles.header}>
                        <img className={styles.avatar} src={avatarOf(profile)} alt="" />
                        <div className={styles.info}>
                            <h2>
                                {profile.name}
                                {profile.followsYou && <span className={styles.followsYou}>Follows you</span>}
                            </h2>
                            {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : profile.isMe && <p className={styles.muted}>Add a bio so people know what you talk about.</p>}
                            <div className={styles.counts}>
                                <button className={tab === 'followers' ? styles.activeTab : ''} onClick={() => setTab('followers')}>
                                    <strong>{profile.followers}</strong> followers
                                </button>
                                <button className={tab === 'following' ? styles.activeTab : ''} onClick={() => setTab('following')}>
                                    <strong>{profile.following}</strong> following
                                </button>
                            </div>
                        </div>
                        <div className={styles.actions}>
                            {profile.isMe ? (
                                <button className={styles.secondary} onClick={() => setEditing(true)}>
                                    Edit profile
                                </button>
                            ) : (
                                <>
                                    {!profile.blocked && (
                                        <button
                                            className={profile.isFollowing ? styles.secondary : styles.primary}
                                            disabled={busy}
                                            onClick={toggleFollow}
                                        >
                                            {profile.isFollowing ? 'Following' : 'Follow'}
                                        </button>
                                    )}
                                    <button className={styles.secondary} disabled={busy} onClick={toggleBlock}>
                                        {profile.blocked ? 'Unblock' : 'Block'}
                                    </button>
                                    <button className={styles.secondary} onClick={() => setReporting(true)}>
                                        Report
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <div className={styles.tabs} role="tablist">
                {['rooms', 'followers', 'following'].map((t) => (
                    <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? styles.activeTab : ''} onClick={() => setTab(t)}>
                        {t === 'rooms' ? 'Live now' : t[0].toUpperCase() + t.slice(1)}
                    </button>
                ))}
            </div>

            {tab === 'rooms' &&
                (profile.liveRooms.length ? (
                    <div className={styles.rooms}>
                        {profile.liveRooms.map((room) => (
                            <RoomCard key={room.id} room={room} />
                        ))}
                    </div>
                ) : (
                    <p className={styles.muted}>{profile.isMe ? 'You are' : `${profile.name} is`} not in a live room right now.</p>
                ))}
            {tab === 'followers' && <PeopleList people={lists.followers} empty="No followers yet." />}
            {tab === 'following' && <PeopleList people={lists.following} empty="Not following anyone yet." />}

            {profile.isMe && (
                <>
                    <NotificationsToggle />
                    <BlockedPeople />
                </>
            )}

            {reporting && <ReportModal user={profile} onClose={() => setReporting(false)} />}
        </div>
    );
};

export default Profile;
