import { WASTE, itemInfo, typeInfo } from './theme';
import { centroid, trimEnds } from './geo';

const esc = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * One row per real activity, documented columns, so associations or a
 * council can load it in a spreadsheet. Positions are the centre of the
 * cleaned surface (never the route), rounded to ~100 m.
 */
export function activitiesCsv(state) {
  const cats = WASTE.map((w) => w.key);
  const itemKeys = WASTE.flatMap((w) => w.items.map((i) => i.key));
  const head = [
    'fecha', 'tipo', 'entorno', 'personas', 'duracion_min', 'minutos_limpiando', 'distancia_m', 'superficie_limpiada_m2', 'metodo_superficie',
    'kg_total', 'metodo_peso', ...cats.map((c) => `kg_${c}`), ...itemKeys.map((k) => `n_${itemInfo(k).code}`),
    'peligrosos', 'verificacion', 'zona', 'lat_aprox', 'lon_aprox', 'nota',
  ];
  const rows = state.activities.filter((a) => !a.demo).map((a) => {
    const pts = [...(a.cleaned?.polygons || []).flat(), ...(a.cleaned?.segments || []).flat()];
    const c = pts.length ? centroid(pts) : null;
    return [
      a.date, typeInfo(a.type).label, a.environment || '', a.participants || 1, Math.round((a.durationS || 0) / 60), Math.round((a.cleaningS || 0) / 60),
      a.distanceM || 0, a.cleaned?.areaM2 || 0, a.cleaned?.method || '', a.wasteKg || 0, a.kgMethod || 'estimated',
      ...cats.map((k) => a.waste?.[k] || 0), ...itemKeys.map((k) => a.items?.[k] || 0),
      (a.hazards || []).map((h) => h.type).join('|'), a.verification || 'none',
      state.zones.find((z) => z.id === a.zoneId)?.name || '',
      c ? c.latitude.toFixed(3) : '', c ? c.longitude.toFixed(3) : '', a.note || '',
    ];
  });
  return [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}

/** GeoJSON with zones, open reports and your routes (start/end trimmed). */
export function mapGeoJson(state) {
  const ring = (poly) => [...poly, poly[0]].map((p) => [p.longitude, p.latitude]);
  const features = [
    ...state.zones.map((z) => ({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring(z.polygon)] },
      properties: { kind: 'zone', name: z.name, area_m2: z.areaM2, last_cleaned: z.lastCleanedAt, interventions: z.history.length },
    })),
    ...state.points.filter((p) => !p.demo).map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.coord.longitude, p.coord.latitude] },
      properties: { kind: p.hazardous ? 'hazard' : 'litter', hazard_type: p.hazardType || null, cleaned: !!p.cleaned, date: p.date },
    })),
    ...state.activities.filter((a) => !a.demo && (a.route || []).length > 1).map((a) => {
      const r = trimEnds(a.route, state.prefs?.privacyTrimM || 0);
      return r.length > 1
        ? { type: 'Feature', geometry: { type: 'LineString', coordinates: r.map((p) => [p.longitude, p.latitude]) }, properties: { kind: 'route', date: a.date, type: a.type } }
        : null;
    }).filter(Boolean),
  ];
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 1);
}
