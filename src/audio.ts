import type { Chord } from './music/chords';

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Metronome click and a soft chord pad, both made with Web Audio. */
export class Audio {
  private ctx: AudioContext | null = null;
  /** Called when the browser turns sound on or off. */
  onchange: () => void = () => {};

  /** Must run from a user gesture the first time. */
  wake(): void {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
        this.ctx.onstatechange = () => this.onchange();
      }
      void this.ctx.resume();
    } catch { this.ctx = null; }
  }

  click(accent: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = accent ? 1600 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.2 : 0.12, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  /** False until the browser lets the page make sound, for example right after a reload. */
  get ready(): boolean { return this.ctx?.state === 'running'; }

  /** Two soft notes: the card's time is up. */
  chime(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'running') { this.ring(ctx); return; }
    // Waking up can take a moment, for example after the phone was locked. A chime long after the fact would only confuse.
    const t = performance.now();
    ctx.resume().then(() => { if (performance.now() - t < 3000) this.ring(ctx); }, () => {});
  }
  private ring(ctx: AudioContext): void {
    [76, 83].forEach((m, i) => {
      const t = ctx.currentTime + i * 0.28, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = mtof(m);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.45);
    });
  }

  /** Bass root plus the chord tones around E3, held for dur seconds. */
  pad(ch: Chord | null, dur: number): void {
    const ctx = this.ctx;
    if (!ctx || !ch) return;
    const t = ctx.currentTime, out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.16, t + 0.08);
    out.gain.setValueAtTime(0.16, t + Math.max(0.1, dur - 0.15));
    out.gain.linearRampToValueAtTime(0.0001, t + dur);
    lp.connect(out).connect(ctx.destination);
    const notes = [36 + ch.root].concat(ch.ivs.map((iv) => 52 + ((ch.root + iv - 4 + 24) % 12)));
    for (const m of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = mtof(m);
      g.gain.value = 1 / notes.length;
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}
