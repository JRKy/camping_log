const map = L.map('map', { zoomControl: true }).setView([39.0, -105.0], 6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

let trips = [];
let homes = [];
let yearColors = {};
let markers = [];
let currentYear = 'all';

async function load() {
  const res = await fetch('trips.json');
  const data = await res.json();
  trips = data.trips;
  homes = data.homes;
  yearColors = data.years;

  // Homes
  homes.forEach(h => {
    L.marker([h.lat, h.lng], {
      icon: L.divIcon({ className: 'home-icon', html: '🏠', iconSize: [24, 24] })
    }).addTo(map).bindPopup(`<b>${h.name}</b>`);
  });

  // Year filter buttons
  const filters = document.getElementById('filters');
  const years = [...new Set(trips.map(t => t.year))].sort();
  years.forEach(y => {
    const btn = document.createElement('button');
    btn.className = 'year-btn';
    btn.dataset.year = y;
    btn.textContent = y;
    btn.style.borderColor = yearColors[y] || '#ccc';
    btn.onclick = () => setYear(y);
    filters.appendChild(btn);
  });
  document.querySelector('[data-year="all"]').onclick = () => setYear('all');

  renderList();
}

function setYear(y) {
  currentYear = y;
  document.querySelectorAll('.year-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.year == y);
  });
  renderList();
}

function renderList() {
  const list = document.getElementById('trip-list');
  list.innerHTML = '';
  const filtered = currentYear === 'all' ? trips : trips.filter(t => t.year == currentYear);
  filtered.sort((a, b) => b.start.localeCompare(a.start));

  filtered.forEach(t => {
    const el = document.createElement('div');
    el.className = 'trip-item';
    el.innerHTML = `
      <div class="dot" style="background:${yearColors[t.year] || '#666'}"></div>
      <div>
        <div class="title">Trip ${t.id} · ${t.year}</div>
        <div class="meta">${t.start} – ${t.end}<br>${t.nights} night${t.nights !== 1 ? 's' : ''} · ${t.stops} stop${t.stops !== 1 ? 's' : ''}</div>
      </div>`;
    el.onclick = () => focusTrip(t);
    list.appendChild(el);
  });
}

function focusTrip(t) {
  // For now just show a popup at a default Colorado view; later we can add real coords
  const lat = 39.0, lng = -105.5;
  L.popup()
    .setLatLng([lat, lng])
    .setContent(`<b>Trip ${t.id} (${t.year})</b><br>${t.start} – ${t.end}<br>${t.nights} nights`)
    .openOn(map);
  map.setView([lat, lng], 7);
}

document.getElementById('toggle-sidebar').onclick = () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
  setTimeout(() => map.invalidateSize(), 250);
};

load();
