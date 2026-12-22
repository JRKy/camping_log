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
let homeMarkers = [];

function clearMapLayers() {
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  homeMarkers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];
  homeMarkers = [];
}

function applyData(data) {
  clearMapLayers();
  trips = data.trips || [];
  homes = data.homes || [];
  yearColors = data.years || {};

  homes.forEach(h => {
    const m = L.marker([h.lat, h.lng], {
      icon: L.divIcon({ className: '', html: '<div style="font-size:20px">🏠</div>', iconSize: [24, 24], iconAnchor: [12, 12] })
    }).addTo(map).bindPopup(`<b>${h.name}</b>`);
    homeMarkers.push(m);
  });

  const filters = document.getElementById('filters');
  filters.innerHTML = '<button class="year-btn active" data-year="all">All</button>';
  const years = [...new Set(trips.map(t => t.year))].sort();
  years.forEach(y => {
    const btn = document.createElement('button');
    btn.className = 'year-btn';
    btn.dataset.year = String(y);
    btn.textContent = y;
    btn.style.borderColor = yearColors[y] || '#ccc';
    btn.onclick = () => setYear(String(y));
    filters.appendChild(btn);
  });
  filters.querySelector('[data-year="all"]').onclick = () => setYear('all');

  currentYear = 'all';
  drawRoutes();
  renderList();
  if (trips.length) fitAll();
}

function drawRoutes() {
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];

  const filtered = currentYear === 'all' ? trips : trips.filter(t => String(t.year) === currentYear);
  filtered.forEach(t => {
    const color = yearColors[t.year] || '#666';
    (t.routes || []).forEach(coords => {
      if (!coords || coords.length < 2) return;
      const line = L.polyline(coords, { color, weight: 3, opacity: 0.75 }).addTo(map);
      layers.routes.push(line);
    });
    if (t.lat && t.lng) {
      const title = t.name || `Trip ${t.id}`;
      const m = L.circleMarker([t.lat, t.lng], {
        radius: 6, color, fillColor: color, fillOpacity: 0.9, weight: 2
      }).addTo(map);
      m.bindPopup(`<b>${title} (${t.year})</b><br>${t.start} – ${t.end}<br>${t.nights} nights`);
      m.on('click', () => focusTrip(t, false));
      layers.markers.push(m);
    }
  });
}

function setYear(y) {
  currentYear = y;
  document.querySelectorAll('.year-btn').forEach(b => b.classList.toggle('active', b.dataset.year === y));
  drawRoutes();
  renderList();
  if (y === 'all' && trips.length) fitAll();
}

function renderList() {
  const list = document.getElementById('trip-list');
  list.innerHTML = '';
  const filtered = currentYear === 'all' ? trips : trips.filter(t => String(t.year) === currentYear);
  filtered.sort((a, b) => b.start.localeCompare(a.start));

  if (!filtered.length) {
    list.innerHTML = '<div style="padding:16px;color:#888;font-size:13px;">No trips loaded.<br>Use “Load trips file” to open a private trips.json.</div>';
    return;
  }

  filtered.forEach(t => {
    const el = document.createElement('div');
    el.className = 'trip-item';
    const title = t.name || `Trip ${t.id}`;
    el.innerHTML = `
      <div class="dot" style="background:${yearColors[t.year] || '#666'}"></div>
      <div>
        <div class="title">${title} · ${t.year}</div>
        <div class="meta">${t.start} – ${t.end}<br>${t.nights} night${t.nights !== 1 ? 's' : ''} · ${t.stops} stop${t.stops !== 1 ? 's' : ''}</div>
      </div>`;
    el.onclick = () => focusTrip(t);
    list.appendChild(el);
  });
}

function focusTrip(t, openPopup = true) {
  const allCoords = (t.routes || []).flat();
  if (allCoords.length) {
    map.fitBounds(L.latLngBounds(allCoords), { padding: [40, 40], maxZoom: 10 });
  } else if (t.lat && t.lng) {
    map.setView([t.lat, t.lng], 9);
  }
  if (openPopup && t.lat && t.lng) {
    if (activePopup) map.closePopup(activePopup);
    const title = t.name || `Trip ${t.id}`;
    activePopup = L.popup()
      .setLatLng([t.lat, t.lng])
      .setContent(`<b>${title} (${t.year})</b><br>${t.start} – ${t.end}<br>${t.nights} nights · ${t.stops} stop${t.stops !== 1 ? 's' : ''}`)
      .openOn(map);
  }
}

function fitAll() {
  const all = [];
  trips.forEach(t => (t.routes || []).forEach(r => all.push(...r)));
  homes.forEach(h => all.push([h.lat, h.lng]));
  if (all.length) map.fitBounds(L.latLngBounds(all), { padding: [30, 30] });
}

document.getElementById('file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      applyData(data);
      document.getElementById('file-status').textContent = `Loaded ${data.trips?.length || 0} trips`;
    } catch (err) {
      document.getElementById('file-status').textContent = 'Invalid JSON';
    }
  };
  reader.readAsText(file);
});

document.getElementById('toggle-sidebar').onclick = () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
  setTimeout(() => map.invalidateSize(), 250);
};

async function init() {
  try {
    const res = await fetch('trips.json');
    if (res.ok) {
      const data = await res.json();
      if (data.trips && data.trips.length) {
        applyData(data);
        document.getElementById('file-status').textContent = `Loaded ${data.trips.length} trips`;
        return;
      }
    }
  } catch (_) {}
  renderList();
}
init();
