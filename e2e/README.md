# Two-user browser test

`two-users.e2e.js` drives two people (Alice and Bob) through TalkSpace in headless Chromium, each
with a fake microphone. It checks the real audio level the other side hears, not just that
packets arrive.

What it covers: sign-up by email and by phone, staying signed in across a reload, starting an open
room, listing and joining, hearing the host, raising a hand, inviting to speak, two-way audio,
chat, reactions, the speaking ring, self-mute and host-mute (silence checked), moving back to the
audience, rejoining after a reload, a second tab replacing the first, ending a room, private rooms
(hidden, refused without the code, joined with a pasted invite link), removing someone so they
cannot rejoin, and logging out. Then the social features: the code shown on screen in development,
signing up without a photo, editing a bio, following (counts, lists, "Follows you"), the live notice
and "people you follow" section, scheduling a room and being notified when it starts, co-hosts,
pinned links (and refusing `javascript:` links), reporting, and blocking.

## Run it

1. Start MongoDB and the API with `OTP_DEV_LOG=true` and `RATE_LIMIT_DISABLED=true`, writing its
   log to a file: `node server.js > api.log`. The test reads each one-time code from that log.
2. Build the frontend against that API (`REACT_APP_API_URL=http://localhost:5500 npm run build`)
   and serve `build/` on port 3000 with any static server that falls back to `index.html`.
3. Install Playwright once: `npm i -D playwright && npx playwright install chromium`.
4. Run:

```bash
E2E_API_LOG=../Talkspace-Backend/api.log node e2e/two-users.e2e.js
```

Screenshots go to `e2e/screenshots/`, including both screens whenever a check fails. It exits 0 when every check passes.

Settings: `E2E_WEB` (default `http://localhost:3000`), `E2E_API` (default `http://localhost:5500`), `E2E_API_LOG` (default `./api.log`),
`E2E_SHOTS` (default `e2e/screenshots`).
