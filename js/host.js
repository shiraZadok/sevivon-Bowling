// המסך הראשי (טלוויזיה/מחשב) – מקור האמת של המשחק
import { PINS, standing, frameComplete, validFrame, turn, score, ranking, playerDone } from './scoring.js';
import { hostRoom } from './net.js';
import { AVATARS, COLORS, esc, $, pad, board, editorHTML, avatarPicker, rollWord } from './ui.js';
import { injectSprite, dreidel, rack, menorah, stars } from './art.js';

injectSprite();
stars($('#stars'));
const KEY = 'sevivon-bowling-host';
const rnd = (n, abc) => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
const newCode = () => rnd(4, 'ABCDEFGHJKLMNPQRSTUVWXYZ');

function fresh(keepPlayers = []) {
  return { code: newCode(), key: rnd(8, 'abcdefghijkmnpqrstuvwxyz23456789'), rounds: 3, phase: 'lobby',
    players: keepPlayers, hist: [], last: null, game: 1 };
}
let st;
try { st = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!st || !st.code) st = fresh();
st.players.forEach((p) => (p.online = false));

const online = new Map(); // peerId -> pid
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
const pub = () => { const { key, hist, ...rest } = st; return { ...rest, canUndo: hist.length > 0, lastBy: hist.length ? hist[hist.length - 1].id : null }; };

let net = null;
function connect() {
  net = hostRoom(st.code, {
    onStatus: (s) => { $('#net').textContent = s === 'open' ? '' : 'מתחבר לרשת…'; $('#net').hidden = s === 'open'; },
    onMessage: (m, reply, from) => {
      const r = handle(m, m.key === st.key, from);
      if (r && r.error) reply({ t: 'err', msg: r.error });
      if (r && r.ok) reply({ t: 'ok', what: m.t });
      reply({ t: 'state', s: pub(), you: m.pid, admin: m.key === st.key });
    },
    onLeave: (from) => {
      const pid = online.get(from); online.delete(from);
      const p = st.players.find((x) => x.id === pid);
      if (p && ![...online.values()].includes(pid)) { p.online = false; update(); }
    },
  });
}

// ---------- פעולות ----------
const find = (id) => st.players.find((p) => p.id === id);
const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16);

function handle(m, admin, from) {
  if (!m || typeof m !== 'object') return;
  const N = st.rounds;
  if (from && m.pid) {
    online.set(from, m.pid);
    const me = find(m.pid);
    if (me && !me.online) { me.online = true; update(); }
  }
  switch (m.t) {
    case 'hello': return;
    case 'join': {
      const name = cleanName(m.name);
      if (!name) return { error: 'צריך לכתוב שם' };
      if (!AVATARS.includes(m.avatar)) return { error: 'צריך לבחור דמות' };
      const me = find(m.pid);
      if (st.players.some((p) => p.avatar === m.avatar && p.id !== m.pid)) return { error: 'הדמות הזאת כבר נבחרה – בחרו אחרת' };
      if (me) { me.name = name; me.avatar = m.avatar; me.online = true; }
      else {
        if (st.players.length >= 12) return { error: 'המשחק מלא (12 שחקנים)' };
        addPlayer(m.pid, name, m.avatar, true);
      }
      update(); return { ok: 1 };
    }
    case 'leave': {
      const me = find(m.pid);
      if (me && st.phase === 'lobby') { st.players = st.players.filter((p) => p !== me); update(); }
      return;
    }
    case 'roll': {
      const t = turn(st.players, N);
      if (st.phase !== 'play' || !t) return { error: 'עכשיו לא זמן לזרוק' };
      const p = st.players[t.pi];
      if (!admin && p.id !== m.pid) return { error: 'זה לא התור שלך' };
      const v = Number(m.pins);
      if (!Number.isInteger(v) || v < 0 || v > t.up) return { error: 'מספר לא חוקי' };
      if (m.at && (m.at.id !== p.id || m.at.f !== t.f || m.at.roll !== t.roll)) return { error: 'הניקוד כבר עודכן ממקום אחר' };
      roll(p, t, v); return { ok: 1 };
    }
    case 'undo': {
      const h = st.hist[st.hist.length - 1];
      if (!h || st.phase === 'lobby') return { error: 'אין מה לבטל' };
      if (!admin && h.id !== m.pid) return { error: 'רק המנהל יכול לבטל זריקה של מישהו אחר' };
      undo(); return { ok: 1 };
    }
  }
  if (!admin) return { error: 'פעולה של מנהל בלבד' };
  return adminAct(m);
}

