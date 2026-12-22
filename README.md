# Camping Trips

A simple browser-based viewer for camping trips.

**Live:** https://jrky.github.io/camping_log/

## Privacy

The app code is public. Your trip data stays private.

- The page can load a `trips.json` file from your computer (nothing is uploaded to a server).
- Use the **Load trips file** button in the sidebar.
- A sample/empty structure is documented below. Keep your real file local.

## trips.json format

```json
{
  "years": { "2021": "#1f77b4", "2022": "#2ca02c" },
  "homes": [{ "name": "Home", "lat": 38.99, "lng": -104.59 }],
  "trips": [
    {
      "id": 1,
      "year": 2021,
      "name": "East Coast Trip",
      "start": "2021-07-01",
      "end": "2021-07-19",
      "nights": 18,
      "stops": 9,
      "lat": 40.7,
      "lng": -74.0,
      "routes": [[[38.99, -104.59], [40.7, -74.0]]]
    }
  ]
}
```

## Local

```bash
python -m http.server 8000
```

Open http://localhost:8000
