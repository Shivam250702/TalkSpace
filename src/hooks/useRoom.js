import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ACTIONS } from '../actions';
import socketInit from '../socket';
import { iceServers } from '../config';
import { refreshSession } from '../http';

// Room state held by the server and mirrored here.
const initialState = {
    status: 'connecting', // connecting | joined | error | ended | kicked | replaced
    error: '',
    me: null,
    participants: [], // { id, name, avatar, role, muted, handRaised, handRaisedAt }
    chat: [],
    links: null, // pinned links, once the server sends an update
};

function upsert(list, participant) {
    const i = list.findIndex((p) => p.id === participant.id);
    if (i === -1) return [...list, participant];
    const next = list.slice();
    next[i] = participant;
    return next;
}

function reducer(state, action) {
    switch (action.type) {
        case 'joined':
            return {
                ...state,
                status: 'joined',
                error: '',
                me: action.you,
                participants: action.participants,
                chat: action.chat,
            };
        case 'upsert':
            return {
                ...state,
                participants: upsert(state.participants, action.participant),
                me: state.me && state.me.id === action.participant.id ? action.participant : state.me,
            };
        case 'remove':
            if (state.me && action.userId === state.me.id) return state;
            return { ...state, participants: state.participants.filter((p) => p.id !== action.userId) };
        case 'chat':
            return { ...state, chat: [...state.chat, action.message].slice(-100) };
        case 'room':
            return { ...state, links: action.links };
        case 'status':
            return { ...state, status: action.status, error: action.error || '' };
        default:
            return state;
    }
}

const SPEAKING_THRESHOLD = 0.02; // RMS level that counts as talking
const SPEAKING_POLL_MS = 100;
const SPEAKING_HOLD_MS = 500; // keep the ring on through short gaps between words

/**
 * Joins a voice room and manages its WebRTC mesh.
 *
 * Every peer connection carries one audio transceiver. A speaker's microphone
 * is attached with replaceTrack, which needs no renegotiation, so promotion and
 * demotion just swap the track in and out. Listeners never open the mic.
 */
