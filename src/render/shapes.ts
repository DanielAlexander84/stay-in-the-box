import { labelOf, roleOf, type Chord } from '../music/chords';
import { argmin, boxScore, FAM_SUF, LH, LSN, pickIndex, shapeName, shapeOptions, type Shape } from '../music/shapes';
import type { State } from '../state';
import { esc } from '../dom';
import { RC, RT } from './view';

/** A chord box: strings vertical, low E on the left, finger numbers in dots coloured by job. viewBox 0 0 120 152. */
export function diagramSvg(o: Shape, ch: Chord): string {
  const X = (s: number) => 26 + s * 14.4, top = 32, rh = 21;
  const start = o.form === 'open' || o.lo <= 1 ? 1 : o.lo;
  const Y = (f: number) => top + (f - start + 0.5) * rh;
  const F = 'font-family="Inter,sans-serif"';
  let h = '';
  for (let i = 0; i <= 5; i++) h += `<line x1="${X(0)}" x2="${X(5)}" y1="${top + i * rh}" y2="${top + i * rh}" stroke="currentColor" stroke-opacity=".45" stroke-width="1.2"/>`;
  for (let s = 0; s < 6; s++) h += `<line x1="${X(s)}" x2="${X(s)}" y1="${top}" y2="${top + 5 * rh}" stroke="currentColor" stroke-opacity=".8" stroke-width="${(1.7 - s * 0.18).toFixed(2)}"/><text x="${X(s)}" y="${top + 5 * rh + 13}" text-anchor="middle" font-size="9" fill="currentColor" fill-opacity=".55" ${F}>${LSN[s]}</text>`;
  if (start === 1) h += `<rect x="${X(0) - 1}" y="${top - 4}" width="${X(5) - X(0) + 2}" height="5" fill="currentColor"/>`;
  else h += `<text x="${X(0) - 8}" y="${top + rh / 2}" text-anchor="end" dominant-baseline="central" font-size="9" font-weight="700" fill="currentColor" ${F}>${start}fr</text>`;
  for (const b of o.barres) h += `<rect x="${X(b.from) - 7.5}" y="${Y(b.fret) - 7.5}" width="${X(b.to) - X(b.from) + 15}" height="15" rx="7.5" fill="currentColor" fill-opacity=".22"/>`;
  o.frets.forEach((f, s) => {
    const x = X(s);
    if (f < 0) { h += `<text x="${x}" y="${top - 14}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="currentColor" fill-opacity=".7" ${F}>×</text>`; return; }
    const iv = ((LH[s] + f - ch.root) % 12 + 12) % 12, role = roleOf(iv, ch);
    if (f === 0) { h += `<circle cx="${x}" cy="${top - 14}" r="4.5" fill="${RC[role]}" stroke="currentColor" stroke-opacity=".6"/>`; return; }
    const y = Y(f);
    h += `<circle cx="${x}" cy="${y}" r="7.5" fill="${RC[role]}" stroke="currentColor" stroke-opacity=".5"/><text x="${x}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="800" fill="${RT[role]}" ${F}>${o.fingers[s] || ''}</text>`;
  });
  return h;
}

export const diagramLabel = (o: Shape, ch: Chord) => `${ch.name}, ${shapeName(o)}: ${o.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}`;

/** Honest notes about what a shape leaves out. */
export function shapeNotes(c: Chord, o: Shape): string {
  const out: string[] = [];
  const rt = c.name.match(/^[A-G][#b]?/)![0];
  const q = c.name.slice(rt.length).split('/')[0];
  if (o.approx) out.push(`No ${c.name} shape in the set, this is the plain ${rt}${FAM_SUF[o.fam]} shape.`);
  if (o.missing.length) out.push(`Leaves out the ${o.missing.map((iv) => labelOf(iv, c)).join(' and ')}.`);
  if (!o.approx && /11|13|[b#]9/.test(q)) out.push('The extra notes in the name are left out.');
  if (c.bass != null && c.bass !== c.root) out.push(`Bass note ${c.name.split('/')[1]}: add it on a low string if you can reach it, or leave it to the bass.`);
  return out.join(' ');
}

const box = (S: State) => ({ start: S.start, span: S.span });
export const pickFor = (S: State, ch: Chord, os: Shape[]) => pickIndex(ch, os, S.shapes, S.shapeDef, box(S));

/** The row of shape buttons, with arrows; the one nearest the box gets a dashed outline. */
export function optionsHtml(S: State, os: Shape[], i: number): string {
  const bb = argmin(os, (o) => boxScore(o, box(S)));
  return (os.length > 1 ? '<button class="ar" data-sh="-1" aria-label="Previous shape" title="Previous shape ([)">&#9664;</button>' : '')
    + os.map((x, j) => `<button data-shi="${j}" aria-pressed="${j === i}"${j === bb ? ' class="box" title="Closest to your box"' : ''} aria-label="${x.form === 'open' ? 'Open chord' : x.form + ' shape at fret ' + x.lo}">${x.form === 'open' ? 'Open' : x.form + ' ' + x.lo}</button>`).join('')
    + (os.length > 1 ? '<button class="ar" data-sh="1" aria-label="Next shape" title="Next shape (])">&#9654;</button>' : '');
}

/** Every distinct chord of the song with its chosen shape. */
export function sheetHtml(S: State, chords: Chord[], cur: Chord | null): string {
  const seen = new Map<string, { ch: Chord; i: number }>();
  chords.forEach((ch, i) => { if (!seen.has(ch.name)) seen.set(ch.name, { ch, i }); });
  return [...seen.values()].map(({ ch, i }) => {
    const os = shapeOptions(ch), o = os.length ? os[pickFor(S, ch, os)] : null;
    return `<button data-go="${i}"${cur && cur.name === ch.name ? ' class="on" aria-current="true"' : ''}><b>${esc(ch.name)}</b><svg viewBox="0 0 120 152" role="img" aria-label="${esc(o ? diagramLabel(o, ch) : ch.name + ', no shape yet')}">${o ? diagramSvg(o, ch) : ''}</svg><small>${o ? esc(o.form === 'open' ? 'open' : o.form + ' shape, fret ' + o.lo) : 'no shape yet'}</small></button>`;
  }).join('') || '<p class="empty">Add some chords first.</p>';
}
