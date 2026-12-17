// Two-user end-to-end walk of TalkSpace in headless Chromium with fake microphones.
// Needs the API running with OTP_DEV_LOG=true and its JSON log written to E2E_API_LOG,
// and the built frontend served at E2E_WEB. See e2e/README.md.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const WEB = process.env.E2E_WEB || 'http://localhost:3000';
const API = process.env.E2E_API || 'http://localhost:5500';
const API_LOG = process.env.E2E_API_LOG || path.resolve('api.log');
const SHOTS = process.env.E2E_SHOTS || path.resolve(__dirname, 'screenshots');
const AVATAR = path.resolve(__dirname, '../public/images/monkey-avatar.png');
const results = [];
let step = 0;

async function check(name, fn) {
    try {
        await fn();
        results.push(['PASS', name]);
        console.log('PASS', name);
    } catch (e) {
        results.push(['FAIL', name, e.message.split('\n')[0]]);
        // Keep a picture of both screens at the moment of failure.
        for (const [who, u] of [['alice', globalThis.__A], ['bob', globalThis.__B]]) {
            if (u?.page && !u.page.isClosed()) await shot(u.page, `FAIL-${who}`).catch(() => {});
        }
        console.log('FAIL', name, '-', e.message.split('\n').slice(0, 3).join(' | '));
    }
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-${name}.png` });

function otpFor(identifier) {
    const lines = fs.readFileSync(API_LOG, 'utf8').trim().split('\n').reverse();
    for (const l of lines) {
        try {
            const j = JSON.parse(l);
            if (j.otp && j.to === identifier) return String(j.otp);
        } catch {}
    }
    throw new Error('no OTP logged for ' + identifier);
}

// Keep every RTCPeerConnection so the test can read its stats.
const initScript = () => {
    const Orig = window.RTCPeerConnection;
    window.__pcs = [];
    window.RTCPeerConnection = function (...a) {
        const pc = new Orig(...a);
        window.__pcs.push(pc);
        return pc;
    };
    window.RTCPeerConnection.prototype = Orig.prototype;
};
async function audioStats(page) {
    return page.evaluate(async () => {
        let recv = 0, sent = 0, live = 0;
        for (const pc of window.__pcs) {
            if (pc.connectionState === 'closed') continue;
            if (pc.connectionState === 'connected') live++;
            const s = await pc.getStats();
            s.forEach((r) => {
                if (r.type === 'inbound-rtp' && r.kind === 'audio') recv += r.bytesReceived || 0;
                if (r.type === 'outbound-rtp' && r.kind === 'audio') sent += r.bytesSent || 0;
            });
        }
        return { recv, sent, live };
    });
}
async function remoteLevel(page, ms = 3000) {
    return page.evaluate(async (ms) => {
        const ctx = new AudioContext();
        const tracks = window.__pcs.filter((pc) => pc.connectionState !== 'closed').flatMap((pc) => pc.getReceivers()).map((r) => r.track).filter((t) => t && t.kind === 'audio' && t.readyState === 'live');
        const meters = tracks.map((t) => { const a = ctx.createAnalyser(); a.fftSize = 512; ctx.createMediaStreamSource(new MediaStream([t])).connect(a); return a; });
        let max = 0; const d = new Uint8Array(512);
        for (let i = 0; i < ms / 50; i++) {
            for (const a of meters) { a.getByteTimeDomainData(d); let s = 0; for (const v of d) s += ((v - 128) / 128) ** 2; max = Math.max(max, Math.sqrt(s / d.length)); }
            await new Promise((r) => setTimeout(r, 50));
        }
        ctx.close();
        return max;
    }, ms);
}
async function expectSound(page, who) {
    const level = await remoteLevel(page);
    console.log(`   ${who} hears level ${level.toFixed(3)}`);
    if (level < 0.02) throw new Error(`${who} hears silence (${level.toFixed(4)})`);
}
async function expectSilence(page, who) {
    const level = await remoteLevel(page);
    console.log(`   ${who} hears level ${level.toFixed(3)}`);
    if (level >= 0.02) throw new Error(`${who} still hears sound (${level.toFixed(4)})`);
}
async function waitAudio(page, key, min = 2000, ms = 15000) {
    const end = Date.now() + ms;
    let s;
    while (Date.now() < end) {
        s = await audioStats(page);
        if (s[key] > min) return s;
        await page.waitForTimeout(500);
    }
    throw new Error(`${key} stayed low: ${JSON.stringify(s)}`);
}

async function myId(page) {
    return page.evaluate(async (api) => (await (await fetch(`${api}/api/me`, { credentials: 'include' })).json()).user.id, API);
}

async function newRoom(page, topic, { type, later, description } = {}) {
    await page.goto(WEB + '/rooms');
    await page.getByRole('button', { name: 'Start a room' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input').first().fill(topic);
    if (description) await dialog.getByLabel('Description (optional)').fill(description);
    if (type) await dialog.getByRole('radio', { name: type }).click();
    if (later) await page.getByLabel('Schedule for later').check();
    await page.getByRole('button', { name: later ? 'Schedule' : "Let's go", exact: true }).click();
    await page.waitForURL('**/room/**');
    return page.url();
}

async function signUp(browser, { email, phone, name, photo = true }) {
    const ctx = await browser.newContext({ permissions: ['microphone', 'clipboard-read', 'clipboard-write'], viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(initScript);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`[${name} pageerror]`, e.message));
    page.on('console', (m) => m.type() === 'error' && console.log(`[${name} console]`, m.text()));
    await page.goto(WEB);
    await page.getByRole('button', { name: "Let's Go" }).click();
    if (email) {
        await page.getByRole('button', { name: 'email' }).click();
        await page.getByPlaceholder('you@example.com').fill(email);
    } else {
        await page.getByPlaceholder('+91 98765 43210').fill(phone);
    }
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByText(/Enter the code/).waitFor();
    await shot(page, `${name}-otp`);
    // Development mode shows the code on screen. Alice uses the button; Bob types it.
    const shown = (await page.getByTestId('dev-otp').textContent({ timeout: 5000 })).trim();
    if (shown !== otpFor(email || phone)) throw new Error('code on screen does not match the server log');
    if (email) {
        await page.getByRole('button', { name: 'Use it' }).click();
    } else {
        await page.getByLabel('6-digit code').fill(shown);
        await page.getByRole('button', { name: 'Next' }).click();
    }
    await page.getByText('What’s your full name?').waitFor();
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByText(`Okay, ${name}`).waitFor();
    if (photo) {
        await page.locator('#avatarInput').setInputFiles(AVATAR);
        await page.getByRole('button', { name: 'Next' }).click();
    } else {
        await page.getByRole('button', { name: 'Use this photo' }).click();
    }
    await page.waitForURL('**/rooms');
    return { ctx, page };
}

(async () => {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const f of fs.readdirSync(SHOTS)) fs.unlinkSync(path.join(SHOTS, f));
    const browser = await chromium.launch({
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
    });
    const run = Date.now().toString().slice(-6);
    let A, B;

    await check('Alice signs up by email (OTP, name, photo)', async () => {
        A = await signUp(browser, { email: `alice${run}@example.com`, name: 'Alice' });
        globalThis.__A = A;
        await shot(A.page, 'alice-rooms-empty');
    });
    await check('Bob signs up by phone', async () => {
        B = await signUp(browser, { phone: `+9198${run}11`, name: 'Bob', photo: false });
        globalThis.__B = B;
    });
    await check('Session survives a reload (refresh cookie)', async () => {
        await B.page.reload();
        await B.page.waitForURL('**/rooms');
        await B.page.getByText('Start a room').waitFor();
    });

    let openUrl;
    await check('Alice starts an open room and is host', async () => {
        await A.page.getByRole('button', { name: 'Start a room' }).click();
        await A.page.getByRole('dialog').locator('input').first().fill('E2E open stage');
        await A.page.getByRole('dialog').getByRole('button', { name: "Let's go", exact: true }).click();
        await A.page.waitForURL('**/room/**');
        await A.page.getByText('you are host').waitFor();
        // Everyone joins muted; the host unmutes to talk.
        await A.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).click();
        await A.page.locator('[class*=actions]').getByRole('button', { name: 'Mute', exact: true }).waitFor();
        openUrl = A.page.url();
        await shot(A.page, 'alice-host-alone');
    });
    await check('Bob sees the room in the list and joins as listener', async () => {
        await B.page.getByText('E2E open stage').waitFor({ timeout: 20000 });
        await shot(B.page, 'bob-rooms-list');
        await B.page.getByText('E2E open stage').click();
        await B.page.getByText('you are listener').waitFor();
        await A.page.getByText('2 people').waitFor();
    });
    await check('Listener hears the host (WebRTC audio flows A→B)', async () => {
        await waitAudio(B.page, 'recv');
        await expectSound(B.page, 'Bob');
    });
    await check('Listener sends no audio', async () => {
        const s = await audioStats(B.page);
        if (s.sent > 0) throw new Error('listener sent ' + s.sent + ' bytes');
    });
    await check('Bob raises hand; host sees it', async () => {
        await B.page.getByRole('button', { name: 'Raise hand', exact: true }).click();
        await A.page.getByText('1 hand raised').waitFor();
        await shot(A.page, 'alice-sees-hand');
    });
    await check('Host invites Bob to speak; host hears Bob (B→A audio)', async () => {
        await A.page.getByRole('button', { name: 'Invite to speak' }).click();
        await B.page.getByText('you are speaker').waitFor();
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).waitFor();
        await A.page.locator('[class*=actions]').getByRole('button', { name: 'Mute', exact: true }).click(); // host goes quiet
        await expectSilence(A.page, 'Alice (Bob still muted)');
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).click();
        await A.page.getByRole('button', { name: 'Speaking', exact: true }).waitFor();
        await expectSound(A.page, 'Alice');
        await shot(B.page, 'bob-on-stage');
    });
    await check('Chat both ways', async () => {
        await B.page.getByPlaceholder('Type a message').fill('hello from Bob');
        await B.page.getByRole('button', { name: 'Send' }).click();
        await A.page.getByText('hello from Bob').waitFor();
        await A.page.getByPlaceholder('Type a message').fill('hi Bob 👋');
        await A.page.keyboard.press('Enter');
        await B.page.getByText('hi Bob 👋').waitFor();
    });
    await check('Reaction shows on the other side', async () => {
        await A.page.getByRole('button', { name: 'React 🔥' }).click();
        await B.page.locator('[class*=reactionBubble]', { hasText: '🔥' }).waitFor({ timeout: 5000 });
        await shot(B.page, 'bob-sees-reaction');
    });
    await check('Speaking indicator lights for the fake mic', async () => {
        await A.page.locator('[class*=userHead][class*=speaking]').first().waitFor({ timeout: 8000 });
        await shot(A.page, 'alice-sees-bob-speaking');
    });
    await check('Bob mutes himself; host sees muted mic', async () => {
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Mute', exact: true }).click();
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).waitFor();
        try {
            await A.page.getByRole('button', { name: 'Muted', exact: true }).waitFor({ timeout: 8000 });
            await expectSilence(A.page, 'Alice (Bob muted himself)');
        } catch (e) {
            console.log('   A buttons:', await A.page.locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.textContent.trim()).join(' | ')));
            console.log('   B buttons:', await B.page.locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.textContent.trim()).join(' | ')));
            throw e;
        }
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).click();
        await A.page.getByRole('button', { name: 'Speaking', exact: true }).waitFor();
    });
    await check('Host mutes Bob', async () => {
        await A.page.locator('[class*=hostControls]').getByRole('button', { name: 'Mute', exact: true }).click();
        await B.page.locator('[class*=actions]').getByRole('button', { name: 'Unmute', exact: true }).waitFor();
        await A.page.getByRole('button', { name: 'Muted', exact: true }).waitFor();
        await expectSilence(A.page, 'Alice (host muted Bob)');
    });
    await check('Host moves Bob back to audience', async () => {
        await A.page.getByRole('button', { name: 'Move to audience' }).click();
        await B.page.getByText('you are listener').waitFor();
    });
    await check('Bob reloads inside the room and rejoins', async () => {
        await B.page.reload();
        await B.page.getByText('you are listener').waitFor({ timeout: 20000 });
        await A.page.getByText('2 people').waitFor();
        await waitAudio(B.page, 'recv');
    });
    await check('Second tab replaces the first session', async () => {
        const p2 = await B.ctx.newPage();
        await p2.goto(openUrl);
        await p2.getByText('you are listener').waitFor({ timeout: 20000 });
        await B.page.getByText("You're not in this room").waitFor();
        await shot(B.page, 'bob-session-replaced');
        await B.page.close();
        B.page = p2;
        await A.page.getByText('2 people').waitFor();
    });
    await check('Host ends the room; Bob is told', async () => {
        A.page.once('dialog', (d) => d.accept());
        await A.page.getByRole('button', { name: 'End room' }).click();
        await B.page.getByText("You're not in this room").waitFor();
        await shot(B.page, 'bob-room-ended');
        await A.page.waitForURL('**/rooms');
    });

    let privUrl;
    await check('Private room: hidden from list, needs the code', async () => {
        await A.page.getByRole('button', { name: 'Start a room' }).click();
        await A.page.getByRole('dialog').locator('input').first().fill('E2E private');
        await A.page.getByRole('dialog').getByRole('radio', { name: 'Private' }).click();
        await A.page.getByRole('dialog').getByRole('button', { name: "Let's go", exact: true }).click();
        await A.page.waitForURL('**/room/**');
        privUrl = A.page.url();
        if (!privUrl.includes('code=')) throw new Error('no code in URL ' + privUrl);
        await B.page.goto(WEB + '/rooms');
        await B.page.waitForTimeout(2000);
        if (await B.page.getByText('E2E private').count()) throw new Error('private room listed');
        await B.page.goto(privUrl.split('?')[0]);
        await B.page.getByText("You're not in this room").waitFor();
        await shot(B.page, 'bob-private-no-code');
    });
    await check('Private room: joins with the invite link pasted on /rooms', async () => {
        await B.page.goto(WEB + '/rooms');
        await B.page.getByPlaceholder('Have an invite? Paste it').fill(privUrl);
        await B.page.getByRole('button', { name: 'Join' }).click();
        await B.page.getByText('you are listener').waitFor();
        await A.page.getByText('2 people').waitFor();
    });
    await check('Host removes Bob; he cannot rejoin', async () => {
        A.page.once('dialog', (d) => d.accept());
        await A.page.getByRole('button', { name: 'Remove' }).click();
        await B.page.getByText("You're not in this room").waitFor();
        await shot(B.page, 'bob-removed');
        await B.page.goto(privUrl);
        await B.page.getByText("You're not in this room").waitFor();
        await A.page.getByText('1 person').waitFor();
    });

    // ---- profiles, following, notices, scheduling, co-hosts, links, reports, blocking ----
    let aliceId, bobId;
    await check('Tab title says TalkSpace and a signed-out load has no 401 errors', async () => {
        if ((await A.page.title()) !== 'TalkSpace') throw new Error('title is ' + (await A.page.title()));
        const ctx = await browser.newContext();
        const p = await ctx.newPage();
        const errors = [];
        p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await p.goto(WEB);
        await p.getByRole('button', { name: "Let's Go" }).waitFor();
        await ctx.close();
        if (errors.length) throw new Error(errors.join(' | '));
    });
    await check('Bob, with no photo, shows the default avatar', async () => {
        await B.page.goto(WEB + '/rooms');
        const src = await B.page.getByRole('img', { name: 'avatar' }).getAttribute('src');
        if (!src.includes('monkey-avatar')) throw new Error('avatar is ' + src);
    });
    await check('Profile: Alice edits her bio', async () => {
        aliceId = await myId(A.page);
        bobId = await myId(B.page);
        await A.page.goto(WEB + '/profile/me');
        await A.page.getByRole('button', { name: 'Edit profile' }).click();
        await A.page.getByPlaceholder('A line about you').fill('I host the Friday AMA.');
        await A.page.getByRole('button', { name: 'Save' }).click();
        await A.page.getByText('I host the Friday AMA.').waitFor();
        await shot(A.page, 'alice-profile');
    });
    await check('Profile: Bob follows Alice; counts and lists update', async () => {
        await B.page.goto(`${WEB}/profile/${aliceId}`);
        await B.page.getByText('I host the Friday AMA.').waitFor();
        await B.page.getByRole('button', { name: 'Follow', exact: true }).click();
        await B.page.getByRole('button', { name: 'Following', exact: true }).waitFor();
        await B.page.getByRole('button', { name: '1 followers' }).click();
        await B.page.getByRole('link', { name: /Bob/ }).waitFor();
        await A.page.goto(`${WEB}/profile/${bobId}`);
        await A.page.getByText('Follows you').waitFor();
    });
    await check('Following: Bob gets a notice and a "people you follow" section when Alice goes live', async () => {
        await B.page.goto(WEB + '/rooms');
        await B.page.getByRole('button', { name: 'Start a room' }).waitFor();
        await newRoom(A.page, `Followed room ${run}`);
        await B.page.getByText('Alice is live').waitFor({ timeout: 10000 });
        await B.page.reload();
        await B.page.getByRole('heading', { name: 'With people you follow' }).waitFor();
        await B.page.getByRole('region', { name: 'Rooms with people you follow' }).getByText(`Followed room ${run}`).waitFor();
        await shot(B.page, 'bob-following-section');
        A.page.once('dialog', (d) => d.accept());
        await A.page.getByRole('button', { name: 'End room' }).click();
        await A.page.waitForURL('**/rooms');
    });
    let schedUrl;
    await check('Scheduled room: Bob asks to be notified, Alice starts it, Bob is told and joins', async () => {
        schedUrl = await newRoom(A.page, `Scheduled chat ${run}`, { later: true, description: 'Questions about scheduling.' });
        await A.page.getByRole('button', { name: 'Start now' }).waitFor();
        await shot(A.page, 'alice-scheduled-room');
        await B.page.goto(WEB + '/rooms');
        const card = B.page.locator('[class*=UpcomingCard_card]', { hasText: `Scheduled chat ${run}` });
        await card.waitFor();
        await card.getByRole('button', { name: 'Notify me' }).click();
        await card.getByRole('button', { name: /notified/ }).waitFor();
        await shot(B.page, 'bob-upcoming');
        await A.page.getByRole('button', { name: 'Start now' }).click();
        await A.page.getByText('you are host').waitFor();
        const notice = B.page.locator('.Toastify__toast', { hasText: `Scheduled chat ${run}` });
        await notice.waitFor({ timeout: 10000 });
        await notice.click();
        await B.page.getByText('you are listener').waitFor();
        await B.page.getByText('Questions about scheduling.').waitFor();
    });
    await check('Co-host: Alice makes Bob co-host; he pins a link everyone sees', async () => {
        await A.page.getByRole('button', { name: 'Make co-host' }).click();
        await B.page.getByText('you are co-host').waitFor();
        await B.page.getByRole('button', { name: '+ Pin a link' }).click();
        await B.page.getByLabel('Link title').fill('Docs');
        await B.page.getByLabel('Link URL').fill('https://example.com/docs');
        await B.page.getByRole('button', { name: 'Pin', exact: true }).click();
        const link = A.page.getByRole('link', { name: 'Docs' });
        await link.waitFor();
        if ((await link.getAttribute('href')) !== 'https://example.com/docs') throw new Error('wrong href');
        await shot(A.page, 'alice-cohost-and-link');
        await A.page.getByRole('button', { name: 'Unpin Docs' }).click();
        await B.page.getByRole('link', { name: 'Docs' }).waitFor({ state: 'detached' });
    });
    await check('Co-host cannot pin a javascript: link', async () => {
        await B.page.getByRole('button', { name: '+ Pin a link' }).click();
        await B.page.getByLabel('Link title').fill('Bad');
        await B.page.getByLabel('Link URL').fill('javascript:alert(1)');
        await B.page.getByRole('button', { name: 'Pin', exact: true }).click();
        await B.page.getByText(/Enter a full link|Only http/).waitFor();
        await B.page.getByRole('button', { name: 'Cancel' }).click();
    });
    await check('Report: Alice reports Bob from the room', async () => {
        await A.page.getByRole('button', { name: 'Report' }).click();
        await A.page.getByLabel('Spam or scams').check();
        await A.page.getByRole('button', { name: 'Send report' }).click();
        await A.page.getByText('We received your report about Bob').waitFor();
    });
    await check('Block: once Alice blocks Bob he cannot see or join her rooms', async () => {
        A.page.once('dialog', (d) => d.accept());
        await A.page.getByRole('button', { name: 'End room' }).click();
        await A.page.waitForURL('**/rooms');
        await A.page.goto(`${WEB}/profile/${bobId}`);
        A.page.once('dialog', (d) => d.accept());
        await A.page.getByRole('button', { name: 'Block', exact: true }).click();
        await A.page.getByRole('button', { name: 'Unblock', exact: true }).waitFor();
        const url = await newRoom(A.page, `After block ${run}`);
        await B.page.goto(WEB + '/rooms');
        await B.page.waitForTimeout(1500);
        if (await B.page.getByText(`After block ${run}`).count()) throw new Error('blocked user sees the room');
        await B.page.goto(url);
        await B.page.getByText('You cannot join this room').waitFor();
        await shot(B.page, 'bob-blocked');
        // Unblock from Alice's own profile, under Blocked people.
        await A.page.goto(WEB + '/profile/me');
        await A.page.getByRole('button', { name: 'Unblock' }).click();
        await A.page.getByText('You haven’t blocked anyone.').waitFor();
    });
    await check('Log out returns to the welcome page', async () => {
        await B.page.goto(WEB + '/rooms');
        await B.page.getByRole('button', { name: /log ?out/i }).click();
        await B.page.getByRole('button', { name: "Let's Go" }).waitFor();
        await B.page.goto(WEB + '/rooms');
        await B.page.getByRole('button', { name: "Let's Go" }).waitFor();
    });

    await browser.close();
    const failed = results.filter((r) => r[0] === 'FAIL');
    console.log(`\nE2E RESULT: ${results.length - failed.length}/${results.length} passed`);
    process.exit(failed.length ? 1 : 0);
})().catch((e) => {
    console.log('CRASH', e);
    process.exit(2);
});
