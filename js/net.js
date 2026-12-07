// חיבור בין המסך הראשי לטלפונים.
// בברירת מחדל: PeerJS (WebRTC ישיר). עם ?local=1 בכתובת: BroadcastChannel – רק לבדיקות על מחשב אחד.
const LOCAL = new URLSearchParams(location.search).has('local');
const PREFIX = 'sevivon-bowling-';
const rid = () => Math.random().toString(36).slice(2, 10);

export function hostRoom(code, { onMessage, onStatus, onLeave }) {
  if (LOCAL) {
    const ch = new BroadcastChannel(PREFIX + code);
    ch.onmessage = (e) => {
      const m = e.data;
      if (m.to !== 'host') return;
      onMessage(m.data, (d) => ch.postMessage({ to: m.from, data: d }), m.from);
    };
    setTimeout(() => onStatus('open'), 0);
    return { broadcast: (d) => ch.postMessage({ to: '*', data: d }) };
  }

  const conns = new Set();
  let peer, dead = false;
  const start = () => {
    peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => onStatus('open'));
    peer.on('connection', (conn) => {
      conn.on('open', () => conns.add(conn));
      conn.on('data', (raw) => {
        let d; try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
        onMessage(d, (x) => conn.open && conn.send(JSON.stringify(x)), conn.peer);
      });
      const gone = () => { conns.delete(conn); onLeave && onLeave(conn.peer); };
      conn.on('close', gone);
      conn.on('error', gone);
    });
    peer.on('disconnected', () => { if (!dead) { onStatus('reconnecting'); setTimeout(() => peer.reconnect(), 1500); } });
    peer.on('error', (err) => {
      onStatus('reconnecting');
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        dead = true; peer.destroy();
        setTimeout(() => { dead = false; start(); }, 3000);
      }
    });
  };
  start();
  return {
    broadcast(d) {
      const s = JSON.stringify(d);
      for (const c of conns) if (c.open) c.send(s);
    },
  };
}

export function joinRoom(code, { onMessage, onStatus }) {
  if (LOCAL) {
    const me = rid();
    const ch = new BroadcastChannel(PREFIX + code);
    ch.onmessage = (e) => { if (e.data.to === me || e.data.to === '*') onMessage(e.data.data); };
    setTimeout(() => onStatus('open'), 0);
    return { send: (d) => { ch.postMessage({ to: 'host', from: me, data: d }); return true; } };
  }

  let peer = null, conn = null, timer = null, state = 'connecting', lastTry = 0;
  const set = (s) => { if (s !== state) { state = s; onStatus(s); } };
  const retry = (ms = 2000) => { clearTimeout(timer); timer = setTimeout(connect, ms); };

  function connect() {
    if (!peer || peer.destroyed) {
      peer = new Peer({ debug: 0 });
      peer.on('open', connect);
      peer.on('disconnected', () => { set('reconnecting'); setTimeout(() => !peer.destroyed && peer.reconnect(), 1000); });
      peer.on('error', (err) => {
        set('reconnecting');
        if (err.type !== 'peer-unavailable') { peer.destroy(); }
        retry(2500);
      });
      return;
    }
    if (!peer.open) return retry(1000);
    if (conn) { try { conn.close(); } catch {} }
    lastTry = Date.now();
    const c = (conn = peer.connect(PREFIX + code, { reliable: true }));
    c.on('open', () => c === conn && set('open'));
    c.on('data', (raw) => { if (c === conn) try { onMessage(typeof raw === 'string' ? JSON.parse(raw) : raw); } catch {} });
    const lost = () => { if (c === conn) { set('reconnecting'); retry(); } };
    c.on('close', lost);
    c.on('error', lost);
  }

  // טלפונים מנתקים חיבורים כשהמסך כבה – בודקים כשחוזרים ובכל כמה שניות
  const check = () => {
    if (conn && conn.open) return;
    if (Date.now() - lastTry < 8000 && peer && !peer.destroyed) return;
    set('reconnecting'); connect();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 5000);
  connect();

  return {
    send(d) {
      if (conn && conn.open) { conn.send(JSON.stringify(d)); return true; }
      check(); return false;
    },
  };
}
