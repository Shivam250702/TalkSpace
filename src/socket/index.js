import { io } from 'socket.io-client';
import { SOCKET_URL } from '../config';

const socketInit = () =>
    io(SOCKET_URL, {
        forceNew: true,
        withCredentials: true,
        reconnectionAttempts: Infinity,
        timeout: 10000,
        transports: ['websocket'],
    });

export default socketInit;
