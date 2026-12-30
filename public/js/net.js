// Multiplayer front door. On its own Python server the game uses that server's rooms; on static hosting
// such as GitHub Pages there is no server, so browsers connect to each other directly.
const listeners = new Set();
export const net = { up: false, origins: [], direct: false };
const KEY = 'skystones.seat';
export const store = (key, value) => {
  try {
    if (value === undefined) return JSON.parse(sessionStorage.getItem(key));
    if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* private mode */ }
  return null;
};
export const seat = { get: () => store(KEY), set: v => { store(KEY, v || null); } };
export const listen = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = m => { for (const fn of [...listeners]) fn(m); };

let link, choosing, timer, wanted = false, early = [];
async function choose() {
  const r = await fetch('healthz', { cache: 'no-store' }); // a network failure throws, and we ask again later
  net.direct = !(r.ok && (await r.text()).trim() === 'ok');
  link = await import(net.direct ? './link-peer.js' : './link-server.js');
}
export function connect() {
  wanted = true; clearTimeout(timer);
  if (link) return link.connect();
  choosing ??= choose().then(() => {
    if (wanted) { link.connect(); for (const m of early.splice(0)) link.send(m); }
  }, () => { emit({ t: 'down' }); if (wanted) timer = setTimeout(connect, 2500); }).finally(() => { choosing = null; });
}
export function send(m) {
  if (link) return link.send(m);
  early = [...early.filter(q => q.t !== m.t), m]; connect();
}
export function disconnect() { wanted = false; clearTimeout(timer); early = []; link?.disconnect(); }

// Phones suspend connections in the background: check as soon as the page is looked at again.
const nudge = () => { if (wanted && !document.hidden) (link ? link.nudge() : connect()); };
document.addEventListener('visibilitychange', nudge);
addEventListener('online', nudge);
