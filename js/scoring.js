// לוגיקת ניקוד – באולינג עם 15 פינים, מספר סיבובים משתנה.
// כל שחקן שומר מערך של סיבובים: frames[f] = מערך זריקות של אותו סיבוב.
export const PINS = 15;

const isInt = (v) => Number.isInteger(v) && v >= 0 && v <= PINS;

// כמה פינים עומדים לפני הזריקה הבאה בסיבוב (0 אם הסיבוב הסתיים)
export function standing(fr, last) {
  if (frameComplete(fr, last)) return 0;
  if (!last) return fr.length === 0 ? PINS : PINS - fr[0];
  // סיבוב אחרון: אחרי סטרייק/ספייר מעמידים מחדש
  let up = PINS;
  for (const v of fr) { up -= v; if (up === 0) up = PINS; }
  return up;
}

export function frameComplete(fr, last) {
  if (!last) return fr.length === 2 || (fr.length === 1 && fr[0] === PINS);
  if (fr.length === 3) return true;
  if (fr.length === 2) return fr[0] + fr[1] < PINS; // בלי בונוס
  return false;
}

// בדיקה שסיבוב שלם וחוקי (לעריכה)
export function validFrame(fr, last, allowPartial = false) {
  if (!Array.isArray(fr) || !fr.every(isInt)) return false;
  let partial = [];
  for (const v of fr) {
    if (frameComplete(partial, last)) return false;
    if (v > standing(partial, last)) return false;
    partial = [...partial, v];
  }
  return allowPartial || frameComplete(partial, last);
}

// סימוני תצוגה: X סטרייק, / ספייר, - אפס
export function marks(fr, last) {
  const out = [];
  let up = PINS, fresh = true;
  fr.forEach((v, k) => {
    if (fresh && v === PINS) out.push('X');
    else if (!fresh && v === up) out.push('/');
    else out.push(v === 0 ? '-' : String(v));
    up -= v; fresh = false;
    if (up === 0 || (!last && k === 0 && v === PINS)) { up = PINS; fresh = true; }
    if (!last && k === 1) { up = PINS; fresh = true; }
  });
  return out;
}

// ניקוד: מחזיר ניקוד מצטבר לכל סיבוב (null אם עוד לא ידוע) וסה"כ נוכחי
export function score(frames, N) {
  const flat = [], starts = [];
  for (let f = 0; f < N; f++) { starts.push(flat.length); flat.push(...(frames[f] || [])); }
  const cum = [];
  let run = 0, known = true, total = 0;
  for (let f = 0; f < N; f++) {
    const fr = frames[f] || [], last = f === N - 1, s = starts[f];
    let val = null;
    if (frameComplete(fr, last)) {
      if (last) val = fr.reduce((a, b) => a + b, 0);
      else if (fr[0] === PINS) val = flat[s + 1] !== undefined && flat[s + 2] !== undefined ? PINS + flat[s + 1] + flat[s + 2] : null;
      else if (fr[0] + fr[1] === PINS) val = flat[s + 2] !== undefined ? PINS + flat[s + 2] : null;
      else val = fr[0] + fr[1];
    }
    // ניקוד "בינתיים" – סכום מה שידוע, להצגת סה"כ חי
    const partial = fr.reduce((a, b) => a + b, 0);
    if (known && val !== null) { run += val; cum.push(run); total = run; }
    else { known = false; cum.push(null); total += val !== null ? val : partial; }
  }
  return { cum, total };
}

export function playerDone(frames, N) {
  for (let f = 0; f < N; f++) if (!frameComplete(frames[f] || [], f === N - 1)) return false;
  return true;
}

// מי בתור: קודם מי שבאמצע סיבוב, אחר כך הסיבוב הראשון שבו שחקן כלשהו (לפי הסדר) עוד לא סיים
export function turn(players, N) {
  for (let f = 0; f < N; f++)
    for (let i = 0; i < players.length; i++) {
      const fr = players[i].frames[f] || [];
      if (fr.length && !frameComplete(fr, f === N - 1)) return { pi: i, f, roll: fr.length, up: standing(fr, f === N - 1) };
    }
  for (let f = 0; f < N; f++)
    for (let i = 0; i < players.length; i++)
      if (!frameComplete(players[i].frames[f] || [], f === N - 1))
        return { pi: i, f, roll: (players[i].frames[f] || []).length, up: standing(players[i].frames[f] || [], f === N - 1) };
  return null;
}

// דירוג (משחקים שווים חולקים מקום)
export function ranking(players, N) {
  const rows = players.map((p) => ({ p, total: score(p.frames, N).total }));
  rows.sort((a, b) => b.total - a.total);
  rows.forEach((r, i) => { r.place = i > 0 && r.total === rows[i - 1].total ? rows[i - 1].place : i + 1; });
  return rows;
}
