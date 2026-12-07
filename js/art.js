// ציורים: סביבון מתהפך, פיני באולינג, חנוכייה, כוכבים
const SPRITE = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
 <defs>
  <linearGradient id="gGold" x1="0" x2="1"><stop offset="0" stop-color="#b87a00"/><stop offset=".45" stop-color="#ffe08a"/><stop offset="1" stop-color="#d99a00"/></linearGradient>
  <linearGradient id="gBlue" x1="0" x2="1"><stop offset="0" stop-color="#1b48b8"/><stop offset=".4" stop-color="#4d8bff"/><stop offset="1" stop-color="#173c9c"/></linearGradient>
  <radialGradient id="gBowl" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffc83d"/><stop offset="1" stop-color="#c47f00"/></radialGradient>
  <linearGradient id="gPin" x1="0" x2="1"><stop offset="0" stop-color="#cfd6e6"/><stop offset=".4" stop-color="#ffffff"/><stop offset="1" stop-color="#b7c0d4"/></linearGradient>
  <radialGradient id="gFlame" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd24a"/><stop offset="1" stop-color="#ff7a1a"/></radialGradient>
  <clipPath id="pinClip"><path d="M20 2C27 2 29 10 28 18C27 25 24 28 24 33C24 40 34 50 34 66C34 82 29 96 20 98C11 96 6 82 6 66C6 50 16 40 16 33C16 28 13 25 12 18C11 10 13 2 20 2Z"/></clipPath>
  <symbol id="pin" viewBox="0 0 40 100">
   <ellipse cx="20" cy="97" rx="13" ry="3" fill="#000" opacity=".25"/>
   <path d="M20 2C27 2 29 10 28 18C27 25 24 28 24 33C24 40 34 50 34 66C34 82 29 96 20 98C11 96 6 82 6 66C6 50 16 40 16 33C16 28 13 25 12 18C11 10 13 2 20 2Z" fill="url(#gPin)"/>
   <g clip-path="url(#pinClip)"><rect x="0" y="27" width="40" height="4" fill="#e63946"/><rect x="0" y="34" width="40" height="4" fill="#1d5fd6"/></g>
   <path d="M15 8C14 14 16 20 17 22" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".9"/>
  </symbol>
  <symbol id="dreidel" viewBox="0 0 120 150">
   <ellipse cx="60" cy="144" rx="30" ry="5" fill="#000" opacity=".3"/>
   <rect x="52" y="6" width="16" height="50" rx="7" fill="url(#gGold)"/>
   <circle cx="60" cy="10" r="9" fill="url(#gGold)"/>
   <path d="M18 60Q18 50 28 50H92Q102 50 102 60V92H18Z" fill="url(#gBlue)"/>
   <path d="M18 92H102A42 42 0 0 1 18 92Z" fill="url(#gBowl)"/>
   <rect x="16" y="88" width="88" height="8" rx="4" fill="url(#gGold)"/>
   <path d="M30 104Q60 122 90 104" stroke="#fff" stroke-width="3" fill="none" opacity=".55" stroke-linecap="round"/>
   <path d="M26 56H40" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>
  </symbol>
 </defs>
</svg>`;

export function injectSprite() {
  if (!document.getElementById('gGold')) document.body.insertAdjacentHTML('afterbegin', SPRITE);
}

const LETTERS = ['נ', 'ג', 'ה', 'ש'];
export function dreidel(letter = 'נ', cls = '') {
  return `<svg class="dreidel ${cls}" viewBox="0 0 120 150" aria-hidden="true"><use href="#dreidel"/>
    <text x="60" y="81" text-anchor="middle" font-size="30" font-family="Secular One, sans-serif" fill="#ffe08a">${LETTERS.includes(letter) ? letter : 'נ'}</text></svg>`;
}

// 15 פינים במשולש. fallen = כמה נפלו; seed קובע אילו
export function rack(fallen = 0, seed = 1) {
  const pos = [];
  // שורה אחורית (5) למעלה, הפין הקדמי למטה
  for (let r = 0; r < 5; r++) {
    const n = 5 - r;
    for (let k = 0; k < n; k++) pos.push({ x: 50 + (k - (n - 1) / 2) * 20, y: 4 + r * 13 });
  }
  // בוחרים אילו נופלים: קודם הקדמיים (סוף המערך), עם קצת אקראיות
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const order = pos.map((p, i) => ({ i, w: i + rnd() * 6 })).sort((a, b) => b.w - a.w).map((o) => o.i);
  const down = new Set(order.slice(0, fallen));
  return `<svg class="rack" viewBox="0 0 100 88" aria-label="${15 - fallen} פינים עומדים">
    ${pos.map((p, i) => down.has(i)
      ? `<use href="#pin" class="pin down" x="${p.x - 6}" y="${p.y + 4}" width="12" height="30" transform="rotate(${rnd() > .5 ? 72 : -72} ${p.x} ${p.y + 26})"/>`
      : `<use href="#pin" class="pin" x="${p.x - 6}" y="${p.y}" width="12" height="30"/>`).join('')}
  </svg>`;
}

// חנוכייה: lit = כמה נרות דולקים (0–8), השמש תמיד דולק
export function menorah(lit = 0) {
  const xs = [10, 30, 50, 70, 110, 130, 150, 170];
  const cand = (x, top, bottom, on, fill = '#cfe3ff') => `
    <rect x="${x - 4}" y="${top}" width="8" height="${bottom - top}" rx="2" fill="${fill}"/>
    ${on ? `<path class="flame" d="M${x} ${top - 16}C${x + 6} ${top - 8} ${x + 5} ${top - 2} ${x} ${top - 1}C${x - 5} ${top - 2} ${x - 6} ${top - 8} ${x} ${top - 16}Z" fill="url(#gFlame)"/>` : ''}`;
  // מדליקים מימין לשמאל
  const order = [...xs].reverse();
  return `<svg class="menorah" viewBox="0 -12 180 116" aria-label="חנוכייה – ${lit} נרות">
    <path d="M10 66Q10 92 90 92Q170 92 170 66M30 66Q30 84 90 84Q150 84 150 66M50 66Q50 76 90 76Q130 76 130 66M70 66Q70 70 90 70Q110 70 110 66" stroke="url(#gGold)" stroke-width="4" fill="none"/>
    <rect x="86" y="32" width="8" height="62" fill="url(#gGold)"/>
    <path d="M70 102H110L100 92H80Z" fill="url(#gGold)"/>
    ${xs.map((x) => `<rect x="${x - 7}" y="62" width="14" height="5" rx="2" fill="url(#gGold)"/>`).join('')}
    ${order.map((x, i) => cand(x, 36, 62, i < lit)).join('')}
    <rect x="82" y="28" width="16" height="5" rx="2" fill="url(#gGold)"/>
    ${cand(90, 6, 28, true, '#fff')}
  </svg>`;
}

export function stars(el, n = 70) {
  let h = '';
  for (let i = 0; i < n; i++) {
    const s = Math.random() * 2.4 + .6;
    h += `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-delay:${(Math.random() * 4).toFixed(2)}s"></i>`;
  }
  el.innerHTML = h;
}
