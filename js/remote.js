// השלט בטלפון – שחקן או מנהל
import { PINS, turn, score, ranking, standing, frameComplete } from './scoring.js';
import { joinRoom } from './net.js';
import { AVATARS, esc, $, pad, board, editorHTML, avatarPicker, rollWord, vibrate } from './ui.js';
import { injectSprite, dreidel, stars } from './art.js';

injectSprite();
stars($('#stars'), 40);
const qs = new URLSearchParams(location.search);
const room = (qs.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
// במצב בדיקה (?local=1) כל לשונית היא "טלפון" נפרד
const store = () => (qs.has('local') ? sessionStorage : localStorage);
const ls = { get: (k) => { try { return store().getItem(k); } catch { return null; } }, set: (k, v) => { try { store().setItem(k, v); } catch {} } };

let pid = ls.get('sevivon-pid');
if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); ls.set('sevivon-pid', pid); }
const key = qs.get('key') || ls.get('sevivon-key-' + room) || '';
if (qs.get('key')) ls.set('sevivon-key-' + room, qs.get('key'));

let s = null, admin = false, status = 'connecting', net = null;
let sel = null, sending = false, tab = 'score', draft = { name: ls.get('sevivon-name') || '', avatar: ls.get('sevivon-avatar') || null };
let adminOnly = ls.get('sevivon-adminonly-' + room) === '1';
let editing = null, addAv = null, joining = false;

const app = $('#app');
const me = () => s && s.players.find((p) => p.id === pid);
const send = (m) => net && net.send({ ...m, pid, key: key || undefined });

function toast(msg, bad = true) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), 2600);
}

// ---------- בלי קוד חדר ----------
if (!room) {
  app.innerHTML = `<section class="card center">
    ${dreidel('נ', 'logo big')}<h1>באולינג סביבונים</h1>
    <p>סרקו את הברקוד שעל המסך הגדול, או הקלידו את קוד המשחק:</p>
    <form id="codeForm" class="codeform"><input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" aria-label="קוד המשחק" dir="ltr">
    <button class="btn">כניסה</button></form></section>`;
  $('#codeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const c = $('#code').value.toUpperCase().replace(/[^A-Z]/g, '');
    if (c.length === 4) { qs.set('room', c); location.search = qs.toString(); }
  });
} else {
  net = joinRoom(room, {
    onStatus: (st) => { status = st; if (st === 'open') send({ t: 'hello' }); renderStatus(); },
    onMessage: (m) => {
      if (m.t === 'state') {
        const prevTurn = s && turnId();
        s = m.s;
        if (m.admin !== undefined && m.you === pid) admin = m.admin;
        if (s && turnId() !== prevTurn) { sel = null; if (isMyTurn()) vibrate([60, 60, 60]); }
        sending = false; render();
      } else if (m.t === 'err') { sending = false; joining = false; toast(m.msg); render(); }
    },
  });
  renderStatus();
}

function turnId() { const t = s && s.phase === 'play' && turn(s.players, s.rounds); return t ? `${t.pi}-${t.f}-${t.roll}-${s.players[t.pi].id}` : ''; }
function isMyTurn() { const t = s && s.phase === 'play' && turn(s.players, s.rounds); return !!(t && s.players[t.pi].id === pid); }

function renderStatus() {
  const b = $('#status');
  b.textContent = status === 'open' ? 'מחובר' : status === 'connecting' ? 'מתחבר…' : 'מתחבר מחדש…';
  b.className = 'status ' + (status === 'open' ? 'ok' : 'wait');
  if (!s && room) app.innerHTML = `<section class="card center">${dreidel('נ', 'logo big spin')}<h2>מתחברים למשחק ${esc(room)}…</h2><p class="hint">צריך שהמסך הראשי יהיה פתוח.</p></section>`;
}

// ---------- תצוגה ----------
// שומרים טקסט שהוקלד ופוקוס כשהמסך מתרענן מעדכון של מישהו אחר
function render() {
  const keep = {};
  app.querySelectorAll('input[id]').forEach((i) => (keep[i.id] = i.value));
  const focus = document.activeElement && document.activeElement.id;
  draw();
  for (const [id, v] of Object.entries(keep)) { const i = document.getElementById(id); if (i) i.value = v; }
  if (focus) { const f = document.getElementById(focus); if (f && f.tagName === 'INPUT') f.focus(); }
}

