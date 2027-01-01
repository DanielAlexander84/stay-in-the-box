import { boardFor, cardById, cardBpm, progressOf, ROUND, roundDone, type Card, type Practice } from '../cards';
import { esc } from '../dom';
import { parseChord } from '../music/chords';
import { shapeName, shapeOptions } from '../music/shapes';
import { diagramLabel, diagramSvg } from './shapes';

/** The three boxes. A check means got it, a dot means played but not there yet. */
export function boxesHtml(marks: string): string {
  const say = { g: 'got it', n: 'not yet' } as Record<string, string>;
  const names = Array.from({ length: ROUND }, (_, i) => say[marks[i]] ?? 'open');
  return `<div class="boxes" role="img" aria-label="Sessions: ${names.join(', ')}">`
    + Array.from({ length: ROUND }, (_, i) => `<i class="${marks[i] ?? ''}">${marks[i] === 'g' ? '&#10003;' : marks[i] === 'n' ? '&#8226;' : ''}</i>`).join('') + '</div>';
}

/** The chord shapes a card is about. */
export function cardShapesHtml(c: Card): string {
  if (!c.show.length) return '';
  return '<div class="cshapes">' + c.show.map(([name, key]) => {
    const ch = parseChord(name)!, o = shapeOptions(ch).find((x) => x.key === key)!;
    return `<figure><svg viewBox="0 0 120 152" role="img" aria-label="${esc(diagramLabel(o, ch))}">${diagramSvg(o, ch)}</svg><figcaption><b>${esc(name)}</b> ${esc(shapeName(o))}</figcaption></figure>`;
  }).join('') + '</div>';
}

const winHtml = (c: Card) => `<p class="win"><b>Win</b> ${esc(c.win)}</p>`;
export const runTextHtml = (c: Card) => `<p class="todo">${esc(c.todo)}</p>${winHtml(c)}${cardShapesHtml(c)}`;

/** The opening screen: one card, the other active card, and what comes next. */
export function homeHtml(p: Practice, flash = '', canUndo = false): string {
  const c = p.active.length ? cardById(p.active[0]) : undefined;
  const other = p.active.length > 1 ? cardById(p.active[1]) : undefined;
  let h = `<div class="hometop"><p class="brand">Stay in the box</p><button class="btn" data-a="board">Just the fretboard</button></div>`
    + `<div class="flash" role="status">${flash ? `<span>${esc(flash)}</span>${canUndo ? '<button class="linkb" data-a="undo">Undo</button>' : ''}` : ''}</div>`;
  if (!c) return h + `<article class="pcard"><h1 tabindex="-1">Deck finished</h1><p class="todo">You retired every card.</p><button class="btn go" data-a="restart">Start the deck again</button></article>`;

  const { marks } = progressOf(p, c.id), b = boardFor(c, p), next = p.queue.length ? cardById(p.queue[0]) : undefined;
  h += `<article class="pcard"><div class="ptop"><h1 tabindex="-1">${esc(c.title)}</h1>${boxesHtml(marks)}</div><p class="todo">${esc(c.todo)}</p>${winHtml(c)}${cardShapesHtml(c)}`;
  h += roundDone(p, c.id)
    ? `<p class="ask">That's ${ROUND} sessions. Done with this card?</p><div class="acts"><button class="btn go" data-a="retire">Retire it</button><button class="btn big2" data-a="repeat">Do ${ROUND} more</button></div>${next ? `<p class="hint">If you retire it, "${esc(next.title)}" comes in.</p>` : ''}`
    : `<button class="btn go" data-a="start">Start, 5 minutes</button><p class="hint">${c.tempo ? `Sets up ${esc(b.chordsText.split(' ').join(' to '))} at ${cardBpm(c, p)} bpm.` : 'No tempo, take your time.'}</p>`;
  h += '</article>';
  if (other) h += `<button class="other" data-a="swap"><span><small>Your other card</small><b>${esc(other.title)}</b></span>${boxesHtml(progressOf(p, other.id).marks)}<em>Swap</em></button>`;
  const list = (ids: string[]) => `<ol>${ids.map((id) => `<li>${esc(cardById(id)!.title)}</li>`).join('')}</ol>`;
  if (p.queue.length) h += `<details class="later"><summary>Up next (${p.queue.length})</summary>${list(p.queue)}</details>`;
  if (p.retired.length) h += `<details class="later"><summary>Retired (${p.retired.length})</summary>${list(p.retired)}</details>`;
  return h;
}

export type RunMode = 'playing' | 'paused' | 'ask' | 'up';
/** The bar that stays on top while a card is running. */
export function runBarHtml(c: Card, mode: RunMode, clock: string): string {
  const asking = mode === 'ask' || mode === 'up';
  const head = mode === 'up' ? 'That\'s 5 minutes. Keep playing if you like.' : mode === 'ask' ? 'How did it go?' : c.title;
  const acts = asking
    ? `<button class="btn go" data-a="got">Got it</button><button class="btn go alt" data-a="notyet">Not yet</button>${mode === 'ask' ? '<button class="linkb" data-a="keep">Keep going</button>' : ''}<button class="linkb" data-a="drop">Don't count it</button>`
    : `<button class="btn" data-a="pause">${mode === 'paused' ? 'Resume' : 'Pause'}</button><button class="btn" data-a="finish">Finish</button>`;
  return `<h2 tabindex="-1" role="status">${esc(head)}</h2><span class="clock${mode === 'paused' ? ' off' : ''}" id="clock" role="timer" aria-label="Time left">${clock}</span><div class="acts">${acts}</div>`;
}
