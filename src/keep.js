// Keep: what the workers have worked out stays in this browser, so that the next visit takes it from the shelf instead of working it out again.
//
//   Keep.ticket(shelf, extra)   page: what a worker needs to know: { shelf, key, write }, or null if nothing may be kept here
//   Keep.text                   the code of `keeper`, for the text of a worker
//   keeper(ticket)              in a worker: opens a shelf. See below
//
// A shelf holds the messages one worker sends to the page, in their order. The key names the code of the game, the map and the browser: if one of them has changed, the shelf is
// emptied and filled anew. Everything here may fail (no storage, private window, full disk): then the worker simply works as ever.
//
// Nothing is written at the first visit: whoever comes once shall not wait for the disk, and a private window keeps such things in memory.
const Keep = {}; if (typeof window !== 'undefined') window.Keep = Keep;
{
  const VISITS = 'soma-visits';
  const TESTING = /[?&](test|page|ads|fresh)\b/; // pages that ask for the long way: tests, and ?fresh to see the first visit again

  const visits = () => {
    try {
      const [code, n] = JSON.parse(localStorage.getItem(VISITS)) || [];
      return code === window.CODEMARK ? n : 0;
    } catch { return 0; }
  };
  const before = typeof window === 'undefined' ? 0 : visits();

  Keep.visit = before + 1; // 1 the first time this browser opens this very version, 2 the next time, and so on

  // called once the car stands on the street: only a visit that came this far counts
  Keep.arrived = () => {
    try { localStorage.setItem(VISITS, JSON.stringify([window.CODEMARK, Math.min(9, before + 1)])); } catch { }
  };

  Keep.ticket = (shelf, extra = '') => {
    if (!before || !window.CODEMARK || typeof indexedDB === 'undefined' || TESTING.test(location.search)) return null;
    return { shelf, key: [window.CODEMARK, navigator.userAgent, extra].join('|'), write: true };
  };

  // Runs in a worker. `await open()` gives the number of messages on the shelf, 0 if there is nothing to take. Then either `take(i)` for each of them,
  // or `put(message)` for each new one and `close()` at the end. A message is copied by put() before it returns, so its memory may be handed over right after.
  function keeper(ticket) {
    const LIMIT = 16e6; // bytes on their way to the disk before room() makes the worker wait
    let base = null, n = 0, under = 0, wake = null;
    const asked = request => new Promise((yes, no) => { request.onsuccess = () => yes(request.result); request.onerror = () => no(request.error); });
    const store = (name, mode) => base.transaction(name, mode, { durability: 'relaxed' }).objectStore(name);
    const part = i => [ticket.shelf, i];
    const giveUp = () => { if (base) base.close(); base = null; if (wake) wake(); };

    const weigh = (v, depth = 0) => {
      if (!v || typeof v !== 'object' || depth > 3) return 8;
      if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v.byteLength;
      let sum = 0;
      for (const k in v) sum += weigh(v[k], depth + 1);
      return sum;
    };

    return {
      async open() {
        if (!ticket || typeof indexedDB === 'undefined') return 0;
        try {
          const request = indexedDB.open('soma-drive', 1);
          request.onupgradeneeded = () => { request.result.createObjectStore('parts'); request.result.createObjectStore('marks'); };
          request.onblocked = giveUp;
          base = await Promise.race([asked(request), new Promise((_, no) => setTimeout(no, 1500, new Error('the storage does not answer')))]);
          const mark = await asked(store('marks', 'readonly').get(ticket.shelf));
          if (mark && mark.key === ticket.key) return mark.n;
          await asked(store('marks', 'readwrite').delete(ticket.shelf));
          await asked(store('parts', 'readwrite').delete(IDBKeyRange.bound(part(0), part(1e9))));
          if (!ticket.write) giveUp();
        } catch { giveUp(); }
        return 0;
      },
      take: i => asked(store('parts', 'readonly').get(part(i))),
      put(message) {
        if (!base) return;
        const size = weigh(message);
        try {
          const request = store('parts', 'readwrite').put(message, part(n++));
          under += size;
          request.transaction.oncomplete = () => { under -= size; if (wake && under < LIMIT) { wake(); wake = null; } };
          request.transaction.onabort = request.transaction.onerror = giveUp;
        } catch { giveUp(); }
      },
      // what was on the shelf cannot be used: next time from the start
      spoil() { try { store('marks', 'readwrite').delete(ticket.shelf); } catch { } },
      // a promise if the disk is behind, else nothing
      room: () => base && under > LIMIT ? new Promise(r => { wake = r; }) : null,
      async close() {
        if (!base) return;
        try { await asked(store('marks', 'readwrite').put({ key: ticket.key, n }, ticket.shelf)); } catch { }
        giveUp();
      },
    };
  }
  Keep.text = `const keeper = ${keeper};`;
}