function adminAct(m) {
  const N = st.rounds;
  switch (m.t) {
    case 'addPlayer': {
      const name = cleanName(m.name);
      if (!name) return { error: 'צריך לכתוב שם' };
      const av = AVATARS.includes(m.avatar) && !st.players.some((p) => p.avatar === m.avatar) ? m.avatar : AVATARS.find((a) => !st.players.some((p) => p.avatar === a));
      if (st.players.length >= 12) return { error: 'המשחק מלא (12 שחקנים)' };
      addPlayer('m' + rnd(7, 'abcdefghijklmnopqrstuvwxyz0123456789'), name, av, false); break;
    }
    case 'removePlayer': st.players = st.players.filter((p) => p.id !== m.id); st.hist = st.hist.filter((h) => h.id !== m.id); break;
    case 'move': {
      const i = st.players.findIndex((p) => p.id === m.id), j = i + (m.dir > 0 ? 1 : -1);
      if (i < 0 || j < 0 || j >= st.players.length) return;
      [st.players[i], st.players[j]] = [st.players[j], st.players[i]]; break;
    }
    case 'setRounds': {
      const n = Math.round(Number(m.n));
      if (st.phase !== 'lobby' || !(n >= 1 && n <= 10)) return { error: 'אפשר לשנות סיבובים רק לפני המשחק' };
      st.rounds = n; break;
    }
    case 'start':
      if (!st.players.length) return { error: 'צריך לפחות שחקן אחד' };
      st.players.forEach((p) => (p.frames = [])); st.hist = []; st.last = null; st.phase = 'play'; break;
    case 'editFrame': {
      const p = find(m.id), f = Number(m.f);
      if (!p || !(f >= 0 && f < N) || !validFrame(m.rolls, f === N - 1)) return { error: 'הסיבוב לא חוקי' };
      p.frames[f] = m.rolls.map(Number);
      st.hist = st.hist.filter((h) => !(h.id === p.id && h.f === f));
      checkEnd(); break;
    }
    case 'end': st.phase = 'end'; break;
    case 'rematch': st.players.forEach((p) => (p.frames = [])); st.hist = []; st.last = null; st.phase = 'play'; st.game++; break;
    case 'lobby': st.players.forEach((p) => (p.frames = [])); st.hist = []; st.last = null; st.phase = 'lobby'; break;
    default: return;
  }
  update(); return { ok: 1 };
}

function addPlayer(id, name, avatar, phone) {
  const used = st.players.map((p) => p.color);
  const color = COLORS.find((c) => !used.includes(c)) || COLORS[st.players.length % COLORS.length];
  st.players.push({ id, name, avatar, color, phone, online: phone, frames: [] });
  st.lastJoin = id;
  setTimeout(() => { if (st.lastJoin === id) st.lastJoin = null; }, 1500);
}

function roll(p, t, v) {
  const fr = (p.frames[t.f] = [...(p.frames[t.f] || []), v]);
  st.hist.push({ id: p.id, f: t.f });
  const last = t.f === st.rounds - 1;
  const kind = t.up === PINS && v === PINS ? 'strike' : v === t.up && v > 0 ? 'spare' : v === 0 ? 'zero' : 'roll';
  st.last = { id: p.id, pins: v, up: t.up, kind, n: (st.last?.n || 0) + 1, frameDone: frameComplete(fr, last) };
  checkEnd(); update();
  celebrate(p, st.last);
}

function undo() {
  const h = st.hist.pop(); const p = find(h.id);
  if (p && p.frames[h.f] && p.frames[h.f].length) p.frames[h.f] = p.frames[h.f].slice(0, -1);
  st.last = null;
  if (st.phase === 'end') st.phase = 'play';
  update();
}

