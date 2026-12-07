// חלקי ממשק משותפים למסך הראשי ולטלפון
import { marks, score, standing, frameComplete, turn, PINS } from './scoring.js';

export const AVATARS = ['🦁', '🐻', '🐼', '🦊', '🐸', '🐧', '🦄', '🐙', '🐯', '🐨', '🐶', '🐱', '🐵', '🐰', '🦒', '🐢',
  '🕎', '🍩', '🕯️', '⭐', '🎁', '🪙', '👑', '🚀', '⚽', '🎸', '🌟', '🔥', '🍭', '🎈'];
export const COLORS = ['#ffc83d', '#4cc9f0', '#ff5d8f', '#5fd38d', '#ff8c42', '#b28dff', '#2ec4b6', '#ff4d4d', '#9be15d', '#f78fb3'];

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);

// כפתורי מספרים 0..up
export function pad(up, sel = null) {
  let h = '';
  for (let n = 0; n <= up; n++) {
    const lab = n === PINS ? 'סטרייק 15' : n === up && up < PINS && n > 0 ? `${n} ספייר` : n;
    h += `<button type="button" class="num${n === sel ? ' sel' : ''}${n === up && n > 0 ? ' all' : ''}" data-n="${n}">${esc(lab)}</button>`;
  }
  return `<div class="pad">${h}</div>`;
}

export const rollWord = (r) => (r === 0 ? 'זריקה ראשונה' : r === 1 ? 'זריקה שנייה' : 'זריקת בונוס');

// טבלת ניקוד בסגנון באולינג
export function board(st, { compact = false, editable = false } = {}) {
  const N = st.rounds, t = turn(st.players, N);
  const head = Array.from({ length: N }, (_, f) => `<th class="${t && t.f === f ? 'now' : ''}">${f + 1}</th>`).join('');
  const rows = st.players.map((p, pi) => {
    const sc = score(p.frames, N);
    const cells = Array.from({ length: N }, (_, f) => {
      const fr = p.frames[f] || [], last = f === N - 1;
      const mk = marks(fr, last);
      const boxes = last ? 3 : 2;
      let bx = '';
      for (let k = 0; k < boxes; k++) {
        const m = !last && fr[0] === PINS ? (k === 0 ? 'X' : '') : mk[k] ?? '';
        bx += `<span class="b${m === 'X' ? ' x' : m === '/' ? ' sp' : ''}">${esc(m)}</span>`;
      }
      const cur = t && t.pi === pi && t.f === f;
      const can = editable && frameComplete(fr, last);
      return `<td class="fr${cur ? ' cur' : ''}${can ? ' ed' : ''}"${can ? ` data-edit="${esc(p.id)}" data-f="${f}"` : ''}>
        <div class="bx">${bx}</div><div class="cum">${sc.cum[f] ?? ''}</div></td>`;
    }).join('');
    const isNow = t && t.pi === pi;
    return `<tr class="${isNow ? 'turn' : ''}" style="--c:${esc(p.color)}">
      <th class="who"><span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span>${p.phone === false ? '' : p.online ? '<i class="dot on" title="מחובר"></i>' : '<i class="dot" title="לא מחובר"></i>'}</th>
      ${cells}<td class="tot">${sc.total}</td></tr>`;
  }).join('');
  return `<div class="boardwrap${compact ? ' compact' : ''}"><table class="board">
    <thead><tr><th class="who">שחקן</th>${head}<th class="tot">סה״כ</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="${N + 2}" class="empty">עוד אין שחקנים</td></tr>`}</tbody></table></div>`;
}

// עורך סיבוב: מחזיר מצב חדש של הזריקות לאחר בחירה
export function editorHTML(p, f, N, rolls) {
  const last = f === N - 1;
  const done = frameComplete(rolls, last);
  const mk = marks(rolls, last);
  return `<div class="editor">
    <h3>תיקון סיבוב ${f + 1} – <span class="av">${esc(p.avatar)}</span> ${esc(p.name)}</h3>
    <div class="bx big">${Array.from({ length: last ? 3 : 2 }, (_, k) => `<span class="b">${esc(mk[k] ?? '')}</span>`).join('')}</div>
    ${done ? '<p class="hint">הסיבוב מוכן. לשמור?</p>' : `<p class="hint">${rollWord(rolls.length)}: כמה פינים נפלו?</p>${pad(standing(rolls, last))}`}
    <div class="row">
      <button type="button" class="btn" data-act="save" ${done ? '' : 'disabled'}>שמירה</button>
      <button type="button" class="btn ghost" data-act="clear">להתחיל מחדש</button>
      <button type="button" class="btn ghost" data-act="close">ביטול</button>
    </div></div>`;
}

export function avatarPicker(taken, sel) {
  return `<div class="avatars">${AVATARS.map((a) => {
    const off = taken.includes(a) && a !== sel;
    return `<button type="button" class="ava${a === sel ? ' sel' : ''}" data-a="${a}" ${off ? 'disabled' : ''} aria-label="דמות ${a}">${a}</button>`;
  }).join('')}</div>`;
}

export function vibrate(ms = 30) { try { navigator.vibrate && navigator.vibrate(ms); } catch {} }
