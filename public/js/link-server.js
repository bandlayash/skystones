// Rooms kept by server.py, over a WebSocket, with automatic return to a seat.
import { emit, net, seat } from './net.js';
let ws, tries = 0, timer, wanted = false, queue = [];

export function connect() {
  wanted = true;
  if (ws && ws.readyState < 2) return;
  clearTimeout(timer);
  const me = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
  me.onopen = () => {
    net.up = true; tries = 0;
    const s = seat.get(); if (s) me.send(JSON.stringify({ t: 'resume', ...s }));
    emit({ t: 'up' });
    for (const m of queue.splice(0)) me.send(JSON.stringify(m));
  };
  me.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'hello') net.origins = m.origins;
    if (m.t === 'seat') seat.set({ code: m.code, token: m.token, ranked: !!m.ranked });
    if (m.t === 'closed' || m.t === 'replaced' || (m.t === 'refused' && m.to === 'resume')) seat.set(null);
    emit(m);
  };
  me.onclose = () => {
    if (ws !== me) return;
    net.up = false; emit({ t: 'down' });
    if (wanted) timer = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++));
  };
}
export function send(m) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
  else { if (m.t !== 'move' && m.t !== 'react') queue = [...queue.filter(q => q.t !== m.t), m]; connect(); }
}
export function disconnect() { wanted = false; clearTimeout(timer); queue = []; if (ws) ws.close(); }
export function nudge() { if (wanted && (!ws || ws.readyState > 1)) { tries = 0; connect(); } }