function checkEnd() {
  if (st.phase === 'play' && st.players.length && st.players.every((p) => playerDone(p.frames, st.rounds))) {
    st.phase = 'end'; setTimeout(fanfare, 400);
  }
}

// ---------- תצוגה ----------
function update() {
  save();
  if (net) net.broadcast({ t: 'state', s: pub() });
  render();
}

function joinURL(admin) {
  const u = new URL('remote.html', location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set('room', st.code);
  if (admin) u.searchParams.set('key', st.key);
  if (new URLSearchParams(location.search).has('local')) u.searchParams.set('local', '1');
  return u.toString();
}

function qr(text, cls = '') {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg class="qr ${cls}" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff" rx="2"/><path d="${d}" fill="#0d1b4c"/></svg>`;
}

function progress() {
  const N = st.rounds, P = st.players.length;
  if (!P || st.phase === 'lobby') return 0;
  if (st.phase === 'end') return 8;
  let done = 0;
  st.players.forEach((p) => { for (let f = 0; f < N; f++) if (frameComplete(p.frames[f] || [], f === N - 1)) done++; });
  return Math.round((done / (N * P)) * 8);
}

function render() {
  const N = st.rounds, t = turn(st.players, N);
  $('#menorah').innerHTML = menorah(progress());
  $('#round').textContent = st.phase === 'play' && t ? `סיבוב ${t.f + 1} מתוך ${N}` : st.phase === 'end' ? 'המשחק נגמר!' : `${N} סיבובים`;
  document.body.dataset.phase = st.phase;
  const v = $('#view');
  if (st.phase === 'lobby') v.innerHTML = lobbyView();
  else if (st.phase === 'play') v.innerHTML = playView(t);
  else v.innerHTML = endView();
}

function lobbyView() {
  const ps = st.players;
  return `<section class="lobby">
    <div class="joincard">
      <h2>סורקים ומצטרפים!</h2>
      ${qr(joinURL(false), 'big')}
      <p class="code">קוד המשחק: <b>${esc(st.code)}</b></p>
      <button class="btn ghost small" data-act="adminqr">ברקוד מנהל</button>
    </div>
    <div class="side">
      <div class="settings">
        <h3>כמה סיבובים?</h3>
        <div class="rounds">${Array.from({ length: 10 }, (_, i) => `<button class="rnd${st.rounds === i + 1 ? ' sel' : ''}" data-rounds="${i + 1}">${i + 1}</button>`).join('')}</div>
      </div>
      <h3>השחקנים (${ps.length})</h3>
      <ul class="players">${ps.map((p, i) => `<li class="pl${p.id === st.lastJoin ? ' pop' : ''}" style="--c:${esc(p.color)}">
          <span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span>
          ${p.phone ? (p.online ? '<i class="dot on"></i>' : '<i class="dot"></i>') : '<small>בלי טלפון</small>'}
          <span class="tools"><button data-move="${esc(p.id)}" data-dir="-1" aria-label="למעלה" ${i === 0 ? 'disabled' : ''}>▲</button><button data-move="${esc(p.id)}" data-dir="1" aria-label="למטה" ${i === ps.length - 1 ? 'disabled' : ''}>▼</button><button data-remove="${esc(p.id)}" aria-label="הסרה">✕</button></span>
        </li>`).join('') || '<li class="empty">מחכים לשחקנים… סרקו את הברקוד</li>'}</ul>
      <div class="row">
        <button class="btn ghost" data-act="add">+ הוספת שחקן בלי טלפון</button>
        <button class="btn go" data-act="start" ${ps.length ? '' : 'disabled'}>יאללה, מתחילים!</button>
      </div>
      <button class="link" data-act="howtv">איך מקרינים לטלוויזיה בלי כבל?</button>
      <div class="rules">
        <div class="alley">${rack(0)}${dreidel('ג', 'logo spin')}</div>
        <div><h3>איך משחקים</h3><ul>
          <li>מסובבים את הסביבון המתהפך ומנסים להפיל כמה שיותר מ־15 הפינים.</li>
          <li>לכל אחד 2 זריקות בכל סיבוב, ואחרי כל זריקה מזינים בטלפון כמה נפלו.</li>
          <li><b>סטרייק</b> – כל ה־15 בזריקה הראשונה: 15 + שתי הזריקות הבאות.</li>
          <li><b>ספייר</b> – כל ה־15 בשתי זריקות: 15 + הזריקה הבאה.</li>
          <li>בסיבוב האחרון סטרייק או ספייר נותנים זריקות בונוס.</li>
        </ul></div>
      </div>
    </div></section>`;
}

function playView(t) {
  const p = t ? st.players[t.pi] : null;
  const L = st.last, lp = L && find(L.id);
  return `<section class="play">
    ${board(st, { editable: true })}
    <aside class="lane">
      ${p ? `<div class="up" style="--c:${esc(p.color)}">
        <div class="label">עכשיו בתור</div>
        <div class="who"><span class="av">${esc(p.avatar)}</span>${esc(p.name)}</div>
        <div class="rollw">${rollWord(t.roll)} · ${t.up} פינים עומדים</div></div>` : ''}
      <div class="alley">
        ${rack(t ? PINS - t.up : 0, (L?.n || 0) + 7)}
        ${dreidel(['נ', 'ג', 'ה', 'ש'][(L?.n || 0) % 4], L ? 'spin' : '')}
      </div>
      ${L && lp ? `<p class="lastroll">${esc(lp.avatar)} ${esc(lp.name)} הפיל/ה <b>${L.pins}</b></p>` : '<p class="lastroll">סובבו את הסביבון!</p>'}
      <div class="row hostctl">
        <button class="btn ghost small" data-act="score">הזנת ניקוד מכאן</button>
        <button class="btn ghost small" data-act="undo" ${st.hist.length ? '' : 'disabled'}>ביטול זריקה</button>
        <button class="btn ghost small" data-act="menu">עוד…</button>
      </div>
    </aside></section>`;
}

function endView() {
  const r = ranking(st.players, st.rounds);
  const pod = [r[1], r[0], r[2]].map((x, i) => x ? `<div class="pod p${x.place}" style="--c:${esc(x.p.color)}">
      <span class="av">${esc(x.p.avatar)}</span><b>${esc(x.p.name)}</b><span class="pts">${x.total}</span>
      <div class="step">${x.place}</div></div>` : '<div class="pod empty"></div>').join('');
  return `<section class="end">
    <h2 class="winner">${r[0] ? `${esc(r[0].p.name)} ${r.filter((x) => x.place === 1).length > 1 ? 'ושותפים ' : ''}ניצח/ה!` : ''}</h2>
    <div class="podium">${pod}</div>
    ${board(st, { editable: true })}
    <div class="row center">
      <button class="btn go" data-act="rematch">משחק חוזר</button>
      <button class="btn ghost" data-act="lobby">חזרה ללובי</button>
      <button class="btn ghost" data-act="newgame">משחק חדש לגמרי</button>
    </div></section>`;
}

// ---------- חלונות ----------
const modal = $('#modal');
function open(html, cls = '') { modal.innerHTML = `<div class="sheet ${cls}">${html}</div>`; modal.hidden = false; }
function close() { modal.hidden = true; modal.innerHTML = ''; editing = null; scoring = false; }
modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

let editing = null, scoring = false, addAv = null;
function showEditor() { const p = find(editing.id); if (!p) return close(); open(editorHTML(p, editing.f, st.rounds, editing.rolls)); }
function showScore() {
  const t = turn(st.players, st.rounds);
  if (!t || st.phase !== 'play') return close();
  const p = st.players[t.pi];
  open(`<h3><span class="av">${esc(p.avatar)}</span> ${esc(p.name)} – ${rollWord(t.roll)}</h3><p class="hint">כמה פינים נפלו?</p>${pad(t.up)}
    <div class="row"><button class="btn ghost" data-act="close">סגירה</button></div>`);
}
function showAdd() {
  open(`<h3>הוספת שחקן</h3>
    <label class="fld">שם<input id="addName" maxlength="16" autocomplete="off" placeholder="למשל: סבתא רותי"></label>
    <p class="hint">בחירת דמות</p>${avatarPicker(st.players.map((p) => p.avatar), addAv)}
    <div class="row"><button class="btn" data-act="addsave">הוספה</button><button class="btn ghost" data-act="close">ביטול</button></div>`);
  setTimeout(() => $('#addName')?.focus(), 50);
}

const HOWTV = `<h3>איך מקרינים לטלוויזיה בלי כבל</h3>
  <ol class="how">
   <li><b>דפדפן בטלוויזיה</b> (סמסונג, LG, אנדרואיד TV): פותחים את הדפדפן בטלוויזיה ומקלידים את כתובת האתר. הטלוויזיה הופכת למסך הראשי. הכי פשוט.</li>
   <li><b>Chromecast / Google TV</b>: במחשב, ב‑Chrome: תפריט ⋮ ← ״העברה…״ (Cast) ← בוחרים את הטלוויזיה.</li>
   <li><b>טלפון אנדרואיד</b>: ״Smart View״ או ״שיקוף מסך״ בתפריט המהיר, ובוחרים את הטלוויזיה.</li>
   <li><b>אייפון / מק</b>: ״שיקוף מסך״ (AirPlay) ל‑Apple TV או לטלוויזיה שתומכת ב‑AirPlay.</li>
   <li><b>מחשב Windows</b>: Win + K ובוחרים את הטלוויזיה (Miracast).</li>
  </ol>
  <p class="hint">כל המכשירים צריכים להיות מחוברים לאינטרנט. הכי טוב: כולם על אותה רשת WiFi.</p>
  <div class="row"><button class="btn" data-act="close">הבנתי</button></div>`;

function menu() {
  open(`<h3>ניהול המשחק</h3>
    <div class="col">
      <button class="btn ghost" data-act="add">+ הוספת שחקן</button>
      <button class="btn ghost" data-act="adminqr">ברקוד מנהל לטלפון</button>
      <button class="btn ghost" data-act="joinqr">ברקוד הצטרפות</button>
      <button class="btn ghost" data-act="end">לסיים את המשחק עכשיו</button>
      <button class="btn ghost" data-act="lobby">חזרה ללובי</button>
      <button class="btn ghost" data-act="howtv">איך מקרינים לטלוויזיה</button>
    </div>
    <p class="hint">טיפ: לוחצים על סיבוב בטבלה כדי לתקן אותו.</p>
    <div class="row"><button class="btn" data-act="close">סגירה</button></div>`);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, td[data-edit]');
  if (!b) return;
  const a = b.dataset.act;
  if (b.dataset.rounds) return adminAct({ t: 'setRounds', n: b.dataset.rounds });
  if (b.dataset.move) return adminAct({ t: 'move', id: b.dataset.move, dir: Number(b.dataset.dir) });
  if (b.dataset.remove) return adminAct({ t: 'removePlayer', id: b.dataset.remove });
  if (b.dataset.edit) { editing = { id: b.dataset.edit, f: Number(b.dataset.f), rolls: [] }; return showEditor(); }
  if (b.dataset.a) {
    addAv = b.dataset.a;
    modal.querySelectorAll('.ava').forEach((x) => x.classList.toggle('sel', x === b)); return;
  }
  if (b.dataset.n !== undefined) {
    const n = Number(b.dataset.n);
    if (editing) { editing.rolls.push(n); return showEditor(); }
    if (scoring) { handle({ t: 'roll', pins: n }, true); return showScore(); }
  }
  switch (a) {
    case 'close': return close();
    case 'start': return adminAct({ t: 'start' });
    case 'rematch': return adminAct({ t: 'rematch' });
    case 'lobby': close(); return adminAct({ t: 'lobby' });
    case 'end': close(); return adminAct({ t: 'end' });
    case 'undo': return handle({ t: 'undo' }, true);
    case 'newgame':
      open(`<h3>משחק חדש לגמרי?</h3><p class="hint">כל השחקנים יימחקו ויהיה ברקוד חדש.</p>
        <div class="row"><button class="btn" data-act="newgame2">כן, משחק חדש</button><button class="btn ghost" data-act="close">ביטול</button></div>`); return;
    case 'newgame2': localStorage.removeItem(KEY); location.reload(); return;
    case 'score': scoring = true; return showScore();
    case 'menu': return menu();
    case 'howtv': return open(HOWTV);
    case 'add': addAv = null; return showAdd();
    case 'addsave': {
      const r = adminAct({ t: 'addPlayer', name: $('#addName').value, avatar: addAv });
      if (r && r.error) { $('#addName').placeholder = r.error; $('#addName').focus(); return; }
      return close();
    }
    case 'adminqr':
      return open(`<h3>ברקוד מנהל</h3><p class="hint">מי שסורק את זה יכול להוסיף שחקנים, להזין ניקוד לכולם ולתקן טעויות.</p>${qr(joinURL(true), 'mid')}
        <div class="row"><button class="btn" data-act="close">סגירה</button></div>`);
    case 'joinqr':
      return open(`<h3>הצטרפות למשחק</h3>${qr(joinURL(false), 'mid')}<p class="code">קוד: <b>${esc(st.code)}</b></p><div class="row"><button class="btn" data-act="close">סגירה</button></div>`);
    case 'save':
      if (editing) { adminAct({ t: 'editFrame', id: editing.id, f: editing.f, rolls: editing.rolls }); } return close();
    case 'clear': if (editing) { editing.rolls = []; showEditor(); } return;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) close();
  if (e.key === 'Enter' && $('#addName') && document.activeElement === $('#addName')) $('[data-act=addsave]').click();
});

