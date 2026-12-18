import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './Navigation.module.css';
import { useDispatch, useSelector } from 'react-redux';
import { setAuth } from '../../../store/authSlice';
import { toast } from 'react-toastify';
import { logout, errorMessage } from '../../../http';

const Navigation = () => {
    const navigate = useNavigate();
    const brandStyle = {
        color: '#fff',
        textDecoration: 'none',
        fontWeight: 'bold',
        fontSize: '22px',
        display: 'flex',
        alignItems: 'center',
    };

    const logoText = {
        marginLeft: '10px',
    };

    const logoutButton = {
    background: 'none',
    cursor: 'pointer',
    }


    const dispatch = useDispatch();
    const { isAuth, user } = useSelector((state) => state.auth);
    async function logoutUser() {
        try {
            const { data } = await logout();
            dispatch(setAuth(data));
            navigate('/');
        } catch (err) {
            toast.error(errorMessage(err, 'Could not log out'));
        }
    }


    return (
        <nav className={`${styles.navbar} container`}>
            <Link style={brandStyle} to="/">
                <img src="/images/logo.png" alt="logo" />
                <span style={logoText}>TalkSpace</span>
            </Link>
            {isAuth && user && (
                <div className={styles.navRight}>
                    <Link to="/profile/me" className={styles.profileLink} aria-label="Your profile">
                        <h3>{user?.name}</h3>
                    </Link>
                    <Link to="/profile/me" aria-label="Your profile picture">
                        <img
                            className={styles.avatar}
                            src={
                                user.avatar
                                    ? user.avatar
                                    : '/images/monkey-avatar.png'
                            }
                            width="40"
                            height="40"
                            alt="avatar"
                        />
                    </Link>
                    <button
                        style={logoutButton}
                        title="Log out"
                        aria-label="Log out"
                        onClick={logoutUser}
                    >
                        <img src="/images/logout.png" alt="logout" />
                    </button>
                </div>
            )}
        </nav>
    );
};


export default Navigation;