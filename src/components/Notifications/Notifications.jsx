import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import socketInit from '../../socket';
import { ACTIONS } from '../../actions';

/**
 * While TalkSpace is open, shows notices sent to this user ("someone you
 * follow is live", "the room you asked about started") as clickable toasts.
 * Browser push (see utils/push.js) covers the times the app is closed.
 */
const Notifications = () => {
    const navigate = useNavigate();
    const { isAuth, user } = useSelector((state) => state.auth);
    const active = Boolean(isAuth && user?.activated);

    useEffect(() => {
        if (!active) return undefined;
        const s = socketInit();
        s.on(ACTIONS.NOTIFICATION, (n) => {
            toast.info(
                <div>
                    <strong>{n.title}</strong>
                    <div>{n.body}</div>
                </div>,
                { toastId: n.roomId || undefined, onClick: () => n.url && navigate(n.url), autoClose: 8000 }
            );
        });
        return () => {
            s.removeAllListeners();
            s.disconnect();
        };
    }, [active, navigate]);

    return null;
};

export default Notifications;
