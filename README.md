# TalkSpace

A voice-room web app in the style of Clubhouse. Sign in with a phone or email OTP, set a name and photo, then start or join live audio rooms. Audio goes peer-to-peer over WebRTC.

Backend: [Shivam250702/Talkspace-Backend](https://github.com/Shivam250702/Talkspace-Backend), which needs to be running for this app to work.

## Features

- **Sign-in.** Phone or email OTP, then a profile step for name and photo. The session is kept in httpOnly cookies and refreshes silently.
- **Rooms list.** Live rooms with participant counts that update every 15 seconds. Search by topic, and join a private room by pasting its invite link or code.
- **Room types:**
  - **Open:** stage-style. Listeners raise a hand and the host invites them to speak.
  - **Social:** everyone can speak.
  - **Private:** unlisted, reached by invite link.
- **In a room:**
  - Separate "On stage" and "Listening" sections, with a speaking indicator (green ring).
  - Mute/unmute, raise or lower your hand, emoji reactions, and a text chat panel.
- **Host controls.** Invite to speak, move to audience, mute, remove (removed users can't rejoin), copy invite link, end room.
- **Microphone handling.** Listeners never open the microphone; it turns on only when you become a speaker.

## Getting started

```bash
cp .env.example .env    # point it at your backend
npm install
npm start               # http://localhost:3000
```

Set `CLIENT_ORIGINS=http://localhost:3000` on the backend so it accepts this app's requests.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Dev server |
| `npm test` | Unit tests (Jest + Testing Library) |
| `npm run build` | Production build in `build/` |

## Environment

See [.env.example](.env.example).

- `REACT_APP_API_URL` and `REACT_APP_SOCKET_SERVER_URL` point at the backend.
- `REACT_APP_TURN_*` optionally adds a TURN server. Users on strict corporate or mobile networks need one to connect.

## How audio works

Each person in a room holds one `RTCPeerConnection` to every other person (a mesh), and the backend only relays the signalling. Every connection carries a single audio transceiver. Becoming a speaker attaches your microphone with `replaceTrack`, and moving to the audience detaches it, so neither needs renegotiation.

A mesh suits rooms with up to about 8 active participants. Bigger rooms need an SFU such as mediasoup or LiveKit.

The logic lives in [src/hooks/useRoom.js](src/hooks/useRoom.js). Socket event names are in [src/actions.js](src/actions.js) and must match the backend copy.
