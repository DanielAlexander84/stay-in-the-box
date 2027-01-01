import { DEG, OPEN, SN, spell } from '../music/theory';
import type { State } from '../state';
import { esc } from '../dom';
import { dotLabel, RC, RT, tonesOf, type View } from './view';

export interface NeckGeom {
  W: number; H: number; from: number; to: number; ml: number; mr: number; mt: number; cw: number; rh: number;
  X: (f: number) => number; Y: (s: number) => number;
}

/** Wood, frets, inlays, strings and the practice box outline. Shared by the main neck and the scale reference. */
export function neckBase(g: NeckGeom, S: Pick<State, 'start' | 'span'>): string {
  const { W, H, from, to, ml, mr, mt, cw, rh, X, Y } = g;
  let h = `<defs><linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#43291e"/><stop offset="1" stop-color="#25160f"/></linearGradient></defs>`;
  h += `<rect x="0" y="0" width="${W}" height="${H}" fill="#2a1913"/><rect x="${ml}" y="${mt - 12}" width="${W - ml - mr}" height="${5 * rh + 24}" fill="url(#wd)"/>`;
  // The scale reference can show frets that leave part or all of the box out.
  const a = Math.max(S.start, from), b = Math.min(S.start + S.span - 1, to);
  if (a <= b) h += `<rect x="${ml + (a - from) * cw + 1}" y="${mt - 14}" width="${(b - a + 1) * cw - 2}" height="${5 * rh + 28}" rx="7" fill="rgba(255,255,255,.08)" stroke="#efe7da" stroke-opacity=".75" stroke-width="1.5"/>`;
  if (from > 0) h += `<line x1="${ml}" x2="${ml}" y1="${mt - 12}" y2="${mt + 5 * rh + 12}" stroke="#a79f93" stroke-width="2"/>`;
  for (let f = from; f <= to; f++) {
    const x = ml + (f - from + 1) * cw;
    h += f === 0
      ? `<rect x="${x - 3}" y="${mt - 12}" width="6" height="${5 * rh + 24}" fill="#efe7da"/>`
      : `<line x1="${x}" x2="${x}" y1="${mt - 12}" y2="${mt + 5 * rh + 12}" stroke="#a79f93" stroke-width="2"/>`;
    if ([3, 5, 7, 9, 15].includes(f)) h += `<circle cx="${X(f)}" cy="${mt + 2.5 * rh}" r="5" fill="#efe7da" fill-opacity=".28"/>`;
    if (f === 12) h += `<circle cx="${X(f)}" cy="${mt + 1.5 * rh}" r="5" fill="#efe7da" fill-opacity=".28"/><circle cx="${X(f)}" cy="${mt + 3.5 * rh}" r="5" fill="#efe7da" fill-opacity=".28"/>`;
    const inb = f >= S.start && f < S.start + S.span;
    if (cw >= 22 || f % 2 === 1 || inb) h += `<text x="${X(f)}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="${inb ? 700 : 400}" fill="${inb ? '#ff6fa3' : '#b8ab9c'}" font-family="Inter,sans-serif">${f}</text>`;
  }
  for (let s = 0; s < 6; s++) {
    h += `<line x1="${ml}" x2="${W - mr}" y1="${Y(s)}" y2="${Y(s)}" stroke="#d9d2c6" stroke-opacity=".85" stroke-width="${(0.8 + s * 0.35).toFixed(2)}"/>`;
    h += `<text x="${ml - 12}" y="${Y(s)}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="600" fill="#d9cfc2" font-family="Inter,sans-serif">${SN[s]}</text>`;
  }
  return h;
}

/** The main neck: chord tones inside the box, scale notes, and rings on the next chord's targets. */
export function neckSvg(v: View, W: number, H: number): string {
  const { S } = v;
  const ch = v.cur;
  const ct = tonesOf(v, ch);
  const nt = S.showNext && v.chords.length > 1 ? tonesOf(v, v.next) : {};
  const sc = v.scale;
  const full = S.neck && W >= 640;
  const from = full ? 0 : Math.max(0, S.start - 1);
  const to = full ? 15 : Math.min(15, S.start + S.span);
  const n = to - from + 1, ml = 26, mr = 8, mt = 22, mb = 36, cw = (W - ml - mr) / n, rh = (H - mt - mb) / 5;
  const r = Math.max(8, Math.min(cw * 0.36, rh * 0.44, 17));
  const fs = Math.max(10, Math.round(r * 0.78));
  const X = (f: number) => ml + (f - from + 0.5) * cw;
  const Y = (s: number) => mt + s * rh;
  let h = neckBase({ W, H, from, to, ml, mr, mt, cw, rh, X, Y }, S);
  for (let s = 0; s < 6; s++) {
    for (let f = Math.max(from, S.start); f < S.start + S.span && f <= to; f++) {
      const pc = (OPEN[s] + f) % 12, t = ct[pc], g = nt[pc], x = X(f), y = Y(s);
      if (t) {
        h += `<circle cx="${x}" cy="${y}" r="${r}" fill="${RC[t.role]}" fill-opacity="${t.implied ? 0.6 : 1}"${t.implied ? ' stroke="#fff" stroke-dasharray="2 2"' : ''}/>`;
        h += `<text x="${x}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="700" fill="${RT[t.role]}" font-family="Inter,sans-serif">${esc(dotLabel(v, pc, t))}</text>`;
      } else if (sc.includes(pc)) {
        if (S.level >= 4) {
          const rr = ch ? ch.root : S.tonic, ri = (pc - rr + 12) % 12;
          const dl = S.labels === 'deg' ? DEG[ri] : S.labels === 'note' ? spell(rr, ri, DEG[ri], v.key) : '';
          h += `<circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="#efe7da" fill-opacity=".14" stroke="#efe7da" stroke-opacity=".4"/><text x="${x}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="${Math.max(10, fs - 2)}" fill="#efe7da" font-family="Inter,sans-serif">${esc(dl)}</text>`;
        } else h += `<circle cx="${x}" cy="${y}" r="${Math.max(3, r * 0.28)}" fill="#efe7da" fill-opacity=".45"/>`;
      }
      if (g) h += `<circle cx="${x}" cy="${y}" r="${r + 4}" fill="none" stroke="${RC[g.role]}" stroke-width="2.5"${t ? '' : ' stroke-dasharray="4 3"'}/>`;
    }
  }
  return h;
}