// ---------- חגיגות ----------
let actx = null;
function beep(freqs, dur = .12, type = 'triangle', gap = .09) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    freqs.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * gap;
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t0);
      g.gain.exponentialRampToValueAtTime(.18, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + dur + .02);
    });
  } catch {}
}
document.addEventListener('pointerdown', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {} }, { once: true });

function burst(n = 40) {
  const box = $('#confetti'); let h = '';
  const cols = ['#ffc83d', '#4cc9f0', '#ff5d8f', '#5fd38d', '#fff', '#ff8c42'];
  for (let i = 0; i < n; i++) {
    const star = i % 3 === 0;
    h += `<i class="${star ? 'st' : ''}" style="left:${Math.random() * 100}%;--d:${(Math.random() * 1.2 + 1.6).toFixed(2)}s;--x:${(Math.random() * 200 - 100).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;background:${star ? 'none' : cols[i % cols.length]};color:${cols[i % cols.length]};animation-delay:${(Math.random() * .4).toFixed(2)}s">${star ? '★' : ''}</i>`;
  }
  box.innerHTML = h;
  clearTimeout(burst.t); burst.t = setTimeout(() => (box.innerHTML = ''), 3600);
}

function banner(text, cls) {
  const b = $('#banner');
  b.className = ''; void b.offsetWidth;
  b.innerHTML = `<span>${esc(text)}</span>`; b.className = 'show ' + cls;
  clearTimeout(banner.t); banner.t = setTimeout(() => (b.className = ''), 2200);
}

function celebrate(p, L) {
  if (L.kind === 'strike') { banner('סטרייק!', 'strike'); burst(60); beep([523, 659, 784, 1047], .22); }
  else if (L.kind === 'spare') { banner('ספייר!', 'spare'); burst(30); beep([523, 784, 1047], .18); }
  else if (L.kind === 'zero') { banner('אופס… פספוס', 'miss'); beep([300, 220], .2, 'sine', .15); }
  else { banner(`${L.pins}!`, 'roll'); beep([440 + L.pins * 20], .12); }
}
function fanfare() { banner('המשחק נגמר!', 'strike'); burst(90); beep([523, 659, 784, 1047, 784, 1047], .25, 'triangle', .14); }

$('#logo').innerHTML = dreidel('נ', 'logo');
save();
render();
connect();
