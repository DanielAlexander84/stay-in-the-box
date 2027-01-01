import { acknowledge, cleanPractice, inSync, practiceDoc, reconcile } from './cards';
import { applyPrefs, cleanSong, MIGRATED_KEY, prefsBody, songDoc, songId, type Song, type State } from './state';

/** The slice of the claude.ai artifact database API this app uses. */
export interface DocSnap { exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
export interface QuerySnap { docs: { id: string; data(): Record<string, unknown> | undefined }[]; metadata: { fromCache: boolean } }
export interface DocRef {
  set(d: Record<string, unknown>): Promise<unknown>;
  delete(): Promise<unknown>;
  onSnapshot(cb: (s: DocSnap) => void, err?: (e: unknown) => void): unknown;
}
export interface CollectionRef {
  doc(id: string): DocRef;
  onSnapshot(cb: (s: QuerySnap) => void, err?: (e: unknown) => void): unknown;
}
export interface Db { collection(name: string): CollectionRef; doc(path: string): DocRef }

declare global {
  interface Window { claude?: { use(name: 'db'): Promise<Db> } }
}

export type SyncMode = 'local' | 'loading' | 'slow' | 'ok' | 'cards' | 'err';
export const SYNC_TEXT: Record<SyncMode, string> = {
  local: 'Saved in this browser only.',
  loading: 'Connecting to sync…',
  slow: 'Sync is slow to answer. Showing what this browser has.',
  ok: 'Songs, cards and settings sync to your claude.ai account.',
  cards: 'Cards are not syncing right now. They are saved in this browser.',
  err: 'Sync is unavailable. Saving in this browser only.',
};

interface Hooks {
  state: () => State;
  /** The state to save, when that differs from what's on screen (a running card borrows the fretboard). */
  saved?: () => State;
  status: (m: SyncMode) => void;
  /** Songs arrived from the db. */
  songs: () => void;
  /** Settings are about to be copied into the state. */
  beforePrefs?: () => void;
  /** Settings arrived from the db on first load. */
  prefs: () => void;
  /** Newer card progress arrived from another device. */
  practice?: () => void;
  /** The db has this browser's card changes now. */
  practiceSaved?: () => void;
  store: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/**
 * Keeps songs (one doc each in "songs"), settings ("prefs/main") and card progress ("prefs/practice") in the artifact db,
 * private to the owner. Card progress has its own live doc so an old tab can't overwrite boxes filled on another device.
 * The newest copy wins. Changes made before the db answered, or that failed to save, are made again on top of it.
 * Without a db (opened outside claude.ai, or offline) everything stays in localStorage.
 */
export class Sync {
  db: Db | null = null;
  mode: SyncMode = 'local';
  private prefsFirm = false;
  private practiceFirm = false;
  /** What to show while cards don't sync although songs do: the last save failed, or the db won't let us listen. */
  private cardsDown: 'err' | 'cards' | null = null;
  private cardsWriting = false;
  private cardsAgain = false;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private lastPrefs = '';
  private prefTimer: ReturnType<typeof setTimeout> | undefined;
  private writing = false;
  private again = false;
  private localSongs: Song[];

  constructor(private h: Hooks, private debounceMs = 1500, private slowMs = 10000, private retryMs = [5000, 15000, 60000]) {
    this.localSongs = h.state().songs.slice();
  }

  private setMode(m: SyncMode) { this.mode = (m === 'ok' && this.cardsDown) || m; this.h.status(this.mode); }
  private setCards(down: 'err' | 'cards' | null) {
    const was = this.cardsDown;
    this.cardsDown = down;
    if (down !== was && (this.mode === 'ok' || this.mode === was)) this.setMode('ok');
  }

