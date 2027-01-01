import { Audio } from './audio';
import { boardFor, cardById, clockMoved, clockText, newSession, noteChange, pause, playedFrom, progressOf, record, repeat, restart, resume, retire, roundDone, sameSession, swap, timeUp, touch, type Mark, type NewChange, type Practice, type Session } from './cards';
import { LEVEL_TEXT, PRESETS } from './content';
import { $, esc } from './dom';
import { nextChange, parseChart, type Chord, type Level } from './music/chords';
import { guessKey } from './music/key';
import { shapeName, shapeOptions } from './music/shapes';
import { noteName, scalePcs, type Mode } from './music/theory';
import { handChain, type HandShape } from './music/voicing';
import { KEYS_INTRO, handsUi, tonesKeysSvg } from './render/keys';
import { neckSvg } from './render/neck';
import { beatsHtml, panelsHtml, songsHtml, stripHtml } from './render/panels';
import { boxOf, cardShapes, homeHtml, runBarHtml, runTextHtml, type RunMode } from './render/practice';
import { formulasHtml, positionUi, scalesSvg } from './render/scales';
import { diagramLabel, diagramSvg, optionsHtml, pickFor, shapeNotes, sheetHtml } from './render/shapes';
import type { View } from './render/view';
import { boardOf, loadCards, loadState, saveState, songId, STORAGE_KEY, type Board, type LabelMode, type Song, type State } from './state';
import { Sync, SYNC_TEXT, type SyncMode } from './sync';

const store = (() => { try { return window.localStorage; } catch { return null; } })();

