import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import AddRoomModal from '../../components/AddRoomModal/AddRoomModal';
import RoomCard from '../../components/RoomCard/RoomCard';
import styles from './Rooms.module.css';
import { getAllRooms, resolveInvite, errorMessage } from '../../http';
import { parseInvite } from '../../utils/invite';

const REFRESH_MS = 15000;

const Rooms = () => {
    const navigate = useNavigate();
    const [showModal, setShowModal] = useState(false);
    const [rooms, setRooms] = useState([]);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const [invite, setInvite] = useState('');

    // Debounce the search box.
    useEffect(() => {
        const t = setTimeout(() => setSearch(query.trim()), 300);
        return () => clearTimeout(t);
    }, [query]);

    // Load now, then poll so participant counts stay fresh.
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const { data } = await getAllRooms(search);
                if (!cancelled) setRooms(data);
            } catch (err) {
                if (!cancelled) toast.error(errorMessage(err, 'Could not load rooms'), { toastId: 'rooms' });
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        const t = setInterval(load, REFRESH_MS);
        return () => {
            cancelled = true;
            clearInterval(t);
        };
    }, [search]);

    async function joinWithCode(e) {
        e.preventDefault();
        const parsed = parseInvite(invite);
        if (!parsed) {
            toast.error('Paste an invite link or code');
            return;
        }
        try {
            const roomId = parsed.roomId || (await resolveInvite(parsed.code)).data.id;
            navigate(`/room/${roomId}?code=${encodeURIComponent(parsed.code)}`);
        } catch (err) {
            toast.error(errorMessage(err, 'That invite is not valid'));
        }
    }

    return (
        <>
            <div className="container">
                <div className={styles.roomsHeader}>
                    <div className={styles.left}>
                        <span className={styles.heading}>All voice rooms</span>
                        <div className={styles.searchBox}>
                            <img src="/images/search-icon.png" alt="" />
                            <input
                                type="search"
                                aria-label="Search rooms by topic"
                                placeholder="Search by topic"
                                className={styles.searchInput}
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className={styles.right}>
                        <form className={styles.inviteForm} onSubmit={joinWithCode}>
                            <input
                                className={styles.inviteInput}
                                aria-label="Invite link or code"
                                placeholder="Have an invite? Paste it"
                                value={invite}
                                onChange={(e) => setInvite(e.target.value)}
                            />
                            <button type="submit" className={styles.inviteButton}>
                                Join
                            </button>
                        </form>
                        <button onClick={() => setShowModal(true)} className={styles.startRoomButton}>
                            <img src="/images/add-room-icon.png" alt="" />
                            <span>Start a room</span>
                        </button>
                    </div>
                </div>

                {!loading && rooms.length === 0 && (
                    <div className={styles.empty}>
                        {search ? `No live rooms match “${search}”.` : 'No live rooms right now. Start one!'}
                    </div>
                )}
                <div className={styles.roomList}>
                    {rooms.map((room) => (
                        <RoomCard key={room.id} room={room} />
                    ))}
                </div>
            </div>
            {showModal && <AddRoomModal onClose={() => setShowModal(false)} />}
        </>
    );
};

export default Rooms;
