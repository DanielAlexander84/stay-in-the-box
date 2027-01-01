import { Audio } from './audio';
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
import { formulasHtml, positionUi, scalesSvg } from './render/scales';
import { diagramLabel, diagramSvg, optionsHtml, pickFor, shapeNotes, sheetHtml } from './render/shapes';
import type { View } from './render/view';
import { loadState, saveState, songId, type LabelMode, type Song, type State } from './state';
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

  const sync = new Sync({
    state: () => S,
    store,
    status: setSyncText,
    songs: () => { renderSongs(); saveState(store, S); },
    prefs: () => { $<HTMLTextAreaElement>('#prog').value = S.chordsText; openDetails(); chords = parseChart(S.chordsText); if (S.idx >= chords.length) S.idx = 0; all(); },
  });

  function setSyncText(m: SyncMode) {
    const el = $('#syncInfo');
    el.className = 'sync' + (m === 'ok' ? ' ok' : m === 'slow' || m === 'err' ? ' warn' : '');
    el.querySelector('span')!.textContent = SYNC_TEXT[m];
  }
  const save = () => { saveState(store, S); sync.schedulePrefs(); };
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
  on('#click', 'change', (e) => { S.click = (e.target as HTMLInputElement).checked; save(); });
  on('#pad', 'change', (e) => { S.pad = (e.target as HTMLInputElement).checked; save(); });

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
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test((e.target as Element).tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (/^[1-5]$/.test(e.key)) { S.level = +e.key as Level; all(); }
    else if (e.key === 'f' || e.key === 'F') { S.focus = !S.focus; all(); }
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

  $<HTMLTextAreaElement>('#prog').value = S.chordsText;
  chords = parseChart(S.chordsText);
  if (S.idx >= chords.length) S.idx = 0;
  all();
  void sync.start();
}