function draw() {
  if (!s) return renderStatus();
  document.body.classList.toggle('isadmin', admin);
  const m = me();
  if (!m && !(admin && adminOnly)) return joinView();
  if (admin) return adminView(m);
  playerView(m);
}

function joinView() {
  const taken = s.players.map((p) => p.avatar);
  if (taken.includes(draft.avatar)) draft.avatar = null;
  app.innerHTML = `<section class="card">
    <div class="hello">${dreidel('ש', 'logo')}<h1>${admin ? 'שלט מנהל' : 'הצטרפות למשחק'}</h1></div>
    <label class="fld">איך קוראים לך?<input id="name" maxlength="16" autocomplete="off" enterkeyhint="done" value="${esc(draft.name)}" placeholder="השם שלך"></label>
    <p class="lbl">בחרו דמות</p>
    ${avatarPicker(taken, draft.avatar)}
    <button class="btn go wide" data-act="join" ${joining ? 'disabled' : ''}>${joining ? 'מצטרפים…' : 'אני בפנים!'}</button>
    ${admin ? '<button class="btn ghost wide" data-act="adminonly">אני רק מנהל/ת, לא משחק/ת</button>' : ''}
  </section>`;
  $('#name').addEventListener('input', (e) => (draft.name = e.target.value));
}

function header(m) {
  return m ? `<div class="mebar" style="--c:${esc(m.color)}"><span class="av">${esc(m.avatar)}</span><b>${esc(m.name)}</b>
    <span class="pts">${score(m.frames, s.rounds).total} נק׳</span></div>` : '';
}

function rollCard(p, t, forAdmin) {
  return `<section class="turncard${forAdmin && p.id !== pid ? '' : ' mine'}" style="--c:${esc(p.color)}">
    <div class="big">${forAdmin && p.id !== pid ? `<span class="av">${esc(p.avatar)}</span> ${esc(p.name)}` : 'תורך!'}</div>
    <div class="sub">סיבוב ${t.f + 1} מתוך ${s.rounds} · ${rollWord(t.roll)} · ${t.up} פינים עומדים</div>
    <p class="hint">כמה פינים נפלו?</p>
    ${pad(t.up, sel)}
    <button class="btn go wide" data-act="send" ${sel === null || sending ? 'disabled' : ''}>${sending ? 'שולח…' : sel === null ? 'בחרו מספר' : `שליחה: ${sel}`}</button>
  </section>`;
}

function undoBtn(m) {
  const can = s.canUndo && (admin || (m && s.lastBy === m.id));
  return can ? '<button class="btn ghost wide" data-act="undo">ביטול הזריקה האחרונה</button>' : '';
}

function playerView(m) {
  const t = s.phase === 'play' ? turn(s.players, s.rounds) : null;
  let body = '';
  if (s.phase === 'lobby') {
    body = `<section class="card center">${dreidel('ה', 'logo big spin')}<h2>את/ה בפנים!</h2>
      <p>מחכים שהמנהל יתחיל את המשחק (${s.rounds} סיבובים).</p>
      <ul class="chips">${s.players.map((p) => `<li style="--c:${esc(p.color)}">${esc(p.avatar)} ${esc(p.name)}</li>`).join('')}</ul>
      <button class="btn ghost" data-act="rename">שינוי שם / דמות</button></section>`;
  } else if (s.phase === 'play' && t) {
    const p = s.players[t.pi];
    body = p.id === pid ? rollCard(p, t, false)
      : `<section class="card center waiting" style="--c:${esc(p.color)}"><p class="lbl">עכשיו בתור</p><div class="bigav">${esc(p.avatar)}</div><h2>${esc(p.name)}</h2>
        <p class="hint">${rollWord(t.roll)} · סיבוב ${t.f + 1} מתוך ${s.rounds}</p>${nextUp(t)}</section>`;
    body += undoBtn(m) + board(s, { compact: true });
  } else {
    body = endBlock(m);
  }
  app.innerHTML = header(m) + body;
}

