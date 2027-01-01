// In-browser stand-in for the claude.ai artifact db (window.claude.use('db')). Load with page.addInitScript.
// Everything lives in window.__db so tests can inspect writes. Never touches real data.
(() => {
  const state = { songs: new Map(), prefs: undefined, practice: undefined, writes: [], listeners: [] };
  const seed = window.__dbSeed || {};
  for (const [id, d] of Object.entries(seed.songs || {})) state.songs.set(id, d);
  state.prefs = seed.prefs;
  state.practice = seed.practice;
  const practiceListeners = [];
  const emitPractice = () => practiceListeners.forEach((cb) => cb({ exists: !!state.practice, data: () => state.practice, metadata: { fromCache: false } }));
  // Tests call this to play the part of another device.
  state.pushPractice = (d) => { state.practice = d; emitPractice(); };
  const emit = () => {
    const snap = { docs: [...state.songs].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } };
    state.listeners.forEach((f) => f(snap));
  };
  const db = {
    collection: () => ({
      doc: (id) => ({
        set: async (d) => { state.songs.set(id, d); state.writes.push(['songs/' + id, d]); emit(); },
        delete: async () => { state.songs.delete(id); state.writes.push(['songs/' + id, null]); emit(); },
        onSnapshot: () => {},
      }),
      onSnapshot: (cb) => { state.listeners.push(cb); setTimeout(emit, 0); },
    }),
    doc: (path) => (path === 'prefs/practice' ? {
      set: async (d) => { state.practice = d; state.writes.push([path, d]); emitPractice(); },
      delete: async () => { state.practice = undefined; },
      onSnapshot: (cb) => { practiceListeners.push(cb); setTimeout(emitPractice, 0); },
    } : {
      set: async (d) => { state.prefs = d; state.writes.push(['prefs/main', d]); },
      delete: async () => { state.prefs = undefined; },
      onSnapshot: (cb) => setTimeout(() => cb({ exists: !!state.prefs, data: () => state.prefs, metadata: { fromCache: false } }), 0),
    }),
  };
  window.__db = state;
  window.claude = { use: async () => db };
})();
