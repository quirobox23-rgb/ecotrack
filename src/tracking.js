import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

/**
 * GPS recording that keeps going with the screen locked or the app in the
 * background (Android: a foreground service with a notification, which needs
 * no "allow all the time" permission because the user starts it on screen).
 *
 * While the activity screen is alive, points go straight to it. If Android
 * killed the app's screen but the service survived, points are queued in
 * storage and merged into the draft when the app opens again.
 */
export const TRACK_TASK = 'ecotrack-track';
const QUEUE_KEY = 'ecotrack:trackqueue';

let listener = null;
let watchSub = null;
let chain = Promise.resolve();

const toPoint = (loc) => ({
  latitude: loc.coords.latitude,
  longitude: loc.coords.longitude,
  altitude: loc.coords.altitude,
  accuracy: loc.coords.accuracy || 0,
  t: loc.timestamp || Date.now(),
});

function enqueue(points) {
  chain = chain
    .then(async () => {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      const q = raw ? JSON.parse(raw) : [];
      q.push(...points);
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    })
    .catch(() => {});
  return chain;
}

// Must run when the JS bundle loads (index.js imports this file), so the
// task exists even when Android starts the app without a screen.
if (Platform.OS !== 'web') {
  TaskManager.defineTask(TRACK_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const pts = data.locations.map(toPoint).sort((a, b) => a.t - b.t);
    if (listener) pts.forEach((p) => listener(p));
    else await enqueue(pts);
  });
}

/** Points recorded while no screen was listening (oldest first), and clears them. */
export async function takeQueued() {
  await chain;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    await AsyncStorage.removeItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const clearQueued = () => AsyncStorage.removeItem(QUEUE_KEY).catch(() => {});

export async function isTracking() {
  if (Platform.OS === 'web') return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(TRACK_TASK);
  } catch {
    return false;
  }
}

/**
 * Start recording and send each point to onPoint.
 * Returns 'background' when it survives a locked screen, 'foreground' when it
 * only works with the app open (Expo Go, or the phone refused the service).
 */
export async function startTracking(onPoint) {
  listener = onPoint;
  if (await isTracking()) return 'background'; // still running from before
  try {
    await Location.startLocationUpdatesAsync(TRACK_TASK, {
      accuracy: Location.Accuracy.High,
      distanceInterval: 3,
      timeInterval: 2000,
      activityType: Location.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'ECO TRACK está grabando tu ruta',
        notificationBody: 'Puedes bloquear el móvil. Toca aquí para volver a la app.',
        notificationColor: '#1E4D3A',
        killServiceOnDestroy: false,
      },
    });
    return 'background';
  } catch (e) {
    console.warn('Background tracking unavailable, using foreground GPS', e);
    watchSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 3, timeInterval: 2000 },
      (loc) => listener && listener(toPoint(loc))
    );
    return 'foreground';
  }
}

/** The screen goes away but the recording goes on (points get queued). */
export function detachTracking() {
  listener = null;
}

export async function stopTracking() {
  listener = null;
  watchSub?.remove?.();
  watchSub = null;
  if (await isTracking()) {
    try {
      await Location.stopLocationUpdatesAsync(TRACK_TASK);
    } catch {}
  }
  await clearQueued();
}
