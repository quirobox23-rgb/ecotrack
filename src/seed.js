import { offset, polygonArea } from './geo';

const DAY = 86400000;
const ago = (days, h = 0) => new Date(Date.now() - days * DAY - h * 3600000).toISOString();

// Irregular polygon around a point, dx/dy in metres from the map centre.
function blob(c, dx, dy, w, h, seed) {
  const o = offset(c, dx, dy);
  const n = 7;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.78 + 0.22 * Math.abs(Math.sin(seed * 3.1 + i * 1.7));
    pts.push(offset(o, Math.cos(a) * w * k, Math.sin(a) * h * k));
  }
  return pts;
}

function walkPath(c, dx, dy, steps, len, seed) {
  let p = offset(c, dx, dy);
  let heading = seed;
  const out = [p];
  for (let i = 0; i < steps; i++) {
    heading += Math.sin(seed + i * 0.9) * 0.5;
    p = offset(p, Math.cos(heading) * len, Math.sin(heading) * len);
    out.push(p);
  }
  return out;
}

export const PEOPLE = [
  { id: 'u1', name: 'Marta Gil', color: '#2F9E62' },
  { id: 'u2', name: 'Javi Ruiz', color: '#2F6FD6' },
  { id: 'u3', name: 'Nerea Sanz', color: '#C2577A' },
  { id: 'u4', name: 'Luis Pardo', color: '#E39B2D' },
  { id: 'u5', name: 'Aitana Mora', color: '#6A4C9C' },
];