export function startApp(): void {
  const S: State = loadState(store);
  let chords: Chord[] = [];
  let playing = false, beat = 0, due = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const audio = new Audio();

  const cur = () => (chords.length ? chords[S.idx % chords.length] : null);
  const nxt = () => nextChange(chords, S.idx).ch;
  const key = () => ({ tonic: S.tonic, mode: S.mode });
  const view = (): View => ({ S, chords, cur: cur(), next: nxt(), key: key(), scale: scalePcs(key()), playing, beat });

  let chainOf: Chord[] | null = null, chain: HandShape[] = [];
  const hands = () => { if (chainOf !== chords) { chainOf = chords; chain = handChain(chords); } return chain; };

  /** The player's own fretboard, put aside while a card uses the neck. Saving always writes this one. */
  let own: Board | null = null;
  /** The running card's fretboard, kept safe while synced settings are copied in. */
  let held: Board | null = null;
  const saved = (): State => (own ? { ...S, ...own } : S);
  /** Takes over card progress another tab of this browser saved since. */
  function adopt(p: Practice, u: State['unsynced']): boolean {
    if (p.updated <= S.practice.updated) return false;
    S.practice = p;
    S.unsynced = u;
    undo = null;
    return true;
  }
  /** The session this tab ended last, so saving removes that one and not a card running in another tab. */
  let ended: Session | null = null;
  /** On while several changes belong in one save, so another tab never sees half of them. */
  let holding = false;
  function persist() {
    if (holding) return;
    const there = loadCards(store);
    if (there) adopt(there.practice, there.unsynced);
    const other = there && !sameSession(there.session, ended) ? there.session : null;
    saveState(store, { ...saved(), session: S.session ?? other });
  }

  const sync = new Sync({
    state: () => S,
    saved,
    store,
    status: setSyncText,
    songs: () => { renderSongs(); persist(); },
    beforePrefs: () => { if (own) { held = boardOf(S); Object.assign(S, own); } },
    prefs: () => { if (held) { own = boardOf(S); Object.assign(S, held); held = null; } readBoard(); openDetails(); all(); },
    practice: () => { undo = null; persist(); if (screen === 'home') renderHome(); },
    practiceSaved: () => persist(),
  });

  function setSyncText(m: SyncMode) {
    const el = $('#syncInfo');
    el.className = 'sync' + (m === 'ok' ? ' ok' : m === 'slow' || m === 'err' ? ' warn' : '');
    el.querySelector('span')!.textContent = SYNC_TEXT[m];
    // The card screen only mentions sync when there is something to know.
    const quiet = m === 'ok' || m === 'local', hs = $('#homeSync');
    hs.className = 'sync homesync' + (m === 'loading' || quiet ? '' : ' warn');
    hs.hidden = quiet;
    hs.querySelector('span')!.textContent = quiet ? '' : SYNC_TEXT[m];
  }
  const save = () => { persist(); sync.schedulePrefs(); };
  /** Re-read the chart after the whole fretboard setup changed. */
  function readBoard() {
    $<HTMLTextAreaElement>('#prog').value = S.chordsText;
    chords = parseChart(S.chordsText);
    if (S.idx >= chords.length) S.idx = 0;
  }
  const openDetails = () => { $<HTMLDetailsElement>('#scl').open = S.scOpen; $<HTMLDetailsElement>('#sheet').open = S.sheetOpen; };

  /* ---------- render ---------- */

  function controls() {
    S.start = Math.max(0, Math.min(S.start, 15 - S.span + 1));
    document.querySelectorAll<HTMLButtonElement>('#lv button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.l! === S.level)));
    $('#lvd').textContent = LEVEL_TEXT[S.level];
    const st = $<HTMLInputElement>('#start');
    st.max = String(16 - S.span);
    st.value = String(S.start);
    $('#startVal').textContent = `${S.start} (frets ${S.start} to ${S.start + S.span - 1})`;
    $<HTMLSelectElement>('#tonic').value = String(S.tonic);
    $<HTMLSelectElement>('#mode').value = S.mode;
    $<HTMLSelectElement>('#span').value = String(S.span);
    $<HTMLSelectElement>('#labels').value = S.labels;
    $<HTMLInputElement>('#showNext').checked = S.showNext;
    $<HTMLInputElement>('#neckView').checked = S.neck;
    for (const k of ['bpm', 'bpb'] as const) { const el = $<HTMLInputElement>('#' + k); if (document.activeElement !== el) el.value = String(S[k]); }
    document.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((b) => b.setAttribute('aria-pressed', String(!!S.sc[b.dataset.sc as keyof State['sc']])));
    $<HTMLSelectElement>('#scRoot').value = S.scRoot;
    $<HTMLSelectElement>('#scLab').value = S.scLab;
    document.body.classList.toggle('focus', S.focus);
    const fb = $('#focus');
    fb.setAttribute('aria-pressed', String(S.focus));
    fb.textContent = S.focus ? 'Show all' : 'Focus';
    $<HTMLInputElement>('#click').checked = S.click;
    $<HTMLInputElement>('#pad').checked = S.pad;
    $<HTMLSelectElement>('#shDef').value = S.shapeDef;
    $<HTMLSelectElement>('#kmode').value = S.kmode;
    $('#parsed').textContent = `${chords.length} chord${chords.length === 1 ? '' : 's'} read · key of ${noteName(S.tonic, key())} ${S.mode}`;
    $('#play').textContent = playing ? 'Stop' : 'Play';
    renderSongs();
  }
  const renderSongs = () => { $('#songs').innerHTML = songsHtml(S.songs); };

  function beats() {
    const b = beatsHtml(view());
    $('#beats').innerHTML = b.dots;
    $('#left').textContent = b.left;
  }
  function now() {
    const c = cur(), n = nxt();
    $('#cur').textContent = c ? c.name : 'No chords';
    $('#nxt').textContent = chords.length > 1 && n ? n.name : 'none';
    beats();
  }

  const neck = $<SVGSVGElement>('#neck'), ks = $<SVGSVGElement>('#keysvg'), ss = $<SVGSVGElement>('#scsvg');
  function drawNeck() { const W = neck.clientWidth, H = neck.clientHeight; if (W && H) neck.innerHTML = neckSvg(view(), W, H); }
  function drawScales() { const W = ss.clientWidth, H = ss.clientHeight; if (W && H) ss.innerHTML = scalesSvg(view(), W, H); }
  function drawKeys() {
    $('#kp').textContent = KEYS_INTRO[S.kmode];
    const W = ks.clientWidth, H = ks.clientHeight;
    if (!W || !H) return;
    if (S.kmode === 'tones') {
      $('#khint').textContent = '';
      ks.setAttribute('aria-label', 'Two-octave keyboard showing the same chord tones');
      ks.innerHTML = tonesKeysSvg(view(), W, H);
      return;
    }
    if (!chords.length) { ks.innerHTML = ''; $('#khint').textContent = ''; return; }
    const L = chords.length, ix = S.idx % L, c = hands();
    const r = handsUi(view(), c[ix], L > 1 ? c[(ix - 1 + L) % L] : null, W, H);
    ks.innerHTML = r.svg;
    $('#khint').textContent = r.text;
    ks.setAttribute('aria-label', `Keyboard hand shape for ${c[ix].ch.name}. ${r.text}`);
  }
  function scaleRef() {
    const v = view();
    $('#frm').innerHTML = formulasHtml(v);
    const p = positionUi(v);
    $('#posb').innerHTML = p.buttons;
    $('#posInfo').textContent = p.info;
  }
  function panels() {
    const p = panelsHtml(view());
    $('#land').innerHTML = p.land;
    $('#moves').innerHTML = p.moves;
    $('#mvh').textContent = p.heading;
  }
  function strip() {
    const s = stripHtml(view()), el = $('#strip');
    el.innerHTML = s.html;
    const a = el.children[s.active] as HTMLElement | undefined;
    if (a) el.scrollLeft = a.offsetLeft - el.clientWidth / 2 + a.offsetWidth / 2;
    $('#stripn').textContent = s.caption;
  }
  function shapes() {
    const c = cur();
    $('#shp').style.display = c ? '' : 'none';
    if (!c) { $('#sheetGrid').innerHTML = '<p class="empty">Add some chords first.</p>'; return; }
    const os = shapeOptions(c), dg = $<SVGSVGElement>('#dg0');
    $('#shName').textContent = c.name;
    if (!os.length) {
      dg.innerHTML = '';
      $('#shForm').textContent = 'no shape for this chord yet';
      $('#shOpts').innerHTML = '';
      $('#shNote').textContent = '';
    } else {
      const i = pickFor(S, c, os), o = os[i];
      dg.innerHTML = diagramSvg(o, c);
      dg.setAttribute('aria-label', diagramLabel(o, c));
      $('#shForm').textContent = `${shapeName(o)} · ${i + 1} of ${os.length}`;
      $('#shOpts').innerHTML = optionsHtml(S, os, i);
      $('#shNote').textContent = shapeNotes(c, o);
    }
    $('#shReset').hidden = !S.shapes[c.name];
    const n = chords.length > 1 ? nxt() : null, nos = n ? shapeOptions(n) : [], d1 = $<SVGSVGElement>('#dg1');
    $('.shnext').style.visibility = nos.length ? '' : 'hidden';
    if (n && nos.length) {
      const o = nos[pickFor(S, n, nos)];
      d1.innerHTML = diagramSvg(o, n);
      d1.setAttribute('aria-label', 'Next: ' + diagramLabel(o, n));
      $('#shNextL').textContent = `next ${n.name}`;
    }
    if ($<HTMLDetailsElement>('#sheet').open) sheet();
  }
  const sheet = () => { $('#sheetGrid').innerHTML = sheetHtml(S, chords, cur()); };

  /** Redraw everything and persist. Cheap enough to run on every change. */
  function all() { controls(); now(); drawNeck(); drawKeys(); drawScales(); scaleRef(); panels(); strip(); shapes(); save(); }

  new ResizeObserver(drawNeck).observe(neck);
  new ResizeObserver(drawKeys).observe(ks);
  new ResizeObserver(drawScales).observe(ss);

  /* ---------- transport ---------- */

  function step() {
    if (!playing) return;
    if (beat === 0 && S.pad) audio.pad(cur(), (S.bpb * 60) / S.bpm);
    if (S.click) audio.click(beat === 0);
    beats();
    // After a sleeping tab, carry on from here instead of playing every missed beat at once.
    if (performance.now() - due > 60000 / S.bpm) due = performance.now();
    due += 60000 / S.bpm;
    timer = setTimeout(() => {
      beat++;
      if (beat >= S.bpb) { beat = 0; S.idx = (S.idx + 1) % chords.length; all(); }
      step();
    }, Math.max(0, due - performance.now()));
  }
  function toggle() {
    if (playing) { playing = false; clearTimeout(timer); beat = 0; all(); return; }
    if (!chords.length) return;
    audio.wake();
    playing = true;
    beat = 0;
    due = performance.now();
    controls();
    step();
  }
  function go(d: number) {
    if (!chords.length) return;
    S.idx = (S.idx + d + chords.length) % chords.length;
    beat = 0;
    if (playing) { clearTimeout(timer); due = performance.now(); }
    all();
    if (playing) step();
    else if (S.pad) { audio.wake(); audio.pad(cur(), 1.6); }
  }

  /* ---------- practice cards ---------- */

  type Screen = 'home' | 'run' | 'board';
  let screen: Screen = 'home';
  let asking = false, chimed = false, flash = '', undo: { was: Practice; id: string } | null = null;
  let ticker: ReturnType<typeof setInterval> | undefined;
  const home = $('#home'), bar = $('#runbar');

  function show(s: Screen) {
    screen = s;
    document.body.dataset.screen = s;
    window.scrollTo(0, 0);
  }
  /** Redraws the card screen and keeps the keyboard where it was. */
  function renderHome() {
    const a = home.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.a : undefined;
    home.innerHTML = homeHtml(S.practice, flash, !!undo);
    if (a) home.querySelector<HTMLElement>(`[data-a="${a}"]`)?.focus({ preventScroll: true });
  }
  /** For screen readers: this element is always there, so new text in it is read out. */
  const say = (t: string) => { $('#say').textContent = t; };
  /** Opens the card screen. Focus goes to the title so keys and screen readers follow. */
  function goHome(msg = '') {
    if (playing) toggle();
    flash = msg;
    if (!msg) undo = null;
    show('home');
    renderHome();
    say(msg);
    home.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }
  /** Saves a change to the deck, and remembers it until the synced copy has it. undoId keeps the old version for one undo of that card. */
  function change(next: (p: Practice) => Practice, c: NewChange, undoId = '') {
    const there = loadCards(store);
    if (there) adopt(there.practice, there.unsynced);
    const was = S.practice;
    S.practice = touch(next(was), Date.now());
    S.unsynced = noteChange(S.unsynced, was.updated, S.practice.updated, c);
    undo = undoId ? { was, id: undoId } : null;
    persist();
    sync.savePractice();
  }

  /* Buttons change place when the screen changes. The second tap of a double tap must not press whatever is there now. */
  const TAP_MS = 600, TAP_PX = 40;
  let tapped: { x: number; y: number; t: number } | null = null, turned = -Infinity;
  const noteTap = (e: MouseEvent) => { if (e.detail) tapped = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  document.addEventListener('click', (e) => {
    if (!tapped || !e.detail || performance.now() - tapped.t > TAP_MS || Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) > TAP_PX) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  const runMode = (): RunMode => (timeUp(S.session!, Date.now()) ? 'up' : asking ? 'ask' : S.session!.since === null ? 'paused' : 'playing');
  let shownMode: RunMode | null = null;
  function renderRun() {
    const c = S.session && cardById(S.session.card);
    if (!c) return;
    const m = runMode(), t = clockText(S.session!, Date.now());
    if (m !== shownMode) {
      const inBar = bar.contains(document.activeElement);
      if (m === 'up' && shownMode) { turned = performance.now(); say('That\'s 5 minutes. Keep playing if you like.'); }
      shownMode = m;
      bar.innerHTML = runBarHtml(c, m, t);
      if (inBar) bar.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    }
    else if ($('#clock').textContent !== t) $('#clock').textContent = t;
  }
  /** Keeps the timer right when the device's clock is set back while a card runs. */
  let wall = Date.now(), steady = performance.now();
  function checkClock() {
    const w = Date.now(), p = performance.now(), back = p - steady - (w - wall);
    wall = w;
    steady = p;
    if (back > 1000 && S.session) { S.session = clockMoved(S.session, back); persist(); }
  }
  function tick() {
    checkClock();
    if (!S.session) return;
    if (!chimed && timeUp(S.session, Date.now())) { chimed = true; audio.chime(); }
    renderRun();
  }

  /** Phones dim after a minute without touches, so ask to stay awake while a card runs. Not every browser allows it. */
  interface Lock { release(): Promise<void> }
  let lock: Lock | null = null;
  async function stayAwake(onNow: boolean) {
    try {
      if (!onNow) { const l = lock; lock = null; await l?.release(); return; }
      const wl = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<Lock> } }).wakeLock;
      const l = (await wl?.request('screen')) ?? null;
      const old = lock;
      lock = S.session ? l : null;
      await (S.session ? old : l)?.release();
    } catch { lock = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    sync.retryPractice();
    if (S.session) { tick(); void stayAwake(true); }
  });
  window.addEventListener('online', () => sync.retryPractice());

  /** Puts the player's fretboard aside and loads the running card's setup, with anything changed since it started. */
  function borrowNeck() {
    const s = S.session!;
    own = boardOf(S);
    Object.assign(S, boardFor(cardById(s.card)!, S.practice), { bpm: s.bpm ?? boardFor(cardById(s.card)!, S.practice).bpm, click: s.click ?? S.click, pad: s.pad ?? S.pad });
  }
  /** Remembers a change to the running card's sound or tempo, so a reload keeps it. */
  function keep(c: Pick<Session, 'bpm' | 'click' | 'pad'>) { if (S.session) S.session = { ...S.session, ...c }; }
  const runText = () => { $('#runtext').innerHTML = runTextHtml(cardById(S.session!.card)!, { start: S.start, span: S.span }); };

  /** Browsers block sound until the page is touched, for example after a reload. Any touch will do, and the page says so. */
  const quiet = $('#quiet');
  const showQuiet = () => { quiet.hidden = !S.session || audio.ready; };
  audio.onchange = showQuiet;
  const wakeSound = () => { if (S.session && !audio.ready) audio.wake(); };
  for (const ev of ['pointerup', 'keydown'] as const) document.addEventListener(ev, wakeSound);

  /** Shows S.session, either just started or found after a reload. */
  function openRun() {
    checkClock();
    borrowNeck();
    readBoard();
    asking = false;
    chimed = timeUp(S.session!, Date.now());
    shownMode = null;
    runText();
    show('run');
    renderRun();
    all();
    clearInterval(ticker);
    ticker = setInterval(tick, 250);
    void stayAwake(true);
    setTimeout(showQuiet, 300);
    bar.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }
  /** Gives the neck back to the player's own fretboard. */
  function closeRun() {
    holding = true;
    if (playing) toggle();
    clearInterval(ticker);
    ended = S.session;
    S.session = null;
    void stayAwake(false);
    if (own) Object.assign(S, own);
    own = null;
    readBoard();
    all();
    holding = false;
  }
  /** Ends the running card and fills a box, unless the session doesn't count. */
  function endRun(m: Mark | null) {
    if (!S.session) return;
    // A tempo still being typed belongs to the card, not to the player's own fretboard.
    (document.activeElement as HTMLElement | null)?.blur?.();
    const id = S.session.card, bpm = S.bpm, when = playedFrom(S.session, Date.now());
    closeRun();
    if (!m) { undo = null; persist(); goHome(); return; }
    change((p) => record(p, id, m, bpm, when), { t: 'record', id, m, bpm, ...when }, id);
    const counted = progressOf(S.practice, id).marks !== progressOf(undo!.was, id).marks;
    if (!counted) undo = null;
    goHome(S.practice.retired.includes(id) ? 'You retired this card on another device.' : !counted ? 'Already counted on another device.' : roundDone(S.practice, id) ? 'That counts. All three boxes are full.' : 'That counts.');
  }

  /** Another tab of this browser saved something: follow its card progress and its timer. */
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    const there = loadCards(store);
    if (!there) return;
    const news = adopt(there.practice, there.unsynced);
    if (S.session && !sameSession(S.session, there.session)) { closeRun(); goHome('This card was closed in another tab.'); return; }
    if (S.session && there.session) {
      S.session = there.session;
      if (S.session.since !== null) asking = false;
      if (S.session.bpm) S.bpm = S.session.bpm;
      controls();
      renderRun();
    } else if (news && screen === 'home') { flash = ''; renderHome(); }
  });

  home.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLElement>('[data-a]')?.dataset.a, id = S.practice.active[0];
    if (!a) return;
    noteTap(e);
    if (a === 'board') { undo = null; show('board'); all(); $('.head h1').focus({ preventScroll: true }); }
    else if (a === 'start' && id) { audio.wake(); undo = null; S.session = newSession(id, Date.now()); openRun(); }
    else if (a === 'swap') { change(swap, { t: 'front', id: S.practice.active[1] }); goHome(); }
    else if (a === 'retire' && id) { change((p) => retire(p, id), { t: 'retire', id }, id); goHome('Card retired.'); }
    else if (a === 'repeat' && id) { change((p) => repeat(p, id), { t: 'repeat', id }, id); goHome('Three fresh boxes.'); }
    else if (a === 'restart') { change(restart, { t: 'restart' }); goHome(); }
    else if (a === 'undo' && undo) {
      const u = undo;
      change(() => u.was, { t: 'undo', id: u.id, had: progressOf(S.practice, u.id).marks, to: progressOf(u.was, u.id) });
      goHome('Undone.');
    }
  });
  bar.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLElement>('[data-a]')?.dataset.a, s = S.session;
    if (!a || !s) return;
    // The timer just ran out and swapped the buttons under the finger.
    if (performance.now() - turned < TAP_MS) return;
    noteTap(e);
    audio.wake();
    if (a === 'got') return endRun('g');
    if (a === 'notyet') return endRun('n');
    if (a === 'drop') return endRun(null);
    if (a === 'pause') S.session = s.since === null ? resume(s, Date.now()) : pause(s, Date.now());
    if (a === 'finish') { S.session = pause(s, Date.now()); asking = true; }
    if (a === 'keep') { S.session = resume(s, Date.now()); asking = false; }
    persist();
    renderRun();
    bar.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  });

  $('#runtext').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-box]');
    if (!b || !S.session) return;
    const { o } = cardShapes(cardById(S.session.card)!)[+b.dataset.box!];
    Object.assign(S, boxOf(o));
    all();
    for (const x of document.querySelectorAll('#runtext [data-box]')) x.setAttribute('aria-pressed', String(x === b));
  });

  /* ---------- controls ---------- */

  function setProg(t: string) {
    S.chordsText = t;
    chords = parseChart(t);
    if (S.idx >= chords.length) S.idx = 0;
    if (!chords.length && playing) toggle();
    all();
  }
  /** Box that starts just below the root on the low E string. */
  function suggestBox() { let f = (S.tonic - 4 + 12) % 12; if (f < 2) f += 12; S.start = Math.max(0, Math.min(f - 1, 16 - S.span)); }
  function shapeStep(d: number) {
    const c = cur();
    if (!c) return;
    const os = shapeOptions(c);
    if (!os.length) return;
    const j = (pickFor(S, c, os) + d + os.length) % os.length;
    S.shapes = { ...S.shapes, [c.name]: os[j].key };
    all();
  }
  const on = <K extends keyof HTMLElementEventMap>(sel: string, ev: K, fn: (e: HTMLElementEventMap[K]) => void) => $(sel).addEventListener(ev, fn);
  const btn = (e: Event, sel = 'button') => (e.target as Element).closest<HTMLButtonElement>(sel);
  const val = (e: Event) => (e.target as HTMLInputElement).value;

  $('#preset').innerHTML = '<option value="">Pick a progression…</option>' + PRESETS.map((p, i) => `<option value="${i}">${esc(p[0])}</option>`).join('');
  on('#preset', 'change', (e) => {
    const p = PRESETS[+val(e)];
    if (!p) return;
    $<HTMLTextAreaElement>('#prog').value = p[1];
    S.tonic = p[2]; S.mode = p[3]; S.idx = 0;
    suggestBox();
    setProg(p[1]);
    (e.target as HTMLSelectElement).value = '';
  });
  let deb: ReturnType<typeof setTimeout> | undefined;
  on('#prog', 'input', (e) => { clearTimeout(deb); const t = val(e); deb = setTimeout(() => setProg(t), 200); });
  on('#lv', 'click', (e) => { const b = btn(e); if (b) { S.level = +b.dataset.l! as Level; all(); } });
  on('#focus', 'click', () => { S.focus = !S.focus; all(); });
  on('#toCards', 'click', () => goHome());
  on('#strip', 'click', (e) => { const b = btn(e); if (b) { S.idx = +b.dataset.i!; go(0); } });
  on('#prev', 'click', () => go(-1));
  on('#next', 'click', () => go(1));
  on('#play', 'click', toggle);
  on('#tonic', 'change', (e) => { S.tonic = +val(e); all(); });
  on('#mode', 'change', (e) => { S.mode = val(e) as Mode; all(); });
  on('#guess', 'click', () => { const k = guessKey(S.chordsText, chords); if (k) { S.tonic = k.tonic; S.mode = k.mode; all(); } });
  on('#start', 'input', (e) => { S.start = +val(e); all(); });
  on('#span', 'change', (e) => { S.span = +val(e); all(); });
  on('#labels', 'change', (e) => { S.labels = val(e) as LabelMode; all(); });
  on('#suggest', 'click', () => { suggestBox(); all(); });
  on('#shuffle', 'click', () => { let s; do { s = Math.floor(Math.random() * (16 - S.span + 1)); } while (s === S.start); S.start = s; all(); });
  on('#showNext', 'change', (e) => { S.showNext = (e.target as HTMLInputElement).checked; all(); });
  on('#neckView', 'change', (e) => { S.neck = (e.target as HTMLInputElement).checked; all(); });

  const NUM = { bpm: [30, 240], bpb: [1, 16] } as const;
  function setNum(k: 'bpm' | 'bpb', n: number) {
    const [lo, hi] = NUM[k];
    n = Math.max(lo, Math.min(hi, Math.round(n)));
    if (S[k] === n) return;
    S[k] = n;
    if (k === 'bpm') keep({ bpm: n });
    if (k === 'bpb' && beat >= n) beat = 0;
    beats();
    save();
  }
  for (const k of ['bpm', 'bpb'] as const) {
    const el = $<HTMLInputElement>('#' + k);
    el.addEventListener('input', () => { const v = el.value.trim(), n = +v, [lo, hi] = NUM[k]; if (v !== '' && Number.isFinite(n) && n >= lo && n <= hi) setNum(k, n); });
    el.addEventListener('change', () => { const n = +el.value; if (el.value.trim() !== '' && Number.isFinite(n)) setNum(k, n); el.value = String(S[k]); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
  }
  document.querySelectorAll<HTMLButtonElement>('.stp button').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k as 'bpm' | 'bpb';
    setNum(k, S[k] + +b.dataset.d!);
    $<HTMLInputElement>('#' + k).value = String(S[k]);
  }));
  on('#click', 'change', (e) => { S.click = (e.target as HTMLInputElement).checked; keep({ click: S.click }); save(); });
  on('#pad', 'change', (e) => { S.pad = (e.target as HTMLInputElement).checked; keep({ pad: S.pad }); save(); });

  on('#save', 'click', () => {
    const nameEl = $<HTMLInputElement>('#songName');
    const name = nameEl.value.trim() || (chords.length ? chords.slice(0, 4).map((c) => c.name).join(' ') : '');
    if (!name) return;
    const old = S.songs.find((s) => s.name === name), id = old?.id || songId(name);
    const names = new Set(chords.map((c) => c.name)), shp: Record<string, string> = {};
    for (const [k, v] of Object.entries(S.shapes)) if (names.has(k)) shp[k] = v;
    const rec: Song = { id, name, chords: S.chordsText, tonic: S.tonic, mode: S.mode, start: S.start, span: S.span, bpb: S.bpb, bpm: S.bpm, notes: old?.notes || '', shapes: shp };
    nameEl.value = '';
    if (sync.saveSong(rec)) return;
    const i = S.songs.findIndex((s) => s.name === name);
    if (i >= 0) S.songs[i] = rec; else S.songs.push(rec);
    all();
  });
  on('#songs', 'click', (e) => {
    const b = btn(e);
    if (!b) return;
    if (b.dataset.del !== undefined) {
      const sg = S.songs[+b.dataset.del];
      if (!sg) return;
      if (sync.deleteSong(sg)) return;
      S.songs.splice(+b.dataset.del, 1);
      all();
      return;
    }
    const s = S.songs[+b.dataset.load!];
    if (!s) return;
    Object.assign(S, { tonic: s.tonic, mode: s.mode, start: s.start, span: s.span, bpb: s.bpb, idx: 0, shapes: { ...(s.shapes || {}) } });
    if (s.bpm) S.bpm = s.bpm;
    $<HTMLTextAreaElement>('#prog').value = s.chords;
    $<HTMLInputElement>('#songName').value = s.name;
    setProg(s.chords);
  });

  document.addEventListener('keydown', (e) => {
    if (screen === 'home') return;
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test((e.target as Element).tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (/^[1-5]$/.test(e.key)) { S.level = +e.key as Level; all(); }
    else if (e.key === 'f' || e.key === 'F') { S.focus = !S.focus; all(); }
    else if (screen === 'run') return; // the shape picker is hidden, so its keys rest too
    else if (e.key === ']') { e.preventDefault(); shapeStep(1); }
    else if (e.key === '[') { e.preventDefault(); shapeStep(-1); }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sc as keyof State['sc'];
    S.sc = { ...S.sc, [k]: !S.sc[k] };
    all();
  }));
  on('#posb', 'click', (e) => { const b = btn(e); if (b) { S.pos = +b.dataset.p!; all(); } });
  on('#scRoot', 'change', (e) => { S.scRoot = val(e) as State['scRoot']; all(); });
  on('#scLab', 'change', (e) => { S.scLab = val(e) as LabelMode; all(); });

  on('#shOpts', 'click', (e) => {
    const b = btn(e);
    if (!b) return;
    if (b.dataset.sh) { shapeStep(+b.dataset.sh); return; }
    const c = cur();
    if (!c) return;
    const o = shapeOptions(c)[+b.dataset.shi!];
    if (!o) return;
    S.shapes = { ...S.shapes, [c.name]: o.key };
    all();
  });
  on('#shDef', 'change', (e) => { S.shapeDef = val(e) as State['shapeDef']; all(); });
  on('#shReset', 'click', () => { const c = cur(); if (!c) return; const s = { ...S.shapes }; delete s[c.name]; S.shapes = s; all(); });
  on('#kmode', 'change', (e) => { S.kmode = val(e) as State['kmode']; all(); });
  on('#sheet', 'toggle', (e) => { S.sheetOpen = (e.target as HTMLDetailsElement).open; save(); if (S.sheetOpen) sheet(); });
  on('#sheetGrid', 'click', (e) => { const b = btn(e, 'button[data-go]'); if (b) { S.idx = +b.dataset.go!; go(0); } });
  openDetails();
  on('#scl', 'toggle', (e) => { S.scOpen = (e.target as HTMLDetailsElement).open; save(); if (S.scOpen) drawScales(); });

  readBoard();
  if (S.session) openRun();
  else { all(); show('home'); renderHome(); }
  void sync.start();
}

