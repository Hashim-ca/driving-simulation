// Keep: what the workers have worked out stays in this browser, so that the next visit takes it from the shelf instead of working it out again.
//
//   Keep.ticket(shelf, code, extra)   page: what a worker needs to know: { shelf, key, write }, or null if nothing may be kept here. code: the whole text of that worker
//   Keep.text                   the code of `keeper`, for the text of a worker
//   keeper(ticket)              in a worker: opens a shelf. See below
//
// A shelf holds the messages one worker sends to the page, in their order. The key names what those messages come from: the worker's own code, what it was given, and the browser. If one
// of them has changed, the shelf is emptied and filled anew. A release that changes something else leaves the shelf as it is. Everything here may fail (no storage, private window, full disk): then the worker simply works as ever.
//
// Nothing is written at the first visit of a browser, whichever version it was: whoever comes once shall not wait for the disk, and a private window keeps such things in memory.
const Keep = {}; if (typeof window !== 'undefined') window.Keep = Keep;
{
  const VISITS = 'soma-visits';
  const TESTING = /[?&](test|page|ads|fresh)\b/; // pages that ask for the long way: tests, and ?fresh to see the first visit again

  const visits = () => {
    try {
      const [code, n, all = n] = JSON.parse(localStorage.getItem(VISITS)) || [0, 0];
      return [code === window.CODEMARK ? n : 0, all];
    } catch { return [0, 0]; }
  };
  const [before, ever] = typeof window === 'undefined' ? [0, 0] : visits(); // visits to this version, and to any

  Keep.visit = before + 1; // 1 the first time this browser opens this very version, 2 the next time, and so on

  let same = '', mark = ''; // the text print() saw last and what came of it: both workers of the city have the same one
  // called once the car stands on the street: only a visit that came this far counts
  Keep.arrived = () => {
    same = '';
    try { localStorage.setItem(VISITS, JSON.stringify([window.CODEMARK, Math.min(9, before + 1), Math.min(9, ever + 1)])); } catch { }
  };

  // Is the city on the shelf, whole, from this very version and with these reports? A guess the page can make without opening the storage: then nobody need load a finished one (Load.choose)
  const FULL = 'soma-shelf', name = reports => window.CODEMARK + '|' + reports;
  Keep.full = reports => { try { if (ever && !TESTING.test(location.search)) localStorage.setItem(FULL, name(reports)); } catch { } };
  Keep.has = reports => { try { return !TESTING.test(location.search) && localStorage.getItem(FULL) === name(reports); } catch { return false; } };

  // 53 bits of a text (cyrb53): a megabyte takes a few milliseconds
  const print = t => {
    if (t === same) return mark;
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
    b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
    same = t;
    return mark = (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + t.length;
  };
  Keep.ticket = (shelf, code, extra = '') => {
    if (!ever || !window.CODEMARK || typeof indexedDB === 'undefined' || TESTING.test(location.search)) return null;
    return { shelf, key: [print(code), navigator.userAgent, extra].join('|'), write: true };
  };

  // Runs in a worker. `await open()` gives the number of messages on the shelf, 0 if there is nothing to take. Then either `take(i)` for each of them,
  // or `put(message)` for each new one and `close()` at the end. A message is copied by put() before it returns, so its memory may be handed over right after.
  function keeper(ticket) {
    const LIMIT = 16e6; // bytes on their way to the disk before room() makes the worker wait
    let base = null, n = 0, under = 0, wake = null, left = 0, dry = null; // left: pieces that are not safe on the disk yet; dry: called when there are none
    const asked = request => new Promise((yes, no) => { request.onsuccess = () => yes(request.result); request.onerror = () => no(request.error); });
    const store = (name, mode) => base.transaction(name, mode, { durability: 'relaxed' }).objectStore(name);
    const part = i => [ticket.shelf, i];
    const giveUp = () => { if (base) base.close(); base = null; if (wake) wake(); if (dry) dry(); };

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
          under += size; left++;
          request.transaction.oncomplete = () => { under -= size; if (wake && under < LIMIT) { wake(); wake = null; } if (!--left && dry) dry(); };
          request.transaction.onabort = request.transaction.onerror = giveUp;
        } catch { giveUp(); }
      },
      // what was on the shelf cannot be used: next time from the start
      spoil() { try { store('marks', 'readwrite').delete(ticket.shelf); } catch { } },
      // a promise if the disk is behind, else nothing
      room: () => base && under > LIMIT ? new Promise(r => { wake = r; }) : null,
      async close() {
        // The mark says that all is there, so it comes when all is there: the page ends the worker right after this, and what was still on its way is lost then
        if (base && left) await new Promise(r => { dry = r; });
        if (!base) return;
        try { const t = base.transaction('marks', 'readwrite'); await new Promise((yes, no) => { t.oncomplete = yes; t.onabort = t.onerror = no; t.objectStore('marks').put({ key: ticket.key, n }, ticket.shelf); }); } catch { }
        giveUp();
      },
    };
  }
  Keep.text = `const keeper = ${keeper};`;
}