function nextUp(t) {
  const order = s.players.map((p, i) => i);
  const i = order.findIndex((x) => x === t.pi);
  const pos = [...order.slice(i + 1), ...order.slice(0, i)].findIndex((x) => s.players[x].id === pid);
  if (pos < 0) return '';
  return pos === 0 ? '<p class="soon">את/ה הבא/ה בתור – תתכוננו!</p>' : `<p class="hint">עוד ${pos + 1} תורות עד שתורך</p>`;
}

function endBlock(m) {
  const r = ranking(s.players, s.rounds);
  const mine = m && r.find((x) => x.p.id === m.id);
  return `<section class="card center">
    ${mine ? `<div class="place">${mine.place === 1 ? 'ניצחת! 🏆' : `מקום ${mine.place}`}</div><p>${mine.total} נקודות</p>` : '<h2>המשחק נגמר</h2>'}
    <ol class="results">${r.map((x) => `<li style="--c:${esc(x.p.color)}"><span class="plc">${x.place}</span>${esc(x.p.avatar)} ${esc(x.p.name)}<b>${x.total}</b></li>`).join('')}</ol>
    ${admin ? '<div class="row"><button class="btn go" data-act="g:rematch">משחק חוזר</button><button class="btn ghost" data-act="g:lobby">ללובי</button></div>' : ''}
  </section>${board(s, { compact: true, editable: admin })}`;
}

function adminView(m) {
  const tabs = [['score', 'ניקוד'], ['players', `שחקנים (${s.players.length})`], ['game', 'משחק']];
  let body = '';
  if (tab === 'score') {
    const t = s.phase === 'play' ? turn(s.players, s.rounds) : null;
    if (s.phase === 'lobby') body = `<section class="card center"><h2>המשחק עוד לא התחיל</h2><p>${s.players.length} שחקנים · ${s.rounds} סיבובים</p>
      <button class="btn go wide" data-act="g:start" ${s.players.length ? '' : 'disabled'}>יאללה, מתחילים!</button>
      <button class="btn ghost wide" data-tab="players">+ הוספת שחקנים</button></section>`;
    else if (t) body = rollCard(s.players[t.pi], t, true) + undoBtn(m) + board(s, { compact: true, editable: true }) + '<p class="hint center">לחיצה על סיבוב בטבלה פותחת תיקון</p>';
    else body = endBlock(m);
  } else if (tab === 'players') {
    body = `<section class="card"><h2>שחקנים</h2>
      <ul class="plist">${s.players.map((p, i) => `<li style="--c:${esc(p.color)}"><span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}${p.id === pid ? ' (אני)' : ''}</span>
        <span class="tools"><button data-move="${esc(p.id)}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="למעלה">▲</button><button data-move="${esc(p.id)}" data-dir="1" ${i === s.players.length - 1 ? 'disabled' : ''} aria-label="למטה">▼</button><button data-remove="${esc(p.id)}" aria-label="הסרה">✕</button></span></li>`).join('') || '<li class="empty">אין עדיין שחקנים</li>'}</ul></section>
      <section class="card"><h3>הוספת שחקן בלי טלפון</h3>
      <label class="fld">שם<input id="addName" maxlength="16" autocomplete="off" placeholder="למשל: סבא משה"></label>
      ${avatarPicker(s.players.map((p) => p.avatar), addAv)}
      <button class="btn go wide" data-act="add">הוספה</button>
      ${!m ? '<button class="btn ghost wide" data-act="metoo">גם אני משחק/ת מהטלפון הזה</button>' : ''}</section>`;
  } else {
    body = `<section class="card"><h2>הגדרות משחק</h2>
      <p class="lbl">כמה סיבובים? ${s.phase !== 'lobby' ? '(אפשר לשנות רק בלובי)' : ''}</p>
      <div class="rounds">${Array.from({ length: 10 }, (_, i) => `<button class="rnd${s.rounds === i + 1 ? ' sel' : ''}" data-rounds="${i + 1}" ${s.phase !== 'lobby' ? 'disabled' : ''}>${i + 1}</button>`).join('')}</div>
      <div class="col">
        ${s.phase === 'lobby' ? `<button class="btn go" data-act="g:start" ${s.players.length ? '' : 'disabled'}>התחלת המשחק</button>` : ''}
        ${s.phase === 'play' ? '<button class="btn ghost" data-act="g:end">לסיים את המשחק עכשיו</button>' : ''}
        ${s.phase !== 'lobby' ? '<button class="btn ghost" data-act="g:rematch">משחק חוזר (אותם שחקנים)</button><button class="btn ghost" data-act="g:lobby">חזרה ללובי</button>' : ''}
      </div></section>`;
  }
  app.innerHTML = header(m) + `<nav class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'sel' : ''}">${l}</button>`).join('')}</nav>` + body;
}

