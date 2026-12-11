import React, { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { buildSeed } from './seed';
import { CELL_AREA, centroid, convexHull, coverageCells, dist, pointInPolygon, polygonArea, squareAround } from './geo';
import { uid } from './format';
import { BADGES, earnedBadges } from './badges';

const KEY = 'ecotrack:v1';
const DRAFT_KEY = 'ecotrack:draft';
export const SCHEMA = 2;
// Fallback when location is not available (Madrid).
export const DEFAULT_CENTER = { latitude: 40.4153, longitude: -3.6845 };
const DAY = 86400000;

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export const DEFAULT_PREFS = {
  type: 'walk',
  routeMode: 'circular',
  presentation: false, // shows "Modo demo" when starting an activity
  privacyTrimM: 200, // metres hidden at the start and end of shared routes
  weeklyGoal: 3,
  safetyAck: false,
};

/* ---- Zones -------------------------------------------------------------- */

export function zoneCleanedM2(z) {
  return Math.min(z.areaM2, (z.baseCleanedM2 || 0) + (z.cells?.length || 0) * CELL_AREA);
}

/**
 * A zone's state comes from how much of it is covered and how long ago it was
 * last cleaned: clean zones slowly turn partial again (21 days) and partial
 * ones go back to pending (45 days), so there's always a reason to return.
 */
export function zoneStatus(z, now = Date.now()) {
  const pct = zoneCleanedM2(z) / z.areaM2;
  let st = pct >= 0.7 ? 'clean' : pct > 0.02 ? 'partial' : 'pending';
  const age = z.lastCleanedAt ? (now - new Date(z.lastCleanedAt).getTime()) / DAY : Infinity;
  if (st === 'clean' && age > 21) st = 'partial';
  else if (st === 'partial' && age > 45) st = 'pending';
  return st;
}
export const zoneAgeDays = (z) => (z.lastCleanedAt ? Math.floor((Date.now() - new Date(z.lastCleanedAt).getTime()) / DAY) : null);

/** Zone a cleaning belongs to. A requested zone is only used when the cleaning
 * actually happened in or next to it (150 m). */
function findZone(zones, pts, requestedId) {
  const mid = centroid(pts);
  const req = requestedId && zones.find((z) => z.id === requestedId);
  if (req && (pointInPolygon(mid, req.polygon) || req.polygon.some((p) => dist(p, mid) < 150))) return req;
  return zones.find((z) => pointInPolygon(mid, z.polygon)) || zones.find((z) => pts.some((p) => pointInPolygon(p, z.polygon)));
}

export function applyCleaning(state, activity) {
  const c = activity.cleaned;
  if (activity.demo || !c || !c.areaM2) return { state, result: null };
  const shapes = [...(c.polygons || []), ...(c.segments || [])];
  const allPts = shapes.flat();
  if (!allPts.length) return { state, result: null };
  const origin = state.center;

  let zones = state.zones.map((z) => ({ ...z }));
  let zone = findZone(zones, allPts, activity.zoneId);
  const entry = {
    id: uid(),
    user: state.user.name,
    date: activity.date,
    areaM2: c.areaM2,
    wasteKg: activity.wasteKg || 0,
    note: activity.note || '',
    activityId: activity.id,
    verification: activity.verification,
    continues: activity.continues || null,
    thanks: 0,
    mine: true,
  };

  let before = null;
  if (zone) {
    before = zoneStatus(zone);
    const cells = new Set(zone.cells || []);
    const prevCount = cells.size;
    coverageCells(c.polygons, c.segments, origin, zone.polygon).forEach((k) => cells.add(k));
    entry.newM2 = (cells.size - prevCount) * CELL_AREA;
    zone.cells = [...cells];
    zone.history = [entry, ...zone.history];
    zone.lastCleanedAt = activity.date;
  } else {
    let poly = convexHull(allPts);
    if (poly.length < 3 || polygonArea(poly) < c.areaM2 * 0.5) poly = squareAround(centroid(allPts), c.areaM2);
    const cells = [...coverageCells(c.polygons, c.segments, origin, poly)];
    entry.newM2 = cells.length * CELL_AREA;
    zone = {
      id: uid(),
      name: activity.zoneName || 'Zona nueva',
      polygon: poly,
      // The new zone is drawn a bit larger than what was cleaned, so it
      // starts as "partial" unless the cleaning really covered it.
      areaM2: Math.max(Math.round(polygonArea(poly) * 1.3), c.areaM2),
      baseCleanedM2: 0,
      cells,
      lastCleanedAt: activity.date,
      history: [entry],
    };
    zones = [zone, ...zones];
  }

  // Non-hazardous reports inside the cleaned surface (or within 15 m of a
  // cleaning trail) are marked as cleaned.
  const points = state.points.map((p) => {
    if (p.cleaned || p.hazardous) return p;
    const hit =
      (c.polygons || []).some((poly) => pointInPolygon(p.coord, poly)) ||
      (c.segments || []).some((seg) => seg.some((q) => dist(q, p.coord) < 15));
    return hit ? { ...p, cleaned: true, cleanedBy: state.user.name, cleanedAt: activity.date } : p;
  });

  const after = zoneStatus(zone);
  return {
    state: { ...state, zones, points },
    result: { zoneId: zone.id, zoneName: zone.name, before, after, newM2: entry.newM2, isNew: before == null, entryId: entry.id },
  };
}

/* ---- Reducer ------------------------------------------------------------ */

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD':
      return action.state;
    case 'ADD_ACTIVITY': {
      const prevBadges = earnedBadges(state).map((b) => b.key);
      const { state: next, result } = applyCleaning(state, action.activity);
      const activity = { ...action.activity, zoneId: result?.zoneId || action.activity.zoneId };
      const hazards = (action.activity.hazards || []).map((h) => ({
        id: uid(), coord: h.coord, hazardous: true, hazardType: h.type, waste: {}, note: h.note || action.activity.note || '',
        date: action.activity.date, user: state.user.name, photos: {}, cleaned: false, demo: !!action.activity.demo,
      }));
      const s2 = {
        ...next,
        points: [...hazards, ...next.points],
        activities: [activity, ...state.activities],
        prefs: { ...state.prefs, type: activity.type === 'spot' ? state.prefs.type : activity.type, routeMode: activity.routeMode || state.prefs.routeMode },
      };
      const newBadges = earnedBadges(s2).filter((b) => !prevBadges.includes(b.key)).map((b) => b.key);
      return { ...s2, lastResult: { activityId: activity.id, ...(result || {}), newBadges } };
    }
    case 'CLEAR_RESULT':
      return { ...state, lastResult: null };
    case 'ADD_POINT':
      return { ...state, points: [action.point, ...state.points] };
    case 'CLEAN_POINT':
      return {
        ...state,
        points: state.points.map((p) =>
          p.id === action.id ? { ...p, cleaned: true, cleanedBy: state.user.name, cleanedAt: new Date().toISOString() } : p
        ),
      };
    case 'THANK': {
      const zones = state.zones.map((z) =>
        z.id !== action.zoneId
          ? z
          : { ...z, history: z.history.map((h) => (h.id === action.entryId ? { ...h, thanks: (h.thanks || 0) + (h.thankedByMe ? -1 : 1), thankedByMe: !h.thankedByMe } : h)) }
      );
      return { ...state, zones };
    }
    case 'UPDATE_USER':
      return { ...state, user: { ...state.user, ...action.user } };
    case 'SET_PREFS':
      return { ...state, prefs: { ...state.prefs, ...action.prefs } };
    case 'TOGGLE_FOLLOW': {
      const f = state.following.includes(action.name)
        ? state.following.filter((n) => n !== action.name)
        : [...state.following, action.name];
      return { ...state, following: f };
    }
    case 'TOGGLE_GROUP': {
      const g = state.joinedGroups.includes(action.id)
        ? state.joinedGroups.filter((n) => n !== action.id)
        : [...state.joinedGroups, action.id];
      return { ...state, joinedGroups: g };
    }
    case 'ADD_EVENT':
      return { ...state, events: [action.event, ...state.events] };
    case 'TOGGLE_GOING':
      return {
        ...state,
        events: state.events.map((e) => {
          if (e.id !== action.id) return e;
          const me = state.user.name;
          return { ...e, going: e.going.includes(me) ? e.going.filter((n) => n !== me) : [...e.going, me] };
        }),
      };
    case 'TOGGLE_ROLE': {
      const roles = { ...(state.myRoles || {}) };
      const cur = roles[action.groupId] || [];
      roles[action.groupId] = cur.includes(action.role) ? cur.filter((r) => r !== action.role) : [...cur, action.role];
      return { ...state, myRoles: roles };
    }
    default:
      return state;
  }
}

