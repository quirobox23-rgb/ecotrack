// Lightweight stand-in used only for the browser preview: draws zones,
// routes and markers as SVG on a plain background (no map tiles).
import { createContext, forwardRef, useContext, useImperativeHandle, useRef, useState } from 'react';
import { View } from 'react-native';

const Ctx = createContext(null);
const W = 1000;

function makeProj(region, aspect) {
  const H = W * aspect;
  const lonScale = Math.cos((region.latitude * Math.PI) / 180);
  const spanX = region.longitudeDelta * lonScale;
  const spanY = Math.max(region.latitudeDelta, spanX * aspect);
  const sx = W / (spanY / aspect);
  return {
    H,
    p: (c) => [
      W / 2 + (c.longitude - region.longitude) * lonScale * sx,
      H / 2 - (c.latitude - region.latitude) * sx,
    ],
    inv: (x, y) => ({ latitude: region.latitude - (y - H / 2) / sx, longitude: region.longitude + (x - W / 2) / (lonScale * sx) }),
  };
}

const BG = { standard: '#E7EFE3', satellite: '#5F7A55', hybrid: '#5F7A55', terrain: '#E3E1CF' };
const MapView = forwardRef(function MapView({ style, initialRegion, children, onPress, onLongPress, mapType = 'standard' }, ref) {
  const [region, setRegion] = useState(initialRegion);
  const [pitch, setPitch] = useState(0);
  const [size, setSize] = useState({ w: 400, h: 400 });
  const svg = useRef(null);
  useImperativeHandle(ref, () => ({
    animateToRegion: (r) => r && setRegion(r),
    animateCamera: (c) => c && c.pitch != null && setPitch(c.pitch),
  }));
  const proj = makeProj(region, size.h / size.w || 1);
  const click = (e) => {
    const r = svg.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * proj.H;
    const coordinate = proj.inv(x, y);
    (e.shiftKey ? onLongPress : onPress)?.({ nativeEvent: { coordinate }, stopPropagation() {} });
  };
  return (
    <View style={[style, { backgroundColor: BG[mapType] || BG.standard, overflow: 'hidden' }]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <svg ref={svg} viewBox={`0 0 ${W} ${proj.H}`} width="100%" height="100%" onClick={click} style={{ position: 'absolute', inset: 0, transition: 'transform .6s', transform: pitch ? `perspective(700px) rotateX(${pitch * 0.7}deg) scale(1.25)` : 'none', transformOrigin: '50% 70%' }}>
        <defs>
          <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M60 0H0V60" fill="none" stroke="#D6E2D1" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={proj.H} fill="url(#grid)" opacity={mapType === 'standard' ? 1 : 0.35} />
        <path d={`M0 ${proj.H * 0.62} C ${W * 0.3} ${proj.H * 0.5}, ${W * 0.6} ${proj.H * 0.78}, ${W} ${proj.H * 0.66}`} stroke="#B9D4E6" strokeWidth="18" fill="none" />
        <path d={`M${W * 0.22} 0 L ${W * 0.4} ${proj.H}`} stroke="#fff" strokeWidth="10" fill="none" />
        <path d={`M0 ${proj.H * 0.3} L ${W} ${proj.H * 0.22}`} stroke="#fff" strokeWidth="8" fill="none" />
        <Ctx.Provider value={proj}>{children}</Ctx.Provider>
      </svg>
    </View>
  );
});
export default MapView;

const pts = (proj, coords) => coords.map((c) => proj.p(c).join(',')).join(' ');

export function Polygon({ coordinates, fillColor, strokeColor, strokeWidth = 1, onPress, lineDashPattern }) {
  const proj = useContext(Ctx);
  if (!coordinates || coordinates.length < 2) return null;
  return (
    <polygon
      points={pts(proj, coordinates)}
      fill={fillColor || 'none'}
      stroke={strokeColor}
      strokeWidth={strokeWidth * 1.5}
      strokeDasharray={lineDashPattern?.map((x) => x * 1.5).join(' ')}
      style={{ cursor: onPress ? 'pointer' : 'default' }}
      onClick={onPress ? (e) => { e.stopPropagation(); onPress(); } : undefined}
    />
  );
}

export function Polyline({ coordinates, strokeColor, strokeWidth = 1, lineDashPattern }) {
  const proj = useContext(Ctx);
  if (!coordinates || coordinates.length < 2) return null;
  return (
    <polyline
      points={pts(proj, coordinates)}
      fill="none"
      stroke={strokeColor}
      strokeWidth={strokeWidth * 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={lineDashPattern?.join(' ')}
    />
  );
}

const PIN = { red: '#D4553C', purple: '#6A4C9C', green: '#2F9E62', blue: '#2F6FD6' };
export function Marker({ coordinate, pinColor = 'red', onPress }) {
  const proj = useContext(Ctx);
  const [x, y] = proj.p(coordinate);
  return (
    <g transform={`translate(${x},${y})`} style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onPress?.(e); }}>
      <path d="M0 0 C -14 -22, -16 -40, 0 -42 C 16 -40, 14 -22, 0 0 Z" fill={PIN[pinColor] || pinColor} stroke="#fff" strokeWidth="3" />
      <circle cy="-28" r="6" fill="#fff" />
    </g>
  );
}
