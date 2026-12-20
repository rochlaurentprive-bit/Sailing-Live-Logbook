'use strict';
/* Réponses Open-Meteo construites AU FORMAT DOCUMENTÉ (https://open-meteo.com/en/docs et /en/docs/marine-weather-api) : aucun appel réseau.
   Objet par lieu : latitude, longitude, generationtime_ms, utc_offset_seconds, timezone, timezone_abbreviation, elevation, hourly_units, hourly{time,…}.
   Plusieurs lieux (latitude=a,b&longitude=c,d) : un TABLEAU de ces objets, dans l'ordre demandé. timeformat=unixtime : temps en SECONDES.
   Le champ est analytique, donc identique quelle que soit la source (Open-Meteo, Windy, GRIB) : le test du routage compare les trois. */
const T0 = Date.UTC(2026, 11, 20) / 1000;   // 2026-12-20 00:00 UTC
const calls = { atm: 0, sea: 0, locs: 0, urls: [] };
let FIELD = 'uniform', COVER = { knmi_seamless: 60 }, FAIL = null, T_START = null;
const setField = f => { FIELD = f };
const setCover = c => { COVER = c };
const setFail = f => { FAIL = f };
const reset = () => { calls.atm = calls.sea = calls.locs = 0; calls.urls = []; FAIL = null };
function wind(lat, lon, h) {   // vent 10 m : vitesse (nœuds) et direction d'OÙ il vient (°)
  if (FIELD === 'uniform') return { ws: 15, wd: 270, g: 22 };
  if (FIELD === 'linear') return { ws: 12 + 4 * (lat - 47) + 2 * (lon + 3) + 0.05 * h, wd: 250 + 10 * (lat - 47) + 5 * (lon + 3), g: 20 + 4 * (lat - 47) };
  if (FIELD === 'shear') return { ws: 8 + 6 * Math.max(0, Math.min(1, (lat - 47) / 2)), wd: 270, g: 18 };
  if (FIELD === 'vortex') { const dx = (lon + 3) * 60 * Math.cos(47.5 * Math.PI / 180), dy = (lat - 47.5) * 60, r = Math.hypot(dx, dy) + 1;   // tourbillon cyclonique autour de (47,5 ; -3)
    const u = -dy / r * 15, v = dx / r * 15;   // composantes VERS où va l'air : rotation antihoraire
    return { ws: Math.hypot(u, v), wd: (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, g: 25 }; }
  return { ws: 10, wd: 0, g: 14 };
}
const press = (lat, lon, h) => 1015 + 0.8 * (lat - 47) - 0.5 * (lon + 3) - 0.1 * h;
const WN = (n, f) => Array.from({ length: n }, (_, i) => f(i));
function parseQ(url) { const u = new URL(url), q = {}; u.searchParams.forEach((v, k) => q[k] = v); return { u, q }; }
function atm(url) {
  const { q } = parseQ(url), la = q.latitude.split(',').map(Number), lo = q.longitude.split(',').map(Number), nd = +q.forecast_days || 7, vars = q.hourly.split(','), n = nd * 24;
  const model = q.models || 'auto', cov = COVER[model];
  const out = la.map((lat, k) => {
    const lon = lo[k], H = { time: WN(n, i => T0 + i * 3600) }, U = { time: 'unixtime' };
    const ok = i => cov == null || i < cov;
    for (const v of vars) {
      const f = { wind_speed_10m: i => wind(lat, lon, i).ws, wind_direction_10m: i => wind(lat, lon, i).wd, wind_gusts_10m: i => wind(lat, lon, i).g, pressure_msl: i => press(lat, lon, i),
        temperature_2m: i => 8 + 3 * Math.sin(i / 24 * 6.2832), precipitation: i => (i % 24 === 14 ? 1.5 : 0), cloud_cover: i => 50 + 40 * Math.sin(i / 10), relative_humidity_2m: i => 80, visibility: i => 24000 }[v];
      const u = { wind_speed_10m: q.wind_speed_unit === 'kn' ? 'kn' : 'km/h', wind_gusts_10m: q.wind_speed_unit === 'kn' ? 'kn' : 'km/h', wind_direction_10m: '°', pressure_msl: 'hPa', temperature_2m: '°C', precipitation: 'mm', cloud_cover: '%', relative_humidity_2m: '%', visibility: 'm' }[v];
      U[v] = u; const suf = (q.models || '').includes(',') ? '_' + model : '';
      H[v + suf] = WN(n, i => (ok(i) ? +f(i).toFixed(3) : null));
    }
    return { latitude: +lat.toFixed(4), longitude: +lon.toFixed(4), generationtime_ms: 0.4, utc_offset_seconds: 0, timezone: 'GMT', timezone_abbreviation: 'GMT', elevation: 3, hourly_units: U, hourly: H };
  });
  return la.length === 1 ? out[0] : out;
}
function sea(url) {
  const { q } = parseQ(url), la = q.latitude.split(',').map(Number), lo = q.longitude.split(',').map(Number), nd = Math.min(8, +q.forecast_days || 5), vars = q.hourly.split(','), pd = +q.past_days || 0, n = (nd + pd) * 24;
  const out = la.map((lat, k) => {
    const lon = lo[k], H = { time: WN(n, i => T0 + (i - pd * 24) * 3600) }, U = { time: 'unixtime' }, land = lat > 60 && !vars.includes('sea_level_height_msl');
    for (const v of vars) {
      const f = { wave_height: i => 1.4 + 0.3 * Math.sin(i / 12), wave_direction: () => 280, wave_period: () => 7, wind_wave_height: i => 0.9 + 0.2 * Math.sin(i / 12), wind_wave_direction: () => 270, wind_wave_period: () => 4,
        swell_wave_height: () => 1.1, swell_wave_direction: () => 300, swell_wave_period: () => 11, ocean_current_velocity: () => 3.704, ocean_current_direction: () => 90, sea_level_height_msl: i => 1.8 * Math.sin(i / 12.42 * 6.2832) }[v] || (() => null);
      U[v] = { wave_direction: '°', wind_wave_direction: '°', swell_wave_direction: '°', ocean_current_direction: '°', ocean_current_velocity: 'km/h', sea_level_height_msl: 'm' }[v] || (/period/.test(v) ? 's' : 'm');
      H[v] = WN(n, i => (land ? null : +f(i).toFixed(3)));   // sur la terre : null (jamais 0)
    }
    return { latitude: +lat.toFixed(4), longitude: +lon.toFixed(4), generationtime_ms: 0.3, utc_offset_seconds: 0, timezone: 'GMT', timezone_abbreviation: 'GMT', elevation: 0, hourly_units: U, hourly: H };
  });
  return la.length === 1 ? out[0] : out;
}
/* à brancher sur page.route : renvoie {status, body} ou null si l'URL n'est pas Open-Meteo */
function respond(url, shift) {
  const m = /^https:\/\/(api|marine-api)\.open-meteo\.com\/v1\/(forecast|marine)/.exec(url); if (!m) return null;
  calls.urls.push(url);
  if (FAIL) return { status: FAIL.status, body: FAIL.body };
  const n = url.match(/latitude=([^&]*)/)[1].split(',').length;
  let b = m[2] === 'forecast' ? (calls.atm++, atm(url)) : (calls.sea++, sea(url)); calls.locs += n;
  if (shift) { const sh = x => { x.hourly.time = x.hourly.time.map(t => t + shift); return x; }; b = Array.isArray(b) ? b.map(sh) : sh(b); }
  return { status: 200, body: b };
}
const dayShift = () => Math.floor(Date.now() / 86400e3) * 86400 - T0;   // décale les temps pour que la série commence à 00:00 UTC du jour courant
module.exports = { T0, calls, respond, setField, setCover, setFail, reset, wind, press, atm, sea, dayShift };
