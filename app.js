const map = L.map('map', { zoomControl: true, maxZoom: 18 }).setView([39.0, -105.0], 6);
const markerCluster = L.markerClusterGroup({ maxClusterRadius: 40, spiderfyOnMaxZoom: true });
map.addLayer(markerCluster);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

let trips = [];
let homes = [];
let yearColors = {
  2021: "#1f77b4",
  2022: "#2ca02c",
  2023: "#8c564b",
  2024: "#7f7f7f",
  2025: "#17becf",
  2026: "#e377c2"
};
let layers = { routes: [], markers: [], stopMarkers: [] };
let currentYear = 'all';
let currentState = 'all';
let multiOnly = false;
let lengthFilter = 'all';
let activePopup = null;
let homeMarkers = [];



function clearMapLayers() {
  markerCluster.clearLayers();
  markerCluster.clearLayers();
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  layers.stopMarkers.forEach(l => map.removeLayer(l));
  homeMarkers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];
  layers.stopMarkers = [];
  homeMarkers = [];
}

function applyData(data) {
  clearMapLayers();
  trips = data.trips || [];
  homes = data.homes || [];
  yearColors = Object.assign({}, yearColors, data.years || {});

  homes.forEach(h => {
    const isPeyton = (h.name || '').includes('Peyton');
    const icon = isPeyton ? '🏡' : '🏠';
    const m = L.marker([h.lat, h.lng], {
      icon: L.divIcon({ className: '', html: `<div style="font-size:20px">${icon}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] })
    }).addTo(map).bindPopup(`<b>${h.name}</b>`);
    homeMarkers.push(m);
  });

  buildFilters();
  currentYear = 'all';
  currentState = 'all';
  multiOnly = false;
  drawRoutes();
  renderList();
  if (trips.length) fitAll();
}

function buildFilters() {
  const filters = document.getElementById('filters');
  filters.innerHTML = '';

  // Year
  const yearRow = document.createElement('div');
  yearRow.className = 'filter-row';
  yearRow.innerHTML = '<span class="filter-label">Year</span>';
  const allBtn = document.createElement('button');
  allBtn.className = 'year-btn active';
  allBtn.dataset.year = 'all';
  allBtn.textContent = 'All';
  allBtn.onclick = () => setYear('all');
  yearRow.appendChild(allBtn);
  [...new Set(trips.map(t => t.year))].sort().forEach(y => {
    const btn = document.createElement('button');
    btn.className = 'year-btn';
    btn.dataset.year = String(y);
    btn.textContent = y;
    btn.style.borderColor = yearColors[y] || '#ccc';
    btn.onclick = () => setYear(String(y));
    yearRow.appendChild(btn);
  });
  filters.appendChild(yearRow);

  // State
  const states = [...new Set(trips.flatMap(t => t.states || []))].sort();
  if (states.length) {
    const stateRow = document.createElement('div');
    stateRow.className = 'filter-row';
    stateRow.innerHTML = '<span class="filter-label">State</span>';
    const sel = document.createElement('select');
    sel.id = 'state-filter';
    sel.innerHTML = '<option value="all">All</option>' + states.map(s => `<option value="${s}">${s}</option>`).join('');
    sel.onchange = () => { currentState = sel.value; drawRoutes(); renderList(); fitFiltered(); };
    stateRow.appendChild(sel);
    filters.appendChild(stateRow);
  }

  // Length
  const lengthRow = document.createElement('div');
  lengthRow.className = 'filter-row';
  lengthRow.innerHTML = '<span class="filter-label">Length</span>';
  const lengthSel = document.createElement('select');
  lengthSel.id = 'length-filter';
  lengthSel.innerHTML = `
    <option value="all">All</option>
    <option value="weekend">Weekend (1–3 nights)</option>
    <option value="week">Week (4–10 nights)</option>
    <option value="long">Long (11+ nights)</option>
    <option value="short">Short drive (<200 mi)</option>
    <option value="road">Road trip (500+ mi)</option>`;
  lengthSel.onchange = () => { lengthFilter = lengthSel.value; drawRoutes(); renderList(); fitFiltered(); };
  lengthRow.appendChild(lengthSel);
  filters.appendChild(lengthRow);

  // Multi-stop
  const multiRow = document.createElement('div');
  multiRow.className = 'filter-row';
  multiRow.innerHTML = '<span class="filter-label">Type</span>';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.id = 'multi-only';
  chk.onchange = () => { multiOnly = chk.checked; drawRoutes(); renderList(); fitFiltered(); };
  const lab = document.createElement('label');
  lab.htmlFor = 'multi-only';
  lab.textContent = ' Multi-stop only';
  lab.style.fontSize = '13px';
  multiRow.appendChild(chk);
  multiRow.appendChild(lab);
  filters.appendChild(multiRow);

  // Actions
  const actionRow = document.createElement('div');
  actionRow.className = 'filter-row';
  actionRow.style.marginTop = '8px';
  const expBtn = document.createElement('button');
  expBtn.textContent = 'Export Filtered';
  expBtn.className = 'year-btn';
  expBtn.onclick = exportFilteredCSV;
  const posterBtn = document.createElement('button');
  posterBtn.textContent = 'Print Poster';
  posterBtn.className = 'year-btn';
  posterBtn.onclick = openPoster;
  actionRow.appendChild(expBtn);
  actionRow.appendChild(posterBtn);
  filters.appendChild(actionRow);
}

function setYear(y) {
  currentYear = y;
  document.querySelectorAll('.year-btn').forEach(b => b.classList.toggle('active', b.dataset.year === y));
  drawRoutes();
  renderList();
}

function filteredTrips() {
  return trips.filter(t => {
    if (currentYear !== 'all' && String(t.year) !== currentYear) return false;
    if (currentState !== 'all' && !(t.states || []).includes(currentState)) return false;
    if (multiOnly && (t.stop_details || []).length < 3) return false;
    const nights = t.nights || 0;
    const miles = t.total_miles || 0;
    if (lengthFilter === 'weekend' && (nights < 1 || nights > 3)) return false;
    if (lengthFilter === 'week' && (nights < 4 || nights > 10)) return false;
    if (lengthFilter === 'long' && nights < 11) return false;
    if (lengthFilter === 'short' && miles > 200) return false;
    if (lengthFilter === 'road' && miles < 500) return false;
    return true;
  });
}

function drawRoutes() {
  markerCluster.clearLayers();
  markerCluster.clearLayers();
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  layers.stopMarkers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];
  layers.stopMarkers = [];

  const filtered = filteredTrips();
  filtered.forEach(t => {
    const color = yearColors[t.year] || '#666';
    (t.routes || []).forEach(coords => {
      if (!coords || coords.length < 2) return;
      const line = L.polyline(coords, { color, weight: 3, opacity: 0.75 }).addTo(map);
      layers.routes.push(line);
    });

    // Destination marker
    if (t.lat && t.lng) {
      const m = L.circleMarker([t.lat, t.lng], {
        radius: 7, color, fillColor: color, fillOpacity: 0.9, weight: 2
      }).addTo(map);
      m.bindPopup(popupHtml(t));
      layers.markers.push(m);
    }

    // Stop markers
    (t.stop_details || []).forEach((s, i) => {
      if (!s.lat || !s.lng) return;
      const sm = L.circleMarker([s.lat, s.lng], {
        radius: 6, color: '#fff', fillColor: color, fillOpacity: 0.9, weight: 2
      });
      markerCluster.addLayer(sm);
      const prevE = i === 0 ? t.stop_details[0].fromElev : t.stop_details[i-1].elev_ft;
      let elevLine = s.elev_ft ? Math.round(s.elev_ft).toLocaleString() + ' ft' : '';
      if (s.elev_ft != null && prevE != null) {
        const d = Math.round(s.elev_ft) - Math.round(prevE);
        elevLine += ' (' + (d > 0 ? '+' : '') + d.toLocaleString() + ')';
      }
      sm.bindPopup(`<b>${i + 1}. ${s.name}</b><br>${s.city || ''}, ${s.state || ''}<br>${elevLine}<br>${s.miles_from_prev ? s.miles_from_prev + ' mi' : ''}`);
      layers.stopMarkers.push(sm);
    });
  });
}

function popupHtml(t) {
  const title = t.name || `Trip ${t.id}`;
  let html = `<div class="popup">`;
  html += `<div class="popup-title">${title}</div>`;
  html += `<div class="popup-sub">${t.year} · ${t.start} – ${t.end}</div>`;
  html += `<div class="popup-row">${t.nights} nights · ${t.stops} stops</div>`;
  if (t.total_miles) {
    const oneWay = Math.round(t.total_miles / 2);
    html += `<div class="popup-row">${oneWay.toLocaleString()} mi one-way · ${t.total_miles.toLocaleString()} mi round-trip</div>`;
  }
  if (t.states && t.states.length) html += `<div class="popup-row">States: ${t.states.join(', ')}</div>`;
  const startElev = t.stop_details && t.stop_details[0] && t.stop_details[0].fromElev;
  const elevs = (t.stop_details || []).filter(s => s.elev_ft != null && !s.name.includes('Home'));
  if (startElev != null && elevs.length) {
    const start = Math.round(startElev);
    const lowest = elevs.reduce((a, s) => s.elev_ft < a.elev_ft ? s : a, elevs[0]);
    const highest = elevs.reduce((a, s) => s.elev_ft > a.elev_ft ? s : a, elevs[0]);
    const lowDelta = Math.round(lowest.elev_ft) - start;
    const highDelta = Math.round(highest.elev_ft) - start;
    // Show the more significant change
    if (Math.abs(lowDelta) >= Math.abs(highDelta)) {
      html += `<div class="popup-row">Elevation: ${lowDelta.toLocaleString()} ft (lowest: ${lowest.name})</div>`;
    } else {
      const sign = highDelta > 0 ? '+' : '';
      html += `<div class="popup-row">Elevation: ${sign}${highDelta.toLocaleString()} ft (highest: ${highest.name})</div>`;
    }
  }
  html += `</div>`;
  return html;
}


function updateStats() {
  const filtered = filteredTrips();
  const totalMiles = Math.round(filtered.reduce((s, t) => s + (t.total_miles || 0), 0));
  const totalNights = filtered.reduce((s, t) => s + (t.nights || 0), 0);
  const longest = filtered.reduce((a, t) => (t.total_miles || 0) > (a.total_miles || 0) ? t : a, filtered[0] || {});
  const mostNights = filtered.reduce((a, t) => (t.nights || 0) > (a.nights || 0) ? t : a, filtered[0] || {});
  const states = new Set(filtered.flatMap(t => t.states || []));
  // fallback: if no states stored, estimate from stop names isn't reliable, so just hide 0

  let el = document.getElementById('stats-panel');
  if (!el) {
    el = document.createElement('div');
    el.id = 'stats-panel';
    el.style.cssText = 'padding:10px 16px;border-bottom:1px solid #eee;font-size:13px;background:#fafafa;';
    const list = document.getElementById('trip-list');
    list.parentNode.insertBefore(el, list);
  }
  if (!filtered.length) {
    el.innerHTML = '<div style="color:#666">No trips</div>';
    return;
  }
  const stopCounts = {};
  filtered.forEach(t => (t.stop_details || []).forEach(s => {
    const n = s.name || '';
    if (n && !n.includes('Home')) stopCounts[n] = (stopCounts[n] || 0) + 1;
  }));
  const topStop = Object.entries(stopCounts).sort((a,b) => b[1]-a[1])[0];
  el.innerHTML = `
    <div style="font-weight:600;margin-bottom:4px">${filtered.length} trips · ${totalNights} nights · ${totalMiles.toLocaleString()} mi</div>
    <div>Longest: ${longest.name || '—'} (${(longest.total_miles||0).toLocaleString()} mi)</div>
    <div>Most nights: ${mostNights.name || '—'} (${mostNights.nights || 0})</div>
    <div>Most visited: ${topStop ? topStop[0] + ' (' + topStop[1] + ')' : '—'}</div>
    <div>${states.size ? 'States: ' + states.size : ''}</div>
  `;
}

function renderList() {
  updateStats();
  const list = document.getElementById('trip-list');
  list.innerHTML = '';
  const filtered = filteredTrips();
  if (!filtered.length) {
    list.innerHTML = '<div style="padding:16px;color:#666">No trips match the filters.</div>';
    return;
  }
  filtered.forEach(t => {
    const el = document.createElement('div');
    el.className = 'trip-item';
    const title = t.name || `Trip ${t.id}`;
    let meta = `${t.start} – ${t.end}<br>${t.nights} night${t.nights !== 1 ? 's' : ''} · ${t.stops} stop${t.stops !== 1 ? 's' : ''}`;
    if (t.total_miles) {
      const oneWay = Math.round(t.total_miles / 2);
      meta += ` · ${oneWay.toLocaleString()} mi one-way`;
    }
    if (t.states && t.states.length) meta += `<br>${t.states.join(', ')}`;
    el.innerHTML = `
      <div class="dot" style="background:${yearColors[t.year] || '#666'}"></div>
      <div>
        <div class="title">${title} · ${t.year}</div>
        <div class="meta">${meta}</div>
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
    activePopup = L.popup()
      .setLatLng([t.lat, t.lng])
      .setContent(popupHtml(t) + itineraryHtml(t))
      .openOn(map);
  }
  showItinerary(t);
}

function itineraryHtml(t) {
  if (!t.stop_details || !t.stop_details.length) return '';
  let html = '<hr style="margin:6px 0"><b>Itinerary</b><ol style="margin:4px 0 0 16px;padding:0;font-size:13px">';
  const first = t.stop_details[0];
  const startName = first.fromName || 'Home';
  const startElev = first.fromElev != null ? Math.round(first.fromElev) : null;
  html += `<li>${startName}${startElev != null ? ` <span style="color:#666">(${startElev.toLocaleString()} ft)</span>` : ''}</li>`;
  let prevElev = startElev;
  t.stop_details.forEach(s => {
    let elevText = '';
    if (s.elev_ft != null) {
      const e = Math.round(s.elev_ft);
      elevText = ` <span style="color:#666">(${e.toLocaleString()} ft`;
      if (prevElev != null) {
        const delta = e - prevElev;
        const sign = delta > 0 ? '+' : '';
        elevText += `, ${sign}${delta.toLocaleString()} ft`;
      }
      elevText += ')</span>';
      prevElev = e;
    }
    html += `<li>${s.name}${elevText}</li>`;
  });
  html += '</ol>';
  return html;
}

function showItinerary(t) {
  let panel = document.getElementById('itinerary-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'itinerary-panel';
    document.getElementById('sidebar').appendChild(panel);
  }
  if (!t.stop_details || !t.stop_details.length) {
    panel.innerHTML = '';
    panel.style.display = 'none';
    return;
  }
  panel.style.display = 'block';
  let html = `<div class="itin-header">${t.name} itinerary</div><ol>`;
  const startElev = t.stop_details[0].fromElev != null ? Math.round(t.stop_details[0].fromElev) : null;
  html += `<li><b>${t.stop_details[0].fromName || "Home"}</b>${startElev != null ? ` (${startElev.toLocaleString()} ft)` : ''}</li>`;
  let prevElev = startElev;
  t.stop_details.forEach(s => {
    const nights = s.nights ? ` · ${s.nights} night${s.nights !== 1 ? 's' : ''}` : '';
    let elev = '';
    if (s.elev_ft != null) {
      const e = Math.round(s.elev_ft);
      elev = ` · ${e.toLocaleString()} ft`;
      if (prevElev != null) {
        const delta = e - prevElev;
        const sign = delta > 0 ? '+' : '';
        elev += ` (${sign}${delta.toLocaleString()})`;
      }
      prevElev = e;
    }
    html += `<li><b>${s.name}</b>${elev}<br><span class="itin-meta">${s.miles_from_prev || 0} mi${nights}</span></li>`;
  });
  html += '</ol>';
  panel.innerHTML = html;
}

function fitAll() {
  const all = [];
  trips.forEach(t => (t.routes || []).forEach(r => all.push(...r)));
  homes.forEach(h => all.push([h.lat, h.lng]));
  if (all.length) map.fitBounds(L.latLngBounds(all), { padding: [30, 30] });
}

function fitFiltered() {
  const filtered = selectedTrip ? [selectedTrip] : filteredTrips();
  const all = [];
  filtered.forEach(t => (t.routes || []).forEach(r => all.push(...r)));
  if (all.length) map.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 10 });
}



function openPoster() {
  const filtered = filteredTrips();
  if (!filtered.length) { alert('No trips to print'); return; }
  let label = 'All Trips';
  if (currentYear !== 'all') label = currentYear;
  if (lengthFilter !== 'all') label += ' · ' + lengthFilter;
  localStorage.setItem('poster-data', JSON.stringify({ trips: filtered, filterLabel: label }));
  window.open('poster.html', '_blank');
}

function exportFilteredCSV() {
  const filtered = filteredTrips();
  if (!filtered.length) { alert('No trips match filters'); return; }
  const rows = [['TripID','TripName','Year','Leg','DepartDate','ArriveDate','FromName','FromLat','FromLng','FromElev','ToName','ToLat','ToLng','ToElev','Miles','Nights','State']];
  filtered.forEach(t => {
    const stops = t.stop_details || [];
    stops.forEach((s, i) => {
      const isReturn = i === stops.length - 1 && s.name && s.name.includes('Home');
      const nights = isReturn ? 0 : (s.nights || 0);
      const fromName = i === 0 ? (s.fromName || 'Home') : stops[i-1].name;
      const fromLat = i === 0 ? (s.fromLat || '') : stops[i-1].lat;
      const fromLng = i === 0 ? (s.fromLng || '') : stops[i-1].lng;
      const fromElev = i === 0 ? (s.fromElev || '') : stops[i-1].elev_ft;
      rows.push([t.id, t.name, t.year, i+1, t.start, s.date||t.end, fromName, fromLat, fromLng, fromElev, s.name||'', s.lat||'', s.lng||'', s.elev_ft||'', s.miles_from_prev||'', nights, s.state||'']);
    });
  });
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'camping-trips-filtered.csv';
  a.click();
}

function exportCSV() {
  if (!trips.length) { alert('Load trips first'); return; }
  const rows = [['TripID','TripName','Year','Leg','DepartDate','ArriveDate','FromName','FromLat','FromLng','FromElev','ToName','ToLat','ToLng','ToElev','Miles','Nights','State']];
  trips.forEach(t => {
    const stops = t.stop_details || [];
    stops.forEach((s, i) => {
      const prev = i === 0 ? { name: 'Home', lat: t.lat, lng: t.lng, elev_ft: '' } : stops[i-1];
      // For first leg, From is home-ish; subsequent From is previous To
      const fromName = i === 0 ? (stops[0] ? 'Start' : '') : stops[i-1].name;
      const fromLat = i === 0 ? (t.routes && t.routes[0] ? t.routes[0][0][0] : '') : stops[i-1].lat;
      const fromLng = i === 0 ? (t.routes && t.routes[0] ? t.routes[0][0][1] : '') : stops[i-1].lng;
      const fromElev = i === 0 ? '' : (stops[i-1].elev_ft || '');
      const isReturn = i === stops.length - 1 && s.name && s.name.includes('Home');
      const nights = isReturn ? 0 : (s.nights || 0);
      rows.push([
        t.id || '',
        t.name || '',
        t.year || '',
        i + 1,
        t.start || '',
        s.date || t.end || '',
        fromName,
        fromLat || '',
        fromLng || '',
        fromElev,
        s.name || '',
        s.lat || '',
        s.lng || '',
        s.elev_ft || '',
        s.miles_from_prev || '',
        nights,
        s.state || ''
      ]);
    });
  });
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'camping-trips.csv';
  a.click();
}

function importCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return;
  const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g,'').trim());
  const groups = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = [];
    let cur = '', inQ = false;
    for (const ch of lines[i]) {
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { cols.push(cur); cur = ''; }
      else cur += ch;
    }
    cols.push(cur);
    const row = {};
    headers.forEach((h, idx) => row[h] = (cols[idx] || '').replace(/^"|"$/g,'').trim());
    const key = (row.TripID || '') + '|' + (row.TripName || '') + '|' + (row.Year || '');
    if (!groups[key]) groups[key] = [];
    groups[key].push(row);
  }
  const newTrips = [];
  Object.values(groups).forEach(rows => {
    rows.sort((a,b) => (parseInt(a.Leg)||0) - (parseInt(b.Leg)||0));
    const r0 = rows[0];
    const stops = rows.map((r, i) => ({
      name: r.ToName,
      lat: parseFloat(r.ToLat) || null,
      lng: parseFloat(r.ToLng) || null,
      elev_ft: parseFloat(r.ToElev) || null,
      miles_from_prev: parseFloat(r.Miles) || 0,
      date: r.ArriveDate || '',
      nights: parseInt(r.Nights) || 0,
      fromName: i === 0 ? r.FromName : '',
      fromElev: i === 0 ? (parseFloat(r.FromElev) || null) : null,
      state: r.State || ''
    })).filter(s => s.lat);
    const route = [];
    if (rows[0] && rows[0].FromLat) route.push([parseFloat(rows[0].FromLat), parseFloat(rows[0].FromLng)]);
    stops.forEach(s => route.push([s.lat, s.lng]));
    const totalMiles = stops.reduce((s, x) => s + (x.miles_from_prev || 0), 0);
    const nights = stops.reduce((s, x) => s + (x.nights || 0), 0);
    const overnightStops = stops.filter(s => (s.nights || 0) > 0).length;
    const stopCount = overnightStops || stops.filter(s => s.name && !s.name.includes('Home')).length || stops.length;
    newTrips.push({
      id: parseInt(r0.TripID) || newTrips.length + 1,
      year: parseInt(r0.Year) || 0,
      name: r0.TripName || 'Trip',
      start: r0.DepartDate || '',
      end: rows[rows.length-1].ArriveDate || r0.ArriveDate || '',
      nights: nights,
      stops: stopCount,
      total_miles: Math.round(totalMiles * 10) / 10,
      states: [...new Set(stops.map(s => s.state).filter(Boolean))],
      lat: route.length ? route[route.length-1][0] : null,
      lng: route.length ? route[route.length-1][1] : null,
      routes: route.length > 1 ? [route] : [],
      stop_details: stops,
      startElev: stops[0] && stops[0].fromElev
    });
  });
  applyData({ trips: newTrips, homes: homes, years: yearColors });
  selectedTrip = null;
  currentYear = 'all';
  drawRoutes();
  renderList();
  if (newTrips.length) fitAll();
  document.getElementById('file-status').textContent = `Imported ${newTrips.length} trips`;
}