export function buildSeed(center) {
  const z = (id, name, poly, _status, history) => {
    const areaM2 = Math.round(polygonArea(poly));
    // History entries are given as a fraction of the zone so the seed stays
    // consistent wherever it is placed.
    const hist = history.map((e) => ({ ...e, areaM2: Math.round((e.frac * areaM2) / 10) * 10 }));
    const cleanedM2 = hist.reduce((s, e) => s + e.areaM2, 0);
    return {
      id, name, polygon: poly, areaM2,
      baseCleanedM2: cleanedM2, // example history, not drawn as cells
      cells: [],
      lastCleanedAt: hist[0]?.date || null,
      history: hist,
    };
  };
  const h = (user, days, frac, wasteKg, note) => ({
    id: Math.random().toString(36).slice(2), user, date: ago(days, 3), frac, wasteKg, note, thanks: Math.floor(days * 1.7) % 6, verification: 'evidence',
  });

  const zones = [
    z('z1', 'Ribera del arroyo', blob(center, -420, 180, 160, 70, 1), 'clean', [
      h('Marta Gil', 2, 0.5, 9.5, 'Quedan dos sacos junto al puente, ya avisado al ayuntamiento.'),
      h('Javi Ruiz', 9, 0.3, 4, ''),
    ]),
    z('z2', 'Pinar norte', blob(center, 120, 520, 220, 140, 2), 'partial', [
      h('Nerea Sanz', 4, 0.35, 6.5, 'Limpiado hasta la fuente. Falta la parte alta del sendero.'),
    ]),
    z('z3', 'Parque del barrio', blob(center, 260, -140, 110, 90, 3), 'clean', [
      h('Luis Pardo', 1, 0.85, 3, 'Muchas colillas cerca de los bancos.'),
    ]),
    z('z4', 'Senda de la fuente', blob(center, -260, -380, 140, 80, 4), 'pending', []),
    z('z5', 'Merendero', blob(center, 560, 120, 90, 70, 5), 'partial', [
      h('Aitana Mora', 6, 0.4, 7, 'Mucho vidrio roto. Llevad guantes gruesos.'),
    ]),
    z('z6', 'Solar junto a la vía', blob(center, -120, 420, 100, 60, 6), 'pending', []),
    z('z7', 'Plaza de la estación', blob(center, 40, 140, 70, 55, 7), 'clean', [
      h('Javi Ruiz', 26, 0.9, 5, 'Plaza limpia. Hay que volver cada pocas semanas: se ensucia los fines de semana.'),
    ]),
  ];

  const points = [
    { id: 'p1', coord: offset(center, -240, -330), waste: { plastic: 3, glass: 1 }, hazardous: false, note: 'Bolsas y botellas al pie del muro.', date: ago(3), user: 'Javi Ruiz', photos: {}, cleaned: false },
    { id: 'p2', coord: offset(center, -100, 440), waste: { bulky: 20 }, hazardous: false, note: 'Un colchón y restos de muebles. Hace falta furgoneta.', date: ago(5), user: 'Nerea Sanz', photos: {}, cleaned: false },
    { id: 'p3', coord: offset(center, 300, 560), waste: {}, hazardType: 'asbestos', hazardous: true, note: 'Placas que parecen fibrocemento. No tocar, aviso a las autoridades.', date: ago(1), user: 'Marta Gil', photos: {}, cleaned: false },
    { id: 'p4', coord: offset(center, 520, 90), waste: { glass: 2 }, hazardous: false, note: 'Cristales en la zona de mesas.', date: ago(0, 5), user: 'Luis Pardo', photos: {}, cleaned: false },
  ];

  const communityRoutes = [
    { id: 'r1', user: 'Marta Gil', coords: walkPath(center, -600, 120, 26, 40, 0.3) },
    { id: 'r2', user: 'Luis Pardo', coords: walkPath(center, 80, -300, 22, 35, 1.6) },
    { id: 'r3', user: 'Nerea Sanz', coords: walkPath(center, -50, 300, 24, 38, 0.9) },
  ];

  const feed = [
    { id: 'f1', user: 'Luis Pardo', type: 'dog', date: ago(1, 2), distanceM: 3400, durationS: 2700, cleanedM2: 4100, wasteKg: 3, place: 'Parque del barrio', likes: 12 },
    { id: 'f2', user: 'Marta Gil', type: 'run', date: ago(2, 1), distanceM: 8200, durationS: 2950, cleanedM2: 5200, wasteKg: 9.5, place: 'Ribera del arroyo', likes: 31 },
    { id: 'f3', user: 'Nerea Sanz', type: 'hike', date: ago(4), distanceM: 11600, durationS: 12400, cleanedM2: 3100, wasteKg: 6.5, place: 'Pinar norte', likes: 18 },
    { id: 'f4', user: 'Aitana Mora', type: 'walk', date: ago(6), distanceM: 4100, durationS: 4300, cleanedM2: 1200, wasteKg: 7, place: 'Merendero', likes: 9 },
    { id: 'f5', user: 'Javi Ruiz', type: 'bike', date: ago(9), distanceM: 21500, durationS: 4700, cleanedM2: 2800, wasteKg: 4, place: 'Ribera del arroyo', likes: 7 },
  ];

  const challenges = [
    { id: 'c1', title: '500 kg este mes', desc: 'Entre todo el barrio, recoger 500 kg de residuos antes de fin de mes.', unit: 'kg', base: 312, goal: 500, metric: 'kg' },
    { id: 'c2', title: 'Ribera limpia', desc: 'Dejar en verde todas las zonas junto al agua.', unit: 'm²', base: 8000, goal: 20000, metric: 'm2' },
    { id: 'c3', title: 'Paseos que suman', desc: '100 paseos con perro en los que se recoja algo.', unit: 'paseos', base: 64, goal: 100, metric: 'dog' },
  ];

  const groups = [
    { id: 'g1', name: 'Runners del Pinar', members: 24, zoneId: 'z2', carers: ['Nerea Sanz'] },
    { id: 'g2', name: 'Perros y paseos limpios', members: 41, zoneId: 'z3', carers: ['Luis Pardo'] },
    { id: 'g3', name: 'Brigada del arroyo', members: 13, zoneId: 'z1', carers: ['Marta Gil', 'Javi Ruiz'] },
  ];

  // Upcoming meet-ups (dates relative to today).
  const at = (days, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const events = [
    { id: 'e1', groupId: 'g3', zoneId: 'z1', title: 'Limpieza de la ribera', date: at(5, 10, 30), needs: ['Guantes', 'Sacos'], going: ['Marta Gil', 'Javi Ruiz', 'Aitana Mora'], organizer: 'Marta Gil' },
    { id: 'e2', groupId: 'g1', zoneId: 'z2', title: 'Rodaje + parte alta del sendero', date: at(4, 9), needs: ['Guantes'], going: ['Nerea Sanz'], organizer: 'Nerea Sanz' },
    { id: 'e3', groupId: null, zoneId: 'z6', pointId: 'p2', title: 'Retirar colchón y muebles', date: at(2, 18), needs: ['Furgoneta', '2 personas'], going: ['Nerea Sanz'], organizer: 'Nerea Sanz', help: true },
  ];

  return {
    version: 2,
    center,
    user: { name: 'Tú', joined: new Date().toISOString() },
    zones,
    points,
    communityRoutes,
    feed,
    following: ['Marta Gil', 'Luis Pardo'],
    challenges,
    groups,
    events,
    joinedGroups: [],
    myRoles: {},
    participantsBase: 37,
    activities: [],
  };
}