// ---------- חלון תיקון ----------
const modal = $('#modal');
function showEditor() {
  const p = s.players.find((x) => x.id === editing.id);
  if (!p) return closeModal();
  modal.innerHTML = `<div class="sheet">${editorHTML(p, editing.f, s.rounds, editing.rolls)}</div>`; modal.hidden = false;
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; editing = null; }
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

// ---------- אירועים ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, td[data-edit]');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; return render(); }
  if (d.edit) { editing = { id: d.edit, f: Number(d.f), rolls: [] }; return showEditor(); }
  if (d.rounds) return send({ t: 'setRounds', n: Number(d.rounds) });
  if (d.move) return send({ t: 'move', id: d.move, dir: Number(d.dir) });
  if (d.remove) {
    const p = s.players.find((x) => x.id === d.remove);
    if (b.classList.contains('sure')) return send({ t: 'removePlayer', id: d.remove });
    b.classList.add('sure'); b.textContent = 'בטוח?'; setTimeout(() => render(), 2500); return;
  }
  if (d.a) {
    if (b.closest('#modal')) return;
    if ($('#addName')) addAv = d.a; else draft.avatar = d.a;
    b.parentElement.querySelectorAll('.ava').forEach((x) => x.classList.toggle('sel', x === b)); vibrate(15); return;
  }
  if (d.n !== undefined) {
    vibrate(15);
    if (editing) { editing.rolls.push(Number(d.n)); return showEditor(); }
    sel = Number(d.n); return render();
  }
  const a = d.act;
  if (!a) return;
  if (a.startsWith('g:')) return send({ t: a.slice(2) });
  switch (a) {
    case 'join': {
      draft.name = $('#name').value.trim();
      if (!draft.name) { toast('צריך לכתוב שם'); return $('#name').focus(); }
      if (!draft.avatar) return toast('בחרו דמות');
      ls.set('sevivon-name', draft.name); ls.set('sevivon-avatar', draft.avatar);
      if (!send({ t: 'join', name: draft.name, avatar: draft.avatar })) return toast('אין חיבור למסך הראשי, מנסים שוב…');
      joining = true; return render();
    }
    case 'adminonly': adminOnly = true; ls.set('sevivon-adminonly-' + room, '1'); return render();
    case 'metoo': adminOnly = false; ls.set('sevivon-adminonly-' + room, '0'); return render();
    case 'rename': send({ t: 'leave' }); return;
    case 'send': {
      const t = turn(s.players, s.rounds);
      if (sel === null || !t) return;
      if (!send({ t: 'roll', pins: sel, at: { id: s.players[t.pi].id, f: t.f, roll: t.roll } })) return toast('אין חיבור, מנסים שוב…');
      sending = true; vibrate(40); return render();
    }
    case 'undo': send({ t: 'undo' }); return;
    case 'add': {
      const name = $('#addName').value.trim();
      if (!name) { toast('צריך לכתוב שם'); return $('#addName').focus(); }
      send({ t: 'addPlayer', name, avatar: addAv }); addAv = null; $('#addName').value = ''; return;
    }
    case 'save': if (editing) send({ t: 'editFrame', id: editing.id, f: editing.f, rolls: editing.rolls }); return closeModal();
    case 'clear': editing.rolls = []; return showEditor();
    case 'close': return closeModal();
  }
});
document.addEventListener('submit', (e) => e.preventDefault());