document.getElementById('file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    importCSV(reader.result);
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

let selectedTrip = null;

function drawRoutes() {
  markerCluster.clearLayers();
  markerCluster.clearLayers();
  layers.routes.forEach(l => map.removeLayer(l));
  layers.markers.forEach(l => map.removeLayer(l));
  layers.stopMarkers.forEach(l => map.removeLayer(l));
  layers.routes = [];
  layers.markers = [];
  layers.stopMarkers = [];

  const toShow = selectedTrip ? [selectedTrip] : filteredTrips();

  toShow.forEach(t => {
    const color = yearColors[t.year] || '#666';
    (t.routes || []).forEach(coords => {
      if (!coords || coords.length < 2) return;
      const line = L.polyline(coords, { color, weight: 3, opacity: 0.8 }).addTo(map);
      layers.routes.push(line);
    });
    if (t.lat && t.lng) {
      const m = L.circleMarker([t.lat, t.lng], {
        radius: 7, color, fillColor: color, fillOpacity: 0.9, weight: 2
      }).addTo(map);
      m.bindPopup(popupHtml(t));
      layers.markers.push(m);
    }
    (t.stop_details || []).forEach((s, i) => {
      if (!s.lat || !s.lng) return;
      const sm = L.circleMarker([s.lat, s.lng], {
        radius: 6, color: '#fff', fillColor: color, fillOpacity: 0.9, weight: 2
      });
      markerCluster.addLayer(sm);
      const prevE = i === 0 ? t.stop_details[0].fromElev : t.stop_details[i-1].elev_ft;
      let elevLine = s.elev_ft ? Math.round(s.elev_ft).toLocaleString() + ' ft' : '';
      if (s.elev_ft != null && prevE != null) {
        const d = Math.round(s.elev_ft) - Math.round(prevE);
        elevLine += ' (' + (d > 0 ? '+' : '') + d.toLocaleString() + ')';
      }
      sm.bindPopup(`<b>${i + 1}. ${s.name}</b><br>${s.city || ''}, ${s.state || ''}<br>${elevLine}<br>${s.miles_from_prev ? s.miles_from_prev + ' mi' : ''}`);
      layers.stopMarkers.push(sm);
    });
  });
}

function setYear(y) {
  currentYear = y;
  selectedTrip = null;
  document.querySelectorAll('.year-btn').forEach(b => b.classList.toggle('active', b.dataset.year === y));
  drawRoutes();
  renderList();
  fitFiltered();
}

const _origFocus = focusTrip;
focusTrip = function(t, openPopup = true) {
  selectedTrip = t;
  drawRoutes();
  _origFocus(t, openPopup);
};

function addShowAll() {
  if (document.getElementById('show-all-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'show-all-btn';
  btn.className = 'year-btn';
  btn.textContent = 'Show all matching';
  btn.onclick = () => {
    selectedTrip = null;
    drawRoutes();
    fitAll();
  };
  const filters = document.getElementById('filters');
  if (filters) filters.appendChild(btn);
}
setTimeout(addShowAll, 200);

document.getElementById("export-csv").onclick = exportCSV;

