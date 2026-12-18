import { getPushKey, pushSubscribe, pushUnsubscribe } from '../http';

// The VAPID public key arrives base64url-encoded; the Push API wants raw bytes.
function keyToBytes(base64url) {
    const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
    const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(base64);
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function pushSupported() {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration() {
    return navigator.serviceWorker.register('/sw.js');
}

// Is this browser currently subscribed?
export async function pushStatus() {
    if (!pushSupported()) return { supported: false, enabled: false, subscribed: false };
    const { data } = await getPushKey();
    if (!data.enabled) return { supported: true, enabled: false, subscribed: false };
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = reg && (await reg.pushManager.getSubscription());
    return { supported: true, enabled: true, subscribed: Boolean(sub), permission: Notification.permission };
}

export async function enablePush() {
    const { data } = await getPushKey();
    if (!data.enabled) throw new Error('Push notifications are not set up on this server');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Notifications are blocked in your browser settings');
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(data.publicKey) }));
    const json = sub.toJSON();
    await pushSubscribe({ endpoint: json.endpoint, keys: json.keys });
}

export async function disablePush() {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = reg && (await reg.pushManager.getSubscription());
    if (!sub) return;
    await pushUnsubscribe(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
}
