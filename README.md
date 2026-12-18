# TalkSpace

A voice-room web app in the style of Clubhouse. Sign in with a phone or email OTP, set a name and photo, then start or join live audio rooms. Audio goes peer-to-peer over WebRTC.

Backend: [Shivam250702/Talkspace-Backend](https://github.com/Shivam250702/Talkspace-Backend), which needs to be running for this app to work.

## Features

- **Sign-in.** Phone or email OTP, with "Resend code" after 30 seconds, then a profile step for name and an optional photo. In local development the code is shown on screen. The session is kept in httpOnly cookies and refreshes silently.
- **Profiles.** Bio, followers and following lists, the live rooms someone is in, and Follow, Block and Report buttons. Edit your own profile, turn browser notifications on or off, and manage the people you blocked.
- **Following and notices.** Rooms with people you follow are listed first. When someone you follow goes live, you get a notice in the app, and a browser notification if you turned them on.
- **Scheduled rooms.** Schedule a room for later from the "Start a room" dialog. Others see it under "Upcoming" and tap "Notify me"; the host taps "Start now".
- **Rooms list.** Live rooms with participant counts that update every 15 seconds. Search by topic, and join a private room by pasting its invite link or code.
- **Room types:**
  - **Open:** stage-style. Listeners raise a hand and the host invites them to speak.
  - **Social:** everyone can speak.
  - **Private:** unlisted, reached by invite link.
- **In a room:**
  - Separate "On stage" and "Listening" sections, with a speaking indicator (green ring).
  - Mute/unmute, raise or lower your hand, emoji reactions, and a text chat panel.
- **Host controls.** Invite to speak, move to audience, mute, remove (removed users can't rejoin), make or remove co-hosts, pin up to 3 links, copy invite link, end room. Co-hosts get the same controls over speakers and listeners. Raised hands are numbered in the order they went up.
- **Safety.** Report anyone from their tile in a room or from their profile. Chat from people you blocked is hidden.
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

## Deploying to Netlify

[netlify.toml](netlify.toml) sets the build, the redirect that makes routes like `/rooms` work on refresh, and caching headers. Deploy the API first ([backend README](https://github.com/Shivam250702/Talkspace-Backend#deploying-to-render)).

1. **Create the site.** In Netlify, choose Add new site > Import an existing project and pick this repo. Build settings come from `netlify.toml`.
2. **Environment variables.** Set these before the first build, because the build bakes them in:
   - `REACT_APP_API_URL`: the Render API URL, e.g. `https://talkspace-api.onrender.com`.
   - Optional TURN relay for people on strict networks: `REACT_APP_TURN_URL`, `REACT_APP_TURN_USERNAME`, `REACT_APP_TURN_CREDENTIAL`.
3. **Deploy.** Then put the site URL into the API's `CLIENT_ORIGINS` on Render. A change to an environment variable needs a new deploy here.

Notes:
- **Deploy previews** (`deploy-preview-N--site.netlify.app`) are different origins. Add them to `CLIENT_ORIGINS` if you want them to sign in.
- **HTTPS.** Microphone access and browser notifications need HTTPS, which Netlify provides.

## How audio works

Each person in a room holds one `RTCPeerConnection` to every other person (a mesh), and the backend only relays the signalling. Every connection carries a single audio transceiver. Becoming a speaker attaches your microphone with `replaceTrack`, and moving to the audience detaches it, so neither needs renegotiation.

A mesh suits rooms with up to about 8 active participants. Bigger rooms need an SFU such as mediasoup or LiveKit.

The logic lives in [src/hooks/useRoom.js](src/hooks/useRoom.js). Socket event names are in [src/actions.js](src/actions.js) and must match the backend copy.
