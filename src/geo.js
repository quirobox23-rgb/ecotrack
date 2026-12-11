const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function dist(a, b) {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Length of a path. A point flagged `gap` starts a new piece (GPS lost or
 * paused), so the straight jump to it is not counted. */
export function pathLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) if (!pts[i].gap) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** Split a path at its gaps, for drawing. */
export function splitAtGaps(pts) {
  const out = [];
  let cur = [];
  for (const p of pts) {
    if (p.gap && cur.length) { out.push(cur); cur = []; }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out.filter((x) => x.length > 1);
}

/** Drop the first and last `m` metres of a route so a shared route doesn't
 * show where someone lives. */
export function trimEnds(pts, m) {
  if (!m || pts.length < 3) return pts;
  if (pathLength(pts) < m * 2.5) return [];
  let a = 0, acc = 0;
  while (a < pts.length - 1 && acc < m) { acc += dist(pts[a], pts[a + 1]); a++; }
  let b = pts.length - 1; acc = 0;
  while (b > a && acc < m) { acc += dist(pts[b], pts[b - 1]); b--; }
  return pts.slice(a, b + 1);
}

function project(p, o) {
  return {
    x: rad(p.longitude - o.longitude) * R * Math.cos(rad(o.latitude)),
    y: rad(p.latitude - o.latitude) * R,
  };
}

/** Move a coordinate dx metres east and dy metres north. */
export function offset(o, dx, dy) {
  return {
    latitude: o.latitude + deg(dy / R),
    longitude: o.longitude + deg(dx / (R * Math.cos(rad(o.latitude)))),
  };
}

export function polygonArea(pts) {
  if (!pts || pts.length < 3) return 0;
  const o = pts[0];
  const xy = pts.map((p) => project(p, o));
  let s = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    s += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(s) / 2;
}

export function convexHull(points) {
  const pts = points
    .map((p) => ({ latitude: p.latitude, longitude: p.longitude }))
    .sort((a, b) => a.longitude - b.longitude || a.latitude - b.latitude);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) =>
    (a.longitude - o.longitude) * (b.latitude - o.latitude) -
    (a.latitude - o.latitude) * (b.longitude - o.longitude);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].longitude, yi = poly[i].latitude;
    const xj = poly[j].longitude, yj = poly[j].latitude;
    const hit =
      yi > p.latitude !== yj > p.latitude &&
      p.longitude < ((xj - xi) * (p.latitude - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function centroid(pts) {
  const n = pts.length || 1;
  return {
    latitude: pts.reduce((s, p) => s + p.latitude, 0) / n,
    longitude: pts.reduce((s, p) => s + p.longitude, 0) / n,
  };
}

export function squareAround(c, areaM2) {
  const h = Math.sqrt(Math.max(areaM2, 4)) / 2;
  return [offset(c, -h, -h), offset(c, h, -h), offset(c, h, h), offset(c, -h, h)];
}

/**
 * Estimate the surface actually cleaned from the GPS segments recorded while
 * "Estoy limpiando" was on. Each segment counts as the larger of its convex
 * hull (when you sweep an area) or its length times a sweep width (when you
 * clean along a path).
 */
export const SWEEP_WIDTH_M = 3;
// Nobody cleans faster than this; caps GPS noise and generous drawings.
export const MAX_CLEAN_RATE_M2_PER_MIN = 60;
export function estimateCleaned(segments) {
  let area = 0;
  const hulls = [];
  for (const seg of segments) {
    if (!seg || seg.length < 2) continue;
    const lin = pathLength(seg) * SWEEP_WIDTH_M;
    const hull = convexHull(seg);
    const hullA = polygonArea(hull);
    area += Math.max(lin, hullA);
    if (hull.length >= 3 && hullA >= lin * 0.6) hulls.push(hull);
  }
  return { areaM2: Math.round(area), hulls };
}

export function downsample(pts, max = 600) {
  if (pts.length <= max) return pts;
  const step = pts.length / max;
  const out = [];
  for (let i = 0; i < max; i++) out.push(pts[Math.floor(i * step)]);
  out.push(pts[pts.length - 1]);
  return out;
}

export function regionFor(pts, pad = 1.4) {
  if (!pts.length) return null;
  const lats = pts.map((p) => p.latitude);
  const lons = pts.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLon + maxLon) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * pad, 0.003),
    longitudeDelta: Math.max((maxLon - minLon) * pad, 0.003),
  };
}

/* ---- Coverage grid -------------------------------------------------------
 * Cleaned surface inside a zone is stored as a set of 3 x 3 m cells (the
 * sweep width), so the same corner cleaned three times only counts once.
 */
export const CELL_M = SWEEP_WIDTH_M;
export const CELL_AREA = CELL_M * CELL_M;

export function cellKey(p, origin) {
  const q = project(p, origin);
  return `${Math.floor(q.x / CELL_M)}:${Math.floor(q.y / CELL_M)}`;
}

function cellCenter(ix, iy, origin) {
  return offset(origin, (ix + 0.5) * CELL_M, (iy + 0.5) * CELL_M);
}

/** Cells covered by cleaned polygons and by cleaning trails (sweep width). */
export function coverageCells(polygons, segments, origin, clipPoly) {
  const cells = new Set();
  const inClip = (c) => !clipPoly || pointInPolygon(c, clipPoly);
  for (const poly of polygons || []) {
    if (poly.length < 3) continue;
    const xy = poly.map((p) => project(p, origin));
    const minX = Math.floor(Math.min(...xy.map((q) => q.x)) / CELL_M), maxX = Math.floor(Math.max(...xy.map((q) => q.x)) / CELL_M);
    const minY = Math.floor(Math.min(...xy.map((q) => q.y)) / CELL_M), maxY = Math.floor(Math.max(...xy.map((q) => q.y)) / CELL_M);
    if ((maxX - minX) * (maxY - minY) > 200000) continue;
    for (let ix = minX; ix <= maxX; ix++)
      for (let iy = minY; iy <= maxY; iy++) {
        const c = cellCenter(ix, iy, origin);
        if (pointInPolygon(c, poly) && inClip(c)) cells.add(`${ix}:${iy}`);
      }
  }
  for (const seg of segments || []) {
    for (let i = 1; i < seg.length; i++) {
      const a = seg[i - 1], b = seg[i];
      const d = dist(a, b);
      const n = Math.max(1, Math.ceil(d / 2));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const p = { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
        if (inClip(p)) cells.add(cellKey(p, origin));
      }
    }
  }
  return cells;
}
