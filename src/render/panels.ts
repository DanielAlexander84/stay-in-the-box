import { nextChange, sortedTones, type Chord, type SortedTone } from '../music/chords';
import { OPEN, SN, spell } from '../music/theory';
import type { Song } from '../state';
import { esc } from '../dom';
import { RC, toneLabel, tonesOf, type View } from './view';

/** Where a pitch class sits inside the box, like "e2 · D4". */
export function boxPositions(v: View, pc: number): string[] {
  const out: string[] = [];
  for (let s = 0; s < 6; s++) for (let f = v.S.start; f < v.S.start + v.S.span && f <= 15; f++) if ((OPEN[s] + f) % 12 === pc) out.push(SN[s] + f);
  return out;
}

const chip = (v: View, x: SortedTone) =>
  `<span class="tone"><i style="background:${RC[x.role]}"></i><b>${esc(toneLabel(v, x.pc, x))}</b>${v.S.labels !== 'note' ? ' ' + esc(spell((x.pc - x.iv + 12) % 12, x.iv, x.label, v.key)) : ''}${x.implied ? ' <small>(added)</small>' : ''}</span>`;

/** "Targets in your box" and "How the notes move" cards. */
export function panelsHtml(v: View): { land: string; moves: string; heading: string } {
  const c = v.cur, n = v.next;
  if (!c) return { land: '<p class="empty">Add some chords to start, like G C D Em.</p>', moves: '', heading: 'How the notes move' };
  const rows: [string, Chord][] = [['Now on', c]];
  if (v.chords.length > 1 && n) rows.push(['Next, land on', n]);
  const land = rows.map(([w, ch]) => `<div class="row"><span>${w} ${esc(ch.name)}</span>${sortedTones(tonesOf(v, ch)).map((x) => `<div>${chip(v, x)}<small style="color:var(--mute);font-size:13px">${esc(boxPositions(v, x.pc).join(' · ') || 'not in this box')}</small></div>`).join('')}</div>`).join('');
  if (v.chords.length < 2 || !n) return { land, moves: '<li class="empty">Add a second chord to see the moves.</li>', heading: 'How the notes move' };
  const nt = sortedTones(tonesOf(v, n));
  const moves = sortedTones(tonesOf(v, c)).map((x) => {
    // The nearest tone of the next chord; on a tie prefer its 3rd.
    let best: (SortedTone & { d: number }) | null = null;
    let bd = 99;
    for (const y of nt) {
      const d = ((y.pc - x.pc + 18) % 12) - 6, a = Math.abs(d);
      if (a < bd || (a === bd && y.role === 'third')) { bd = a; best = { ...y, d }; }
    }
    if (!best) return '';
    const d = best.d;
    const mv = d === 0 ? 'stays, common tone' : (d > 0 ? 'up ' : 'down ') + Math.abs(d) + ' half step' + (Math.abs(d) > 1 ? 's' : '');
    return `<li>${chip(v, x)}<span aria-hidden="true">&#8594;</span>${chip(v, best)}<em class="${d === 0 ? 'stay' : ''}">${mv}</em></li>`;
  }).join('');
  return { land, moves, heading: `${c.name} to ${n.name}` };
}

/** The chord strip: held chords grouped into one chip with ×count. */
export function stripHtml(v: View): { html: string; active: number; caption: string } {
  const { chords, S } = v;
  const L = chords.length, i0 = S.idx % Math.max(L, 1), n0 = (i0 + nextChange(chords, i0).k) % Math.max(L, 1);
  const g: { name: string; start: number; len: number }[] = [];
  chords.forEach((c, i) => { const last = g[g.length - 1]; if (last && last.name === c.name) last.len++; else g.push({ name: c.name, start: i, len: 1 }); });
  const inG = (x: { start: number; len: number }, i: number) => i >= x.start && i < x.start + x.len;
  const ga = g.findIndex((x) => inG(x, i0)), gn = g.findIndex((x) => inG(x, n0));
  const html = g.map((x, k) => `<button class="chip${k === ga ? ' on' : ''}${L > 1 && k === gn && gn !== ga ? ' nx' : ''}" data-i="${x.start}">${esc(x.name)}${x.len > 1 ? `<small>×${x.len}</small>` : ''}</button>`).join('');
  const caption = L > 1 ? `Chord ${i0 + 1} of ${L}${g.length < L ? `, ${g.length} changes` : ''}` : '';
  return { html, active: ga, caption };
}

export function beatsHtml(v: View): { dots: string; left: string } {
  const { S } = v;
  const dots = Array.from({ length: S.bpb }, (_, i) => `<i class="${v.playing && i <= v.beat ? 'on' : ''}"></i>`).join('');
  const nc = nextChange(v.chords, S.idx);
  const left = v.playing && v.chords.length > 1 ? `in ${(nc.k - 1) * S.bpb + S.bpb - v.beat}` : '';
  return { dots, left };
}

export function songsHtml(songs: Song[]): string {
  return songs.length
    ? songs.map((s, i) => `<span class="song"><button data-load="${i}"${s.notes ? ` title="${esc(s.notes)}"` : ''}>${esc(s.name)}</button><button data-del="${i}" aria-label="Delete ${esc(s.name)}">&#215;</button></span>`).join('')
    : '<span class="hint" style="margin:0">No saved songs yet.</span>';
}
