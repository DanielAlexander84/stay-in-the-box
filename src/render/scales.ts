import { esc } from '../dom';
import { homePosition, keyWarning, MAJP, member, MINP, positionShape, SCOL, scaleLabel, type FretRange, type Membership } from '../music/scales';
import { DEG, noteName, OPEN, spell } from '../music/theory';
import { neckBase } from './neck';
import { scaleView, type View } from './view';

/** The scale reference neck: pentatonics and the key scale, with the chosen position highlighted. */
export function scalesSvg(v: View, W: number, H: number): string {
  const { S } = v;
  const sv = scaleView(v);
  const root = sv.root;
  const full = S.neck && W >= 640;
  const PV = S.pos ? positionShape(sv, S.pos) : null;
  const from = full ? 0 : PV ? Math.max(0, PV.lo - 1) : Math.max(0, S.start - 1);
  const to = full ? 15 : PV ? Math.min(15, PV.hi + 1) : Math.min(15, S.start + S.span);
  const n = to - from + 1, ml = 26, mr = 8, mt = 22, mb = 36, cw = (W - ml - mr) / n, rh = (H - mt - mb) / 5;
  // Key-scale notes just outside the pentatonic box still count as part of the position.
  const inV = (sh: FretRange[], s: number, f: number, pc: number, m: Membership) =>
    m.key && !PV!.pcs.includes(pc) ? f >= sh[s][0] - 1 && f <= sh[s][1] + 1 : f >= sh[s][0] && f <= sh[s][1];
  const inPos = (s: number, f: number, pc: number, m: Membership) => PV!.out.some((sh) => inV(sh, s, f, pc, m));
  const r = Math.max(8, Math.min(cw * 0.36, rh * 0.44, 16));
  const fs = Math.max(10, Math.round(r * 0.78));
  const X = (f: number) => ml + (f - from + 0.5) * cw;
  const Y = (s: number) => mt + s * rh;
  let h = neckBase({ W, H, from, to, ml, mr, mt, cw, rh, X, Y }, S);
  if (PV) {
    for (const sh of PV.out) {
      for (let s = 0; s < 6; s++) {
        const fs2: number[] = [];
        for (let f = Math.max(from, sh[s][0] - 1); f <= Math.min(to, sh[s][1] + 1); f++) {
          const pc = (OPEN[s] + f) % 12, m = member(sv, (pc - root + 12) % 12, pc);
          if (m && inV(sh, s, f, pc, m)) fs2.push(f);
        }
        if (!fs2.length) continue;
        const a = Math.min(...fs2), b = Math.max(...fs2);
        h += `<rect x="${X(a) - r - 4}" y="${Y(s) - r - 4}" width="${X(b) - X(a) + 2 * r + 8}" height="${2 * r + 8}" rx="${r + 4}" fill="#ff2e7e" fill-opacity=".22" stroke="#ff2e7e" stroke-width="1.5"/>`;
      }
    }
  }
  for (let s = 0; s < 6; s++) {
    for (let f = from; f <= to; f++) {
      const pc = (OPEN[s] + f) % 12, iv = (pc - root + 12) % 12, m = member(sv, iv, pc);
      if (!m) continue;
      const x = X(f), y = Y(s);
      const op = PV ? (inPos(s, f, pc, m) ? 1 : 0.25) : f >= S.start && f < S.start + S.span ? 1 : 0.6;
      const dl = scaleLabel(sv, iv);
      const t = S.scLab === 'deg' ? dl : S.scLab === 'note' ? spell(root, iv, dl, v.key) : '';
      h += `<g opacity="${op}">`;
      if (iv === 0) h += `<circle cx="${x}" cy="${y}" r="${r + 3.5}" fill="none" stroke="#ff2e7e" stroke-width="2.5"/>`;
      h += `<circle cx="${x}" cy="${y}" r="${r}" fill="${m.fill}"/>`;
      if (t) h += `<text x="${x}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="700" fill="${m.key ? '#ffffff' : '#1a1214'}" font-family="Inter,sans-serif">${esc(t)}</text>`;
      h += '</g>';
    }
  }
  return h;
}

/** Interval formulas under the scale reference. */
export function formulasHtml(v: View): string {
  const { S } = v;
  const sv = scaleView(v);
  const root = sv.root, rn = noteName(root, v.key);
  const rows: [string, number[]][] = [];
  if (S.sc.maj) rows.push([`${rn} major pentatonic`, MAJP]);
  if (S.sc.min) rows.push([`${rn} minor pentatonic`, MINP]);
  if (S.sc.maj && S.sc.min) rows.push([`${rn} both together`, [...new Set([...MAJP, ...MINP])].sort((a, b) => a - b)]);
  if (S.sc.full) rows.push([root === S.tonic ? `${rn} ${S.mode} scale` : `${noteName(S.tonic, v.key)} ${S.mode}, counted from ${rn}`, v.scale.map((pc) => (pc - root + 12) % 12).sort((a, b) => a - b)]);
  const kw = keyWarning(sv);
  return (kw ? `<p class="hint" style="margin:0;color:var(--amber);font-weight:600">${esc(kw)}</p>` : '') + (rows.length
    ? rows.map(([name, ivs]) => `<div class="frow"><b>${esc(name)}</b>${ivs.map((iv) => {
      const pc = (root + iv) % 12, m = member(sv, iv, pc) || { fill: SCOL.key, key: true };
      const st = `background:${m.fill};color:${m.key ? '#fff' : '#1a1214'}`;
      const dl = scaleLabel(sv, iv);
      return `<span class="dg" style="${st}">${dl}<small>${esc(spell(root, iv, dl, v.key))}</small></span>`;
    }).join('')}</div>`).join('')
    : '<p class="empty">Switch on a scale above.</p>');
}

const POS_NOTE = 'Learn no more than 2 new positions a month. Start with the dashed one, it sits on your box, then add a neighbour.';

/** Position buttons and the sentence describing the chosen position. */
export function positionUi(v: View): { buttons: string; info: string } {
  const { S } = v;
  const sv = scaleView(v);
  const hp = homePosition(sv, S.start, S.span);
  const buttons = (['Off', 1, 2, 3, 4, 5] as const).map((l, i) => `<button data-p="${i}" aria-pressed="${S.pos === i}"${i && i === hp ? ' class="home" title="Closest to your box"' : ''}>${l}</button>`).join('');
  const kw = keyWarning(sv);
  if (!S.pos) return { buttons, info: (kw ? kw + ' ' : '') + POS_NOTE };
  const P = positionShape(sv, S.pos), root = sv.root, iv = (P.startPc - root + 12) % 12, dl = DEG[iv];
  const detail = P.kind === 'scale'
    ? `Full ${noteName(S.tonic, v.key)} ${S.mode} scale: the pentatonic box plus the two missing notes, all 7 intervals.${kw ? ' ' + kw : ''}`
    : `Shapes follow the ${P.useMaj ? 'major' : 'minor'} pentatonic.${S.sc.full ? ' Violet key-scale notes next to the box are lit too.' : ''}`;
  return { buttons, info: `Position ${S.pos}: frets ${P.lo} to ${P.hi}, starting on the ${dl} (${spell(root, iv, dl, v.key)}) on the low E string. ${detail} ${POS_NOTE}` };
}
