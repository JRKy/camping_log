const map = L.map('map', { zoomControl: true }).setView([39.0, -105.0], 6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

let trips = [];
let homes = [];
let yearColors = {};
let layers = { routes: [], markers: [] };
let currentYear = 'all';
let activePopup = null;

async function load() {
  const res = await fetch('trips.json');
  const data = await res.json();
  trips = data.trips;
  homes = data.homes;
  yearColors = data.years;

  // Home markers
  homes.forEach(h => {
    L.marker([h.lat, h.lng], {
      icon: L.divIcon({ className: '', html: '<div style="font-size:20px">🏠</div>', iconSize: [24, 24], iconAnchor: [12, 12] })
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
    btn.onclick = () => setYear(String(y));
    filters.appendChild(btn);
  });
  document.querySelector('[data-year="all"]').onclick = () => setYear('all');

  drawRoutes();
  renderList();
  fitAll();
}

function clearLayers() {
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];
}

function drawRoutes() {
  clearLayers();
  const filtered = currentYear === 'all' ? trips : trips.filter(t => String(t.year) === currentYear);

  filtered.forEach(t => {
    const color = yearColors[t.year] || '#666';
    (t.routes || []).forEach(coords => {
      if (!coords || coords.length < 2) return;
      const line = L.polyline(coords, {
        color,
        weight: 3,
        opacity: 0.75
      }).addTo(map);
      layers.routes.push(line);
    });

    // Destination marker
    if (t.lat && t.lng) {
      const m = L.circleMarker([t.lat, t.lng], {
        radius: 6,
        color,
        fillColor: color,
        fillOpacity: 0.9,
        weight: 2
      }).addTo(map);
      m.bindPopup(`<b>Trip ${t.id} (${t.year})</b><br>${t.start} – ${t.end}<br>${t.nights} nights`);
      m.on('click', () => focusTrip(t, false));
      layers.markers.push(m);
    }
  });
}

function setYear(y) {
  currentYear = y;
  document.querySelectorAll('.year-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.year === y);
  });
  drawRoutes();
  renderList();
  if (y === 'all') fitAll();
}

function renderList() {
  const list = document.getElementById('trip-list');
  list.innerHTML = '';
  const filtered = currentYear === 'all' ? trips : trips.filter(t => String(t.year) === currentYear);
  filtered.sort((a, b) => b.start.localeCompare(a.start));

  filtered.forEach(t => {
    const el = document.createElement('div');
    el.className = 'trip-item';
    el.innerHTML = `
      <div class="dot" style="background:${yearColors[t.year] || '#666'}"></div>
      <div>
        <div class="title">${t.name || ("Trip " + t.id)} · ${t.year}</div>
        <div class="meta">${t.start} – ${t.end}<br>${t.nights} night${t.nights !== 1 ? 's' : ''} · ${t.stops} stop${t.stops !== 1 ? 's' : ''}</div>
      </div>`;
    el.onclick = () => focusTrip(t);
    list.appendChild(el);
  });
}

function focusTrip(t, openPopup = true) {
  const allCoords = (t.routes || []).flat();
  if (allCoords.length) {
    const bounds = L.latLngBounds(allCoords);
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 });
  } else if (t.lat && t.lng) {
    map.setView([t.lat, t.lng], 9);
  }

  if (openPopup && t.lat && t.lng) {
    if (activePopup) map.closePopup(activePopup);
    activePopup = L.popup()
      .setLatLng([t.lat, t.lng])
      .setContent(`<b>Trip ${t.id} (${t.year})</b><br>${t.start} – ${t.end}<br>${t.nights} nights · ${t.stops} stop${t.stops !== 1 ? 's' : ''}`)
      .openOn(map);
  }
}

function fitAll() {
  const all = [];
  trips.forEach(t => (t.routes || []).forEach(r => all.push(...r)));
  homes.forEach(h => all.push([h.lat, h.lng]));
  if (all.length) map.fitBounds(L.latLngBounds(all), { padding: [30, 30] });
}

document.getElementById('toggle-sidebar').onclick = () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
  setTimeout(() => map.invalidateSize(), 250);
};

load();
