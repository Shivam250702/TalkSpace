import freeice from 'freeice';

export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5500';
export const SOCKET_URL = process.env.REACT_APP_SOCKET_SERVER_URL || API_URL;

// STUN servers, plus a TURN server when one is configured.
export function iceServers() {
    const servers = freeice();
    if (process.env.REACT_APP_TURN_URL) {
        servers.push({
            urls: process.env.REACT_APP_TURN_URL,
            username: process.env.REACT_APP_TURN_USERNAME,
            credential: process.env.REACT_APP_TURN_CREDENTIAL,
        });
    }
    return servers;
}

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const REACTIONS = ['👏', '😂', '❤️', '🔥', '👍', '🎉'];
