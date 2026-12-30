// Small QR encoder for invite links: byte mode, error level L, versions 1-5 (up to 106 bytes).
const DATA_WORDS = [19, 34, 55, 80, 108], CHECK_WORDS = [7, 10, 15, 20, 26];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function check(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const g = [...gen, 0]; gen.forEach((v, j) => { g[j + 1] ^= mul(v, EXP[i]); }); gen = g; }
  const r = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) gen.forEach((g, j) => { r[i + j] ^= mul(g, f); }); }
  return r.slice(data.length);
}
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((y >> 1) + Math.floor(x / 3)) % 2,
  (x, y) => (x * y) % 2 + (x * y) % 3, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2];

function penalty(m) {
  const n = m.length; let p = 0, dark = 0;
  for (const g of [m, m[0].map((_, i) => m.map(r => r[i]))]) for (const row of g) {
    let run = 1;
    for (let i = 1; i <= n; i++) { if (i < n && row[i] === row[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } }
    const s = row.map(Number).join('');
    for (const f of ['10111010000', '00001011101']) for (let i = s.indexOf(f); i >= 0; i = s.indexOf(f, i + 1)) p += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    dark += m[y][x];
    if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
  }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = DATA_WORDS.findIndex(w => bytes.length + 2 <= w);
  if (v < 0) return null;
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, DATA_WORDS[v] * 8 - bits.length)); bits += '0'.repeat(-bits.length & 7);
  const words = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let i = 0; words.length < DATA_WORDS[v]; i++) words.push(i % 2 ? 17 : 236);
  const stream = [...words, ...check(words, CHECK_WORDS[v])].map(b => b.toString(2).padStart(8, '0')).join('');

  const n = 21 + v * 4, m = Array.from({ length: n }, () => Array(n).fill(0)), fixed = m.map(r => r.map(() => false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = on ? 1 : 0; fixed[y][x] = true; } };
  const target = (cx, cy, r) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r === 4 ? d !== 2 && d !== 4 : d !== 1); } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  target(3, 3, 4); target(n - 4, 3, 4); target(3, n - 4, 4);
  if (v) target(n - 7, n - 7, 2);
  const format = mask => {
    let r = (1 << 3) | mask, e = r;
    for (let i = 0; i < 10; i++) e = (e << 1) ^ ((e >> 9) * 0x537);
    r = ((r << 10) | e) ^ 0x5412;
    const b = i => (r >> i) & 1;
    for (let i = 0; i < 6; i++) set(8, i, b(i));
    set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, b(i));
    set(8, n - 8, 1);
  };
  format(0);
  let i = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let s = 0; s < n; s++) for (const x of [right, right - 1]) {
      const y = ((right + 1) & 2) === 0 ? n - 1 - s : s;
      if (!fixed[y][x]) m[y][x] = +(stream[i++] || 0);
    }
  }
  let best = null, low = Infinity;
  for (let k = 0; k < 8; k++) {
    const apply = () => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && !MASKS[k](x, y)) m[y][x] ^= 1; };
    apply(); format(k);
    const p = penalty(m); if (p < low) { low = p; best = m.map(r => [...r]); }
    apply();
  }
  return best;
}
export function qrSVG(text) {
  const m = qrMatrix(text); if (!m) return '';
  const d = m.flatMap((r, y) => r.map((on, x) => (on ? `M${x + 3} ${y + 3}h1v1h-1z` : ''))).join('');
  return `<svg class="qr" viewBox="0 0 ${m.length + 6} ${m.length + 6}" role="img" aria-label="QR code for ${text.replace(/[&<>"]/g, '')}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#14213d"/></svg>`;
}
