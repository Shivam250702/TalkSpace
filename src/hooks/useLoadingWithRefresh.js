import { useState, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { setAuth } from '../store/authSlice';
import { refreshSession } from '../http';

// Restores the session from the refresh cookie before the app renders.
export function useLoadingWithRefresh() {
    const [loading, setLoading] = useState(true);
    const dispatch = useDispatch();

    useEffect(() => {
        let cancelled = false;
        refreshSession()
            .then(({ data }) => {
                if (!cancelled) dispatch(setAuth(data));
            })
            .catch(() => {
                // Not signed in: stay on the public pages.
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [dispatch]);

    return { loading };
}
