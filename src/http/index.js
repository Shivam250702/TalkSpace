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