/* ---- Loading and saving ------------------------------------------------- */

/** Bring data saved by an older version up to the current shape. */
export function migrate(s) {
  if (!s) return s;
  if ((s.version || 1) >= SCHEMA) return { ...s, prefs: { ...DEFAULT_PREFS, ...s.prefs } };
  const seed = buildSeed(s.center || DEFAULT_CENTER);
  return {
    ...seed,
    ...s,
    version: SCHEMA,
    prefs: { ...DEFAULT_PREFS, ...s.prefs },
    zones: s.zones.map((z) => ({
      ...z,
      baseCleanedM2: z.baseCleanedM2 ?? z.cleanedM2 ?? 0,
      cells: z.cells || [],
      lastCleanedAt: z.lastCleanedAt || z.history?.[0]?.date || null,
    })),
    points: s.points.map((p) => (p.hazardous && !p.hazardType ? { ...p, hazardType: 'other', waste: {} } : p)),
    groups: seed.groups,
    events: seed.events,
    onboarded: true,
  };
}

async function locateOnce(ask) {
  try {
    const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;
    const last = await Location.getLastKnownPositionAsync();
    if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise((r) => setTimeout(() => r(null), 7000)),
    ]);
    return pos ? { latitude: pos.coords.latitude, longitude: pos.coords.longitude } : null;
  } catch {
    return null;
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null);
  const [ready, setReady] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  // Only write once we know what's on disk, so a failed read can never
  // overwrite real data with the example data.
  const canSave = useRef(false);
  const [storageError, setStorageError] = useState(null);

  useEffect(() => {
    (async () => {
      let raw;
      try {
        raw = await AsyncStorage.getItem(KEY);
      } catch (e) {
        setStorageError('No se han podido leer tus datos. Cierra y vuelve a abrir la app; no se guardará nada hasta entonces.');
        dispatch({ type: 'LOAD', state: { ...buildSeed(DEFAULT_CENTER), prefs: DEFAULT_PREFS } });
        setReady(true);
        return;
      }
      if (raw == null) {
        setNeedsOnboarding(true);
        setReady(true);
        return;
      }
      let saved = null;
      try {
        saved = migrate(JSON.parse(raw));
      } catch {
        // Keep the unreadable copy instead of throwing it away.
        try { await AsyncStorage.setItem(`${KEY}:corrupt:${Date.now()}`, raw); } catch {}
        setStorageError('Tus datos guardados estaban dañados. Hemos guardado una copia y empezado de nuevo.');
        saved = { ...buildSeed((await locateOnce(false)) || DEFAULT_CENTER), prefs: DEFAULT_PREFS, onboarded: true };
      }
      canSave.current = true;
      dispatch({ type: 'LOAD', state: saved });
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!canSave.current || !state) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch((e) => {
      console.warn('ECO TRACK: no se pudo guardar', e);
      setStorageError('No se ha podido guardar el último cambio. Puede que el teléfono no tenga espacio.');
    });
  }, [state]);

  /** First launch: called from the welcome screens, after explaining why. */
  const finishOnboarding = async () => {
    const here = (await locateOnce(true)) || DEFAULT_CENTER;
    canSave.current = true;
    dispatch({ type: 'LOAD', state: { ...buildSeed(here), prefs: DEFAULT_PREFS, onboarded: true } });
    setNeedsOnboarding(false);
  };

  const resetDemo = async () => {
    const here = (await locateOnce(false)) || state?.center || DEFAULT_CENTER;
    await clearDraft();
    dispatch({ type: 'LOAD', state: { ...buildSeed(here), prefs: { ...DEFAULT_PREFS, ...state.prefs }, onboarded: true } });
  };

  return (
    <Ctx.Provider value={{ state, dispatch, ready, needsOnboarding, finishOnboarding, resetDemo, storageError, clearStorageError: () => setStorageError(null) }}>
      {children}
    </Ctx.Provider>
  );
}

