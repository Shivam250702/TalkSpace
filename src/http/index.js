import axios from 'axios';
import { API_URL } from '../config';

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
    },
});

// Endpoints
export const sendOtp = (data) => api.post('/api/send-otp', data);
export const verifyOtp = (data) => api.post('/api/verify-otp', data);
export const activate = (data) => api.post('/api/activate', data);
export const logout = () => api.post('/api/logout');
export const createRoom = (data) => api.post('/api/rooms', data);
export const getAllRooms = (q) => api.get('/api/rooms', { params: q ? { q } : {} });
export const getRoom = (roomId, code) => api.get(`/api/rooms/${roomId}`, { params: code ? { code } : {} });
export const resolveInvite = (code) => api.get(`/api/rooms/invite/${encodeURIComponent(code)}`);
export const endRoom = (roomId) => api.delete(`/api/rooms/${roomId}`);
export const getUpcomingRooms = () => api.get('/api/rooms/upcoming');
export const startRoom = (roomId) => api.post(`/api/rooms/${roomId}/start`);
export const subscribeRoom = (roomId, code) =>
    api.post(`/api/rooms/${roomId}/subscribe`, {}, { params: code ? { code } : {} });
export const unsubscribeRoom = (roomId) => api.delete(`/api/rooms/${roomId}/subscribe`);

// Profiles, following, blocking, reports
export const getProfile = (userId) => api.get(`/api/users/${userId}`);
export const updateMe = (data) => api.patch('/api/me', data);
export const getFollowers = (userId) => api.get(`/api/users/${userId}/followers`);
export const getFollowing = (userId) => api.get(`/api/users/${userId}/following`);
export const follow = (userId) => api.post(`/api/users/${userId}/follow`);
export const unfollow = (userId) => api.delete(`/api/users/${userId}/follow`);
export const block = (userId) => api.post(`/api/users/${userId}/block`);
export const unblock = (userId) => api.delete(`/api/users/${userId}/block`);
export const getBlocked = () => api.get('/api/blocks');
export const report = (data) => api.post('/api/reports', data);

// Push notifications
export const getPushKey = () => api.get('/api/push/key');
export const pushSubscribe = (subscription) => api.post('/api/push/subscribe', subscription);
export const pushUnsubscribe = (endpoint) => api.delete('/api/push/subscribe', { data: { endpoint } });

// On page load: "not signed in" comes back as a normal answer, not a 401 error.
export const checkSession = () => axios.get(`${API_URL}/api/refresh`, { params: { soft: 1 }, withCredentials: true });

// One refresh at a time: parallel 401s all wait on the same request.
let refreshing = null;
export function refreshSession() {
    if (!refreshing) {
        refreshing = axios
            .get(`${API_URL}/api/refresh`, { withCredentials: true })
            .finally(() => {
                refreshing = null;
            });
    }
    return refreshing;
}

const NO_RETRY = ['/api/refresh', '/api/send-otp', '/api/verify-otp', '/api/logout'];

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        if (
            error.response?.status === 401 &&
            original &&
            !original._isRetry &&
            !NO_RETRY.some((path) => original.url?.startsWith(path))
        ) {
            original._isRetry = true;
            try {
                await refreshSession();
                return api.request(original);
            } catch {
                // Refresh failed: fall through and reject with the original 401.
            }
        }
        throw error;
    }
);

// The server's message for a failed request, or a fallback.
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
    if (!err?.response) return 'Cannot reach the server. Check your connection.';
    return err.response.data?.message || fallback;
}

export default api;
