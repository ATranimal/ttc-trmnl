'use strict';

require('dotenv').config();
const express = require('express');
const config = require('../config');

const app = express();
const PORT = process.env.PORT || 3000;
const TTC_BASE = 'https://webservices.umoiq.com/service/publicJSONFeed';

// Cache responses for 30 seconds to avoid hammering the TTC API
let cache = { data: null, ts: 0 };
const CACHE_TTL_MS = 30_000;

async function fetchPredictions(stopId) {
  const url =
    `${TTC_BASE}?command=predictions&a=ttc&stopId=${encodeURIComponent(stopId)}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`TTC API returned ${res.status}`);
  return res.json();
}

function formatMinutes(minutes) {
  const n = parseInt(minutes, 10);
  if (isNaN(n) || n === 0) return 'DUE';
  return `${n}m`;
}

async function buildPayload(stops) {
  const results = await Promise.all(
    stops.map(async ({ stopId, label }) => {
      try {
        const resp = await fetchPredictions(stopId);
        const preds = resp.predictions;

        if (!preds || preds.length === 0) {
          return { name: label, stopId, routes: [] };
        }

        // Each entry in preds is one route at this stop.
        // `direction` may be a single object or an array (multiple directions).
        const routes = [];
        for (const pred of preds) {
          const dirs = pred.direction
            ? Array.isArray(pred.direction) ? pred.direction : [pred.direction]
            : [];

          for (const dir of dirs) {
            const arrivals = Array.isArray(dir.prediction)
              ? dir.prediction.slice(0, 3).map(p => formatMinutes(p.minutes))
              : [formatMinutes(dir.prediction.minutes)];

            routes.push({
              route: pred.routeTag,
              direction: dir.title,
              arrivals,
            });
          }

          // Route listed but no active predictions
          if (dirs.length === 0 && pred.dirTitleBecauseNoPredictions) {
            routes.push({
              route: pred.routeTag,
              direction: pred.dirTitleBecauseNoPredictions,
              arrivals: [],
            });
          }
        }

        return { name: label, stopId, routes };
      } catch (err) {
        console.error(`Failed to fetch stop ${stopId}:`, err.message);
        return { name: label, stopId, routes: [], error: true };
      }
    })
  );

  const updated = new Date().toLocaleTimeString('en-CA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Toronto',
  });

  return { stops: results, updated };
}

// Single endpoint — point TRMNL's Polling URL here.
//
// Stop IDs can be passed as query params to override config.js, e.g.:
//   /api/ttc?stops=5957:Queen+%26+Bathurst,3642:King+%26+Bay,1171:Bloor+%26+Yonge
//
// Format: comma-separated values, each either a bare stopId or stopId:Label
// If no query param is provided, falls back to config.js
app.get('/api/ttc', async (req, res) => {
  try {
    let stops = config.stops;

    if (req.query.stops) {
      stops = req.query.stops.split(',').map((entry) => {
        const [stopId, ...rest] = entry.trim().split(':');
        return { stopId: stopId.trim(), label: rest.join(':').trim() || stopId.trim() };
      });
    }

    // Cache key includes the stop list so different URL configs don't collide
    const cacheKey = stops.map((s) => s.stopId).join(',');
    const now = Date.now();
    if (cache.key === cacheKey && cache.data && now - cache.ts < CACHE_TTL_MS) {
      return res.json(cache.data);
    }

    const payload = await buildPayload(stops);
    cache = { key: cacheKey, data: payload, ts: Date.now() };
    res.json(payload);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch TTC data' });
  }
});

// Health check
app.get('/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`TTC TRMNL server listening on port ${PORT}`);
});
