// Native map: MapLibre with OpenStreetMap data (no API key, no account, no cost).
// It keeps the small part of the react-native-maps API the screens use
// (MapView, Marker, Polygon, Polyline with {latitude, longitude} coordinates),
// so the screens don't need to know which map engine is underneath.
import { createContext, forwardRef, useContext, useId, useImperativeHandle, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Camera, GeoJSONSource, Layer, Map as MLMap, Marker as MLMarker, NativeUserLocation } from '@maplibre/maplibre-react-native';

const OSM = '© OpenStreetMap contributors';

// Free map styles. OpenFreeMap: OSM vector map with 3D buildings, no key or limits.
const STYLES = {
  standard: 'https://tiles.openfreemap.org/styles/liberty',
  satellite: rasterStyle(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    'Imágenes © Esri, Maxar, Earthstar Geographics',
    19
  ),
  terrain: rasterStyle('https://tile.opentopomap.org/{z}/{x}/{y}.png', `© OpenTopoMap (CC-BY-SA) · ${OSM}`, 17),
};
STYLES.hybrid = STYLES.satellite;

function rasterStyle(url, attribution, maxzoom) {
  return {
    version: 8,
    sources: { base: { type: 'raster', tiles: [url], tileSize: 256, maxzoom, attribution } },
    layers: [{ id: 'base', type: 'raster', source: 'base' }],
  };
}

const ll = (c) => [c.longitude, c.latitude];
const coordOf = (lngLat) => ({ latitude: lngLat[1], longitude: lngLat[0] });

function boundsOf(region) {
  const dLat = region.latitudeDelta / 2;
  const dLng = region.longitudeDelta / 2;
  return [region.longitude - dLng, region.latitude - dLat, region.longitude + dLng, region.latitude + dLat];
}

// Tappable polygons register here, so a tap on the map can find them.
const PressCtx = createContext(null);

const MapView = forwardRef(function MapView(
  { style, initialRegion, mapType = 'standard', showsUserLocation, onPress, onLongPress, onPanDrag, onRegionChangeComplete, children },
  ref
) {
  const map = useRef(null);
  const camera = useRef(null);
  const ctx = useRef({ pressables: new Map(), markerTap: 0 }).current;

  useImperativeHandle(ref, () => ({
    async animateCamera({ center, zoom, pitch, heading }, opts = {}) {
      const c = center ? ll(center) : await map.current?.getCenter();
      if (!c) return;
      camera.current?.easeTo({
        center: c,
        ...(zoom != null ? { zoom } : {}),
        ...(pitch != null ? { pitch } : {}),
        ...(heading != null ? { bearing: heading } : {}),
        duration: opts.duration ?? 500,
      });
    },
    animateToRegion(region, duration = 500) {
      camera.current?.fitBounds(boundsOf(region), { duration });
    },
  }));

  // Only the first region counts, as in react-native-maps.
  const initialViewState = useMemo(() => (initialRegion ? { bounds: boundsOf(initialRegion) } : undefined), []);

  async function handlePress(e) {
    if (Date.now() - ctx.markerTap < 400) return; // a marker took this tap
    const { lngLat, point } = e.nativeEvent;
    if (ctx.pressables.size && map.current) {
      try {
        const hits = await map.current.queryRenderedFeatures(point, { layers: [...ctx.pressables.keys()] });
        const hit = hits.find((f) => ctx.pressables.has(f.properties?.layerId));
        if (hit) return ctx.pressables.get(hit.properties.layerId)();
      } catch {}
    }
    onPress?.({ nativeEvent: { coordinate: coordOf(lngLat) }, stopPropagation() {} });
  }

  return (
    <PressCtx.Provider value={ctx}>
      <MLMap
        ref={map}
        style={style}
        mapStyle={STYLES[mapType] || STYLES.standard}
        compass={false}
        logo={false}
        attributionPosition={{ bottom: 6, left: 6 }}
        onPress={handlePress}
        onLongPress={onLongPress && ((e) => onLongPress({ nativeEvent: { coordinate: coordOf(e.nativeEvent.lngLat) } }))}
        onRegionWillChange={onPanDrag && ((e) => e.nativeEvent.userInteraction && onPanDrag())}
        onRegionDidChange={onRegionChangeComplete && ((e) => onRegionChangeComplete(coordOf(e.nativeEvent.center)))}
      >
        <Camera ref={camera} initialViewState={initialViewState} />
        {children}
        {showsUserLocation && <NativeUserLocation />}
      </MLMap>
    </PressCtx.Provider>
  );
});

export default MapView;

const useLayerId = (prefix) => prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
// Style-spec dashes are measured in line widths, react-native-maps' in pixels.
const dash = (p, w) => p.map((n) => Math.max(0.5, n / Math.max(1, w)));

export function Polyline({ coordinates, strokeColor = '#000', strokeWidth = 1, lineDashPattern, lineCap = 'round' }) {
  const id = useLayerId('pl');
  if (!coordinates || coordinates.length < 2) return null;
  const data = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coordinates.map(ll) } };
  const dashed = lineDashPattern && lineDashPattern.length;
  return (
    <GeoJSONSource id={id} data={data}>
      <Layer
        id={`${id}-l`}
        type="line"
        layout={{ 'line-cap': dashed ? 'butt' : lineCap, 'line-join': 'round' }}
        paint={{ 'line-color': strokeColor, 'line-width': strokeWidth, ...(dashed ? { 'line-dasharray': dash(lineDashPattern, strokeWidth) } : {}) }}
      />
    </GeoJSONSource>
  );
}

export function Polygon({ coordinates, fillColor = 'rgba(0,0,0,0.2)', strokeColor = '#000', strokeWidth = 1, lineDashPattern, tappable, onPress }) {
  const id = useLayerId('pg');
  const ctx = useContext(PressCtx);
  const fillId = `${id}-f`;
  if (ctx) {
    if (tappable && onPress) ctx.pressables.set(fillId, onPress);
    else ctx.pressables.delete(fillId);
  }
  if (!coordinates || coordinates.length < 3) return null;
  const ring = coordinates.map(ll);
  ring.push(ring[0]);
  const data = { type: 'Feature', properties: { layerId: fillId }, geometry: { type: 'Polygon', coordinates: [ring] } };
  const dashed = lineDashPattern && lineDashPattern.length;
  return (
    <GeoJSONSource id={id} data={data}>
      <Layer id={fillId} type="fill" paint={{ 'fill-color': fillColor }} />
      <Layer
        id={`${id}-l`}
        type="line"
        layout={{ 'line-join': 'round' }}
        paint={{ 'line-color': strokeColor, 'line-width': strokeWidth, ...(dashed ? { 'line-dasharray': dash(lineDashPattern, strokeWidth) } : {}) }}
      />
    </GeoJSONSource>
  );
}

const PIN = { red: '#D64541', purple: '#7B4BB7', green: '#2F9E62', blue: '#2F6FD6' };

export function Marker({ coordinate, pinColor = 'red', onPress }) {
  const ctx = useContext(PressCtx);
  if (!coordinate) return null;
  return (
    <MLMarker
      lngLat={ll(coordinate)}
      anchor="bottom"
      onPress={() => {
        if (ctx) ctx.markerTap = Date.now();
        onPress?.({ stopPropagation() {} });
      }}
    >
      <View style={{ alignItems: 'center' }}>
        <Ionicons name="location" size={34} color={PIN[pinColor] || pinColor} />
      </View>
    </MLMarker>
  );
}