export function useRoom(roomId, code) {
    const [state, dispatch] = useReducer(reducer, initialState);
    const [speaking, setSpeaking] = useState(() => new Set());
    const [reactions, setReactions] = useState([]); // { id, userId, emoji }
    const [micError, setMicError] = useState('');

    const socket = useRef(null);
    const peers = useRef({}); // socketId -> { pc, userId, pendingIce: [] }
    const streams = useRef({}); // userId -> MediaStream (remote, or local mic)
    const audioEls = useRef({}); // userId -> <audio>
    const localTrack = useRef(null);
    const meRef = useRef(null);
    const audioCtx = useRef(null);
    const analysers = useRef({}); // userId -> { analyser, source, data }

    meRef.current = state.me;

    // ---- speaking detection -------------------------------------------------

    const watchStream = useCallback((userId, stream) => {
        try {
            if (!audioCtx.current) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return;
                audioCtx.current = new Ctx();
            }
            analysers.current[userId]?.source.disconnect();
            const source = audioCtx.current.createMediaStreamSource(stream);
            const analyser = audioCtx.current.createAnalyser();
            analyser.fftSize = 2048; // ~45 ms of audio per reading
            source.connect(analyser);
            analysers.current[userId] = { analyser, source, data: new Uint8Array(analyser.fftSize) };
        } catch {
            // Speaking indicators are cosmetic; ignore browsers that refuse.
        }
    }, []);

    const unwatchStream = useCallback((userId) => {
        analysers.current[userId]?.source.disconnect();
        delete analysers.current[userId];
    }, []);

    useEffect(() => {
        const t = setInterval(() => {
            const now = new Set();
            const t0 = Date.now();
            for (const [userId, entry] of Object.entries(analysers.current)) {
                const { analyser, data } = entry;
                analyser.getByteTimeDomainData(data);
                let sum = 0;
                for (let i = 0; i < data.length; i++) {
                    const v = (data[i] - 128) / 128;
                    sum += v * v;
                }
                if (Math.sqrt(sum / data.length) > SPEAKING_THRESHOLD) entry.loudAt = t0;
                if (entry.loudAt && t0 - entry.loudAt < SPEAKING_HOLD_MS) now.add(userId);
            }
            setSpeaking((prev) => {
                if (prev.size === now.size && [...now].every((id) => prev.has(id))) return prev;
                return now;
            });
        }, SPEAKING_POLL_MS);
        return () => clearInterval(t);
    }, []);

    // ---- audio elements -----------------------------------------------------

    const attach = useCallback((userId) => {
        const el = audioEls.current[userId];
        const stream = streams.current[userId];
        if (el && stream && el.srcObject !== stream) el.srcObject = stream;
    }, []);

    // Called from the render with each participant's <audio> element.
    const provideRef = useCallback(
        (userId, el) => {
            if (el) {
                audioEls.current[userId] = el;
                attach(userId);
            } else {
                delete audioEls.current[userId];
            }
        },
        [attach]
    );

    // ---- peer connections ---------------------------------------------------

    const audioSender = (pc) => pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio')?.sender;

    const closePeer = useCallback(
        (peerId) => {
            const peer = peers.current[peerId];
            if (!peer) return;
            peer.pc.close();
            delete peers.current[peerId];
            // Only forget the stream if no other connection belongs to that user.
            if (!Object.values(peers.current).some((p) => p.userId === peer.userId)) {
                delete streams.current[peer.userId];
                unwatchStream(peer.userId);
            }
        },
        [unwatchStream]
    );

    const closeAllPeers = useCallback(() => {
        Object.keys(peers.current).forEach(closePeer);
    }, [closePeer]);

    // ---- microphone ---------------------------------------------------------

    const setTrackOnAllPeers = useCallback(async (track) => {
        await Promise.all(
            Object.values(peers.current).map(async ({ pc }) => {
                const sender = audioSender(pc);
                if (sender) {
                    try {
                        await sender.replaceTrack(track);
                    } catch {
                        // The connection may be closing; nothing to do.
                    }
                }
            })
        );
    }, []);

    const stopMic = useCallback(async () => {
        if (!localTrack.current) return;
        localTrack.current.stop();
        localTrack.current = null;
        const myId = meRef.current?.id;
        if (myId) {
            delete streams.current[myId];
            unwatchStream(myId);
        }
        await setTrackOnAllPeers(null);
    }, [setTrackOnAllPeers, unwatchStream]);

    const startMic = useCallback(async () => {
        if (localTrack.current) return localTrack.current;
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const track = stream.getAudioTracks()[0];
        track.enabled = false;
        localTrack.current = track;
        const myId = meRef.current?.id;
        if (myId) {
            // Muted <audio> for our own tile, plus a speaking indicator.
            streams.current[myId] = stream;
            attach(myId);
            watchStream(myId, stream);
        }
        await setTrackOnAllPeers(track);
        return track;
    }, [attach, setTrackOnAllPeers, watchStream]);

    // Keep the mic in step with our role and mute state from the server.
    const myRole = state.me?.role;
    const myMuted = state.me?.muted;
    useEffect(() => {
        if (state.status !== 'joined' || !myRole) return;
        let cancelled = false;
        (async () => {
            if (myRole === 'listener') {
                await stopMic();
                return;
            }
            try {
                const track = await startMic();
                if (!cancelled) {
                    track.enabled = !myMuted;
                    setMicError('');
                }
            } catch {
                if (!cancelled) {
                    setMicError('Microphone access was blocked. Allow it in your browser to speak.');
                    socket.current?.emit(ACTIONS.MUTE);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [state.status, myRole, myMuted, startMic, stopMic]);

    // ---- socket lifecycle ---------------------------------------------------

    useEffect(() => {
        const s = socketInit();
        socket.current = s;
        let triedRefresh = false;

        const createPeer = (peerId, userId) => {
            const pc = new RTCPeerConnection({ iceServers: iceServers() });
            const peer = { pc, userId, pendingIce: [] };
            peers.current[peerId] = peer;

            pc.onicecandidate = (e) => {
                if (e.candidate) s.emit(ACTIONS.RELAY_ICE, { peerId, icecandidate: e.candidate });
            };
            pc.ontrack = (e) => {
                const stream = e.streams[0] || new MediaStream([e.track]);
                streams.current[userId] = stream;
                attach(userId);
                watchStream(userId, stream);
            };
            pc.onconnectionstatechange = () => {
                if (pc.connectionState === 'failed') pc.restartIce?.();
            };
            return peer;
        };

        const flushIce = async (peer) => {
            const pending = peer.pendingIce.splice(0);
            for (const c of pending) {
                try {
                    await peer.pc.addIceCandidate(c);
                } catch {
                    // Stale candidate; skip it.
                }
            }
        };

        s.on(ACTIONS.ADD_PEER, async ({ peerId, createOffer, user }) => {
            if (peers.current[peerId]) return;
            const peer = createPeer(peerId, user.id);
            if (!createOffer) return;
            const transceiver = peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
            if (localTrack.current) await transceiver.sender.replaceTrack(localTrack.current);
            const offer = await peer.pc.createOffer();
            await peer.pc.setLocalDescription(offer);
            s.emit(ACTIONS.RELAY_SDP, { peerId, sessionDescription: peer.pc.localDescription });
        });

        s.on(ACTIONS.SESSION_DESCRIPTION, async ({ peerId, sessionDescription }) => {
            const peer = peers.current[peerId];
            if (!peer) return;
            try {
                await peer.pc.setRemoteDescription(new RTCSessionDescription(sessionDescription));
                await flushIce(peer);
                if (sessionDescription.type === 'offer') {
                    const transceiver = peer.pc.getTransceivers()[0];
                    if (transceiver) {
                        transceiver.direction = 'sendrecv';
                        if (localTrack.current) await transceiver.sender.replaceTrack(localTrack.current);
                    }
                    const answer = await peer.pc.createAnswer();
                    await peer.pc.setLocalDescription(answer);
                    s.emit(ACTIONS.RELAY_SDP, { peerId, sessionDescription: peer.pc.localDescription });
                }
            } catch (err) {
                console.warn('WebRTC negotiation failed', err);
            }
        });

        s.on(ACTIONS.ICE_CANDIDATE, async ({ peerId, icecandidate }) => {
            const peer = peers.current[peerId];
            if (!peer || !icecandidate) return;
            if (peer.pc.remoteDescription) {
                try {
                    await peer.pc.addIceCandidate(icecandidate);
                } catch {
                    // Stale candidate; skip it.
                }
            } else {
                peer.pendingIce.push(icecandidate);
            }
        });

        s.on(ACTIONS.REMOVE_PEER, ({ peerId, userId }) => {
            closePeer(peerId);
            dispatch({ type: 'remove', userId });
        });

        s.on(ACTIONS.PARTICIPANT_JOINED, ({ participant }) => dispatch({ type: 'upsert', participant }));
        s.on(ACTIONS.PARTICIPANT_UPDATED, ({ participant }) => dispatch({ type: 'upsert', participant }));
        s.on(ACTIONS.CHAT_MESSAGE, (message) => dispatch({ type: 'chat', message }));
        s.on(ACTIONS.ROOM_UPDATED, ({ links }) => dispatch({ type: 'room', links }));
        s.on(ACTIONS.REACTION, (reaction) => {
            setReactions((list) => [...list, reaction]);
            setTimeout(() => setReactions((list) => list.filter((r) => r.id !== reaction.id)), 2500);
        });
        s.on(ACTIONS.KICKED, () => dispatch({ type: 'status', status: 'kicked' }));
        s.on(ACTIONS.ROOM_ENDED, () => dispatch({ type: 'status', status: 'ended' }));
        s.on(ACTIONS.SESSION_REPLACED, () => {
            dispatch({ type: 'status', status: 'replaced' });
            s.disconnect();
        });

        // (Re)join on every connect. A reconnect gets a new socket id, so the old
        // peer connections are useless: drop them and let the server re-pair us.
        s.on('connect', () => {
            closeAllPeers();
            s.emit(ACTIONS.JOIN, { roomId, code }, (res) => {
                if (res?.ok) {
                    dispatch({ type: 'joined', you: res.you, participants: res.participants, chat: res.chat });
                } else {
                    dispatch({ type: 'status', status: 'error', error: res?.error || 'Could not join the room' });
                    s.disconnect();
                }
            });
        });

        s.on('disconnect', () => closeAllPeers());

        // An expired access token: refresh it once, then reconnect.
        s.on('connect_error', async (err) => {
            if (err.message !== 'unauthorized') return;
            if (triedRefresh) {
                dispatch({ type: 'status', status: 'error', error: 'Your session expired. Please sign in again.' });
                s.disconnect();
                return;
            }
            triedRefresh = true;
            try {
                await refreshSession();
                s.connect();
            } catch {
                dispatch({ type: 'status', status: 'error', error: 'Your session expired. Please sign in again.' });
                s.disconnect();
            }
        });

        const analysersMap = analysers;
        return () => {
            s.emit(ACTIONS.LEAVE);
            s.removeAllListeners();
            s.disconnect();
            closeAllPeers();
            localTrack.current?.stop();
            localTrack.current = null;
            Object.values(analysersMap.current).forEach((a) => a.source.disconnect());
            analysersMap.current = {};
            audioCtx.current?.close().catch(() => {});
            audioCtx.current = null;
        };
    }, [roomId, code, attach, watchStream, closePeer, closeAllPeers]);

    // ---- actions ------------------------------------------------------------

    const emit = useCallback(
        (event, payload) =>
            new Promise((resolve) => {
                if (!socket.current) return resolve({ ok: false, error: 'Not connected' });
                socket.current.emit(event, payload, (res) => resolve(res || { ok: true }));
            }),
        []
    );

    const actions = {
        toggleMute: () => {
            // A click is a user gesture: let the browser start audio playback now.
            audioCtx.current?.resume?.();
            socket.current?.emit(meRef.current?.muted ? ACTIONS.UNMUTE : ACTIONS.MUTE);
        },
        raiseHand: () => socket.current?.emit(ACTIONS.RAISE_HAND),
        lowerHand: () => socket.current?.emit(ACTIONS.LOWER_HAND),
        promote: (userId) => emit(ACTIONS.PROMOTE, { userId }),
        demote: (userId) => emit(ACTIONS.DEMOTE, { userId }),
        hostMute: (userId) => emit(ACTIONS.HOST_MUTE, { userId }),
        kick: (userId) => emit(ACTIONS.KICK, { userId }),
        endRoom: () => emit(ACTIONS.END_ROOM, {}),
        makeCohost: (userId) => emit(ACTIONS.MAKE_COHOST, { userId }),
        removeCohost: (userId) => emit(ACTIONS.REMOVE_COHOST, { userId }),
        pinLink: (title, url) => emit(ACTIONS.PIN_LINK, { title, url }),
        unpinLink: (linkId) => emit(ACTIONS.UNPIN_LINK, { linkId }),
        sendChat: (text) => emit(ACTIONS.CHAT_SEND, { text }),
        sendReaction: (emoji) => socket.current?.emit(ACTIONS.REACTION_SEND, { emoji }),
    };

    return { ...state, speaking, reactions, micError, provideRef, actions };
}
