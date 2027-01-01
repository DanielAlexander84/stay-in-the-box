import { labelOf, roleOf, type Role } from '../music/chords';
import { spell } from '../music/theory';
import { INV, type HandShape } from '../music/voicing';
import { esc } from '../dom';
import { dotLabel, RC, RT, tonesOf, type View } from './view';

/** Two octaves, every chord tone the current level shows, coloured by job. */
export function tonesKeysSvg(v: View, W: number, H: number): string {
  const ct = tonesOf(v, v.cur), sc = v.scale, ww = W / 14, bw = ww * 0.62, bh = H * 0.6;
  const WH = [0, 2, 4, 5, 7, 9, 11];
  const BL = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
  let h = '';
  for (let o = 0; o < 2; o++) WH.forEach((pc, i) => {
    const x = (o * 7 + i) * ww, t = ct[pc];
    h += `<rect x="${x + 1}" y="1" width="${ww - 2}" height="${H - 2}" rx="4" fill="${t ? RC[t.role] : '#f6f1ea'}" stroke="#2a1913" stroke-opacity=".35"/>`;
    if (t) h += `<text x="${x + ww / 2}" y="${H - 12}" text-anchor="middle" font-size="13" font-weight="700" fill="${RT[t.role]}" font-family="Inter,sans-serif">${esc(dotLabel(v, pc, t))}</text>`;
    else if (sc.includes(pc)) h += `<circle cx="${x + ww / 2}" cy="${H - 16}" r="3.5" fill="#8f8178"/>`;
  });
  for (let o = 0; o < 2; o++) BL.forEach(([pc, i]) => {
    const x = (o * 7 + i + 1) * ww - bw / 2, t = ct[pc];
    h += `<rect x="${x}" y="1" width="${bw}" height="${bh}" rx="3" fill="${t ? RC[t.role] : '#1d1418'}"/>`;
    if (t && bw >= 16) h += `<text x="${x + bw / 2}" y="${bh - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="${RT[t.role]}" font-family="Inter,sans-serif">${esc(dotLabel(v, pc, t))}</text>`;
    else if (sc.includes(pc)) h += `<circle cx="${x + bw / 2}" cy="${bh - 12}" r="3" fill="#c9bcb0"/>`;
  });
  return h;
}

export interface KeyMark { role: Role; t: string }

/** A keyboard from MIDI lo to hi (both white keys) with marked keys and finger badges. */
export function keyboardSvg(W: number, H: number, lo: number, hi: number, mk: Map<number, KeyMark>): string {
  const isB = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
  const wh: number[] = [];
  for (let m = lo; m <= hi; m++) if (!isB(m)) wh.push(m);
  const ww = W / wh.length, bw = ww * 0.62, bh = H * 0.6, F = 'font-family="Inter,sans-serif"';
  let h = '';
  wh.forEach((m, i) => {
    const x = i * ww, t = mk.get(m);
    h += `<rect x="${x + 1}" y="1" width="${ww - 2}" height="${H - 2}" rx="4" fill="${t ? RC[t.role] : '#f6f1ea'}" stroke="#2a1913" stroke-opacity="${t && t.role === 'root' ? 0.9 : 0.35}" stroke-width="${t && t.role === 'root' ? 2.5 : 1}"/>`;
    if (t) {
      const r = Math.min(11, ww * 0.42);
      h += `<circle cx="${x + ww / 2}" cy="${H - r - 7}" r="${r}" fill="#1a1214"/><text x="${x + ww / 2}" y="${H - r - 6.5}" text-anchor="middle" dominant-baseline="central" font-size="${Math.min(12, Math.max(8, r * 1.05)).toFixed(1)}" font-weight="800" fill="#fff" ${F}>${t.t}</text>`;
    } else if (m === 60) h += `<text x="${x + ww / 2}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#8f8178" ${F}>C4</text>`;
  });
  for (let m = lo; m <= hi; m++) {
    if (!isB(m)) continue;
    const x = (wh.indexOf(m - 1) + 1) * ww - bw / 2, t = mk.get(m);
    h += `<rect x="${x}" y="1" width="${bw}" height="${bh}" rx="3" fill="${t ? RC[t.role] : '#1d1418'}"/>`;
    if (t) {
      const r = Math.min(10, bw * 0.44);
      h += `<circle cx="${x + bw / 2}" cy="${bh - r - 5}" r="${r}" fill="#1a1214" stroke="#fff" stroke-width="1.2"/><text x="${x + bw / 2}" y="${bh - r - 4.5}" text-anchor="middle" dominant-baseline="central" font-size="${Math.min(11, Math.max(7, r * 1.05)).toFixed(1)}" font-weight="800" fill="#fff" ${F}>${t.t}</text>`;
    }
  }
  return h;
}

/** Keyboard and description for the piano hand shape of the current chord. */
export function handsUi(v: View, hs: HandShape, prev: HandShape | null, W: number, H: number): { svg: string; text: string } {
  const ch = hs.ch;
  const lo = Math.floor(hs.lh / 12) * 12;
  let hi = lo + 35;
  while (hs.notes[hs.notes.length - 1] > hi) hi += 12;
  const nameOf = (n: number) => { const iv = ((n - ch.root) % 12 + 12) % 12; return spell(ch.root, iv, labelOf(iv, ch), v.key); };
  const mk = new Map<number, KeyMark>();
  hs.notes.forEach((n, k) => { const iv = ((n - ch.root) % 12 + 12) % 12; mk.set(n, { role: roleOf(iv, ch), t: String(hs.fingers[k]) }); });
  mk.set(hs.lh, { role: 'root', t: 'L5' });
  let text = `Right hand ${hs.notes.map(nameOf).join(' ')}, ${INV[hs.inv]}, fingers ${hs.fingers.join(' ')}. Left hand ${nameOf(hs.lh)} with finger 5.`;
  if (prev && prev !== hs) {
    const stay = hs.notes.filter((n) => prev.notes.includes(n)).length;
    const mv = hs.notes.filter((n) => !prev.notes.includes(n)).reduce((s, n) => s + Math.min(...prev.notes.map((p) => Math.abs(n - p))), 0);
    text += ` From ${prev.ch.name}: ${stay === 0 ? 'no notes stay' : stay === 1 ? '1 note stays' : stay + ' notes stay'}${mv ? `, the rest move ${mv} half step${mv > 1 ? 's' : ''} in total` : ''}.`;
  }
  return { svg: keyboardSvg(W, H, lo, hi, mk), text };
}

export const KEYS_INTRO = {
  hands: 'Right hand plays the inversion closest to the last chord, so most fingers barely move. Left hand holds the root. Numbers are fingers, thumb is 1.',
  tones: 'The colours follow the chord, not the instrument. Hold the root in your left hand and find the right-hand note that moved the least.',
};