  async start(): Promise<void> {
    let db: Db | null = null;
    if (window.claude?.use) this.setMode('loading');
    try { db = window.claude?.use ? await window.claude.use('db') : null; } catch { db = null; }
    if (!db) { this.setMode('local'); return; }
    this.db = db;
    const tmr = setTimeout(() => { if (this.mode === 'loading') this.setMode('slow'); }, this.slowMs);
    let songsFirm = false;
    db.collection('songs').onSnapshot((snap) => {
      const S = this.h.state();
      S.songs = snap.docs.map((d) => cleanSong(d.id, d.data() || {})).sort((a, b) => a.name.localeCompare(b.name));
      if (!snap.metadata.fromCache && !songsFirm) {
        songsFirm = true;
        clearTimeout(tmr);
        this.setMode('ok');
        void this.migrate(snap);
      }
      this.h.songs();
    }, () => { clearTimeout(tmr); this.db = null; this.setMode('err'); });
    db.doc('prefs/main').onSnapshot((snap) => {
      if (snap.metadata.fromCache || this.prefsFirm) return;
      this.prefsFirm = true;
      if (snap.exists) {
        const S = this.h.state();
        this.h.beforePrefs?.();
        applyPrefs(S, snap.data() || {});
        this.lastPrefs = JSON.stringify(prefsBody(S));
        this.h.prefs();
      } else void this.flush();
    }, () => {});
    db.doc('prefs/practice').onSnapshot((snap) => {
      if (snap.metadata.fromCache) return;
      const S = this.h.state(), first = !this.practiceFirm;
      this.practiceFirm = true;
      // Progress made before sync connected goes up once. Later changes are saved as they happen.
      if (!snap.exists) { if (first && S.practice.updated > 0) this.savePractice(); return; }
      const before = S.practice, m = reconcile(before, S.unsynced, cleanPractice(snap.data()), Date.now());
      S.practice = m.practice;
      S.unsynced = m.unsynced;
      if (m.practice !== before) this.h.practice?.(); else this.h.practiceSaved?.();
      if (m.save && (first || m.practice !== before)) this.savePractice();
    }, () => this.setCards('cards'));
  }

  /** Called after every local change; writes settings once they stop changing. */
  schedulePrefs(): void {
    if (!this.db || !this.prefsFirm) return;
    clearTimeout(this.prefTimer);
    this.prefTimer = setTimeout(() => void this.flush(), this.debounceMs);
  }

  async flush(): Promise<void> {
    if (!this.db) return;
    const body = prefsBody((this.h.saved ?? this.h.state)());
    const js = JSON.stringify(body);
    if (js === this.lastPrefs) return;
    if (this.writing) { this.again = true; return; }
    this.writing = true;
    try {
      await this.db.doc('prefs/main').set({ ...body, updated: Date.now() });
      this.lastPrefs = js;
    } catch (e) {
      if (!(e && (e as { code?: string }).code === 'unavailable')) this.setMode('err');
    }
    this.writing = false;
    if (this.again) { this.again = false; void this.flush(); }
  }

  savePractice(): void {
    if (!this.db || !this.practiceFirm) return;
    clearTimeout(this.retryTimer);
    if (this.cardsWriting) { this.cardsAgain = true; return; }
    this.cardsWriting = true;
    const { practice } = this.h.state();
    this.db.doc('prefs/practice').set(practiceDoc(practice)).then(() => {
      const S = this.h.state();
      S.unsynced = S.practice.updated === practice.updated ? inSync() : acknowledge(S.unsynced, practice.updated);
      this.retries = 0;
      this.setCards(null);
      this.h.practiceSaved?.();
    }, () => {
      this.setCards('err');
      // Try again a few times. After that the next change, or coming back to the page, tries again.
      const wait = this.retryMs[this.retries++];
      if (wait !== undefined) this.retryTimer = setTimeout(() => this.savePractice(), wait);
    }).then(() => {
      this.cardsWriting = false;
      if (this.cardsAgain) { this.cardsAgain = false; this.savePractice(); }
    });
  }
  /** Back online or back on the page: send card changes that didn't make it. */
  retryPractice(): void { if (this.cardsDown && this.h.state().unsynced.base !== null) { this.retries = 0; this.savePractice(); } }

  saveSong(s: Song): boolean {
    if (!this.db) return false;
    this.db.collection('songs').doc(s.id).set(songDoc(s)).catch(() => this.setMode('err'));
    return true;
  }

  deleteSong(s: Song): boolean {
    if (!this.db || !s.id) return false;
    this.db.collection('songs').doc(s.id).delete().catch(() => this.setMode('err'));
    return true;
  }

  /** One time: copy songs saved before sync existed into the db, without overwriting. */
  private async migrate(snap: QuerySnap): Promise<void> {
    const st = this.h.store;
    try { if (!st || st.getItem(MIGRATED_KEY)) return; } catch { return; }
    const have = new Set(snap.docs.map((d) => d.id));
    const names = new Set(snap.docs.map((d) => String(d.data()?.name ?? '')));
    for (const ls of this.localSongs) {
      const id = songId(ls.name);
      if (!ls.name || have.has(id) || names.has(ls.name)) continue;
      try { await this.db!.collection('songs').doc(id).set(songDoc(cleanSong(id, ls as unknown as Record<string, unknown>))); } catch { return; }
    }
    try { st.setItem(MIGRATED_KEY, '1'); } catch { /* ignore */ }
  }
}
