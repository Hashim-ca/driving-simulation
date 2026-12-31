// Conditions are picked once, before the street materials are made. A shared URL overrides the local preference for this visit only.
const RoadWeather = {
  read() {
    if (typeof location === 'undefined') return false; // headless city and traffic tests
    const q = new URLSearchParams(location.search);
    if (q.has('wet')) return q.get('wet') !== '0';
    if (q.has('test')) return false;
    try { return localStorage.getItem('soma-wet') === '1'; } catch { return false; }
  },
  set(wet) {
    const url = new URL(location.href);
    try { localStorage.setItem('soma-wet', wet ? '1' : '0'); } catch { } // the address works with storage disabled too
    url.searchParams.set('wet', wet ? '1' : '0');
    location.replace(url.href);
  }
};
window.SOMA_WET = RoadWeather.read();