/* ---- Activity in progress ----------------------------------------------- */

export const saveDraft = (d) => AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(d)).catch(() => {});
export const clearDraft = () => AsyncStorage.removeItem(DRAFT_KEY).catch(() => {});
export async function loadDraft() {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ---- Stats -------------------------------------------------------------- */

const weekStart = (d) => {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Monday = 0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x.getTime();
};

/** Activities this week and consecutive weeks (ending this week or last) that met the goal. */
export function weekly(state) {
  const goal = state.prefs?.weeklyGoal || 3;
  const real = state.activities.filter((a) => !a.demo);
  const byWeek = {};
  real.forEach((a) => { const w = weekStart(a.date); byWeek[w] = (byWeek[w] || 0) + 1; });
  const now = weekStart(Date.now());
  const thisWeek = byWeek[now] || 0;
  let streak = 0;
  let w = thisWeek >= goal ? now : now - 7 * DAY;
  while ((byWeek[w] || 0) >= goal) { streak++; w -= 7 * DAY; }
  return { goal, thisWeek, streak };
}

export function useTotals() {
  const { state } = useStore();
  return totals(state);
}

export function totals(state) {
  const acts = state.activities.filter((a) => !a.demo);
  const mine = {
    count: acts.length,
    distanceM: acts.reduce((s, a) => s + (a.distanceM || 0), 0),
    durationS: acts.reduce((s, a) => s + (a.durationS || 0), 0),
    cleanedM2: acts.reduce((s, a) => s + (a.cleaned?.areaM2 || 0), 0),
    wasteKg: acts.reduce((s, a) => s + (a.wasteKg || 0), 0),
    items: acts.reduce((s, a) => s + Object.values(a.items || {}).reduce((x, y) => x + y, 0), 0),
    byWaste: acts.reduce((m, a) => {
      Object.entries(a.waste || {}).forEach(([k, v]) => (m[k] = (m[k] || 0) + v));
      return m;
    }, {}),
  };
  const statuses = state.zones.map((z) => zoneStatus(z));
  const collective = {
    clean: statuses.filter((s) => s === 'clean').length,
    partial: statuses.filter((s) => s === 'partial').length,
    pending: statuses.filter((s) => s !== 'clean').length,
    openPoints: state.points.filter((p) => !p.cleaned && !p.demo).length,
    cleanedM2: state.zones.reduce((s, z) => s + zoneCleanedM2(z), 0),
    wasteKg: state.zones.reduce((s, z) => s + z.history.reduce((t, h) => t + (h.wasteKg || 0), 0), 0),
    participants: state.participantsBase + (acts.length ? 1 : 0),
  };
  return { mine, collective };
}

export { BADGES };
