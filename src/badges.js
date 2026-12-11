// Badges earned from what the app already measures. Only real (non-demo)
// activities count. `progress` returns [current, target].
const real = (s) => s.activities.filter((a) => !a.demo);
const sum = (arr, f) => arr.reduce((t, x) => t + (f(x) || 0), 0);

export const BADGES = [
  { key: 'first', icon: 'shoe-print', label: 'Primera salida', progress: (s) => [real(s).length, 1] },
  { key: 'firstClean', icon: 'broom', label: 'Primera limpieza', progress: (s) => [real(s).filter((a) => a.cleaned?.areaM2 > 0).length, 1] },
  { key: 'kg5', icon: 'weight-kilogram', label: '5 kg recogidos', progress: (s) => [sum(real(s), (a) => a.wasteKg), 5] },
  { key: 'm1000', icon: 'texture-box', label: '1.000 m² limpios', progress: (s) => [sum(real(s), (a) => a.cleaned?.areaM2), 1000] },
  { key: 'dog', icon: 'dog-side', label: 'Paseo con perro limpiando', progress: (s) => [real(s).filter((a) => a.type === 'dog' && a.wasteKg > 0).length, 1] },
  { key: 'relay', icon: 'hand-heart', label: 'Tomaste el relevo', progress: (s) => [real(s).filter((a) => a.continues).length, 1] },
  { key: 'count50', icon: 'counter', label: '50 objetos contados', progress: (s) => [sum(real(s), (a) => Object.values(a.items || {}).reduce((x, y) => x + y, 0)), 50] },
  { key: 'evidence', icon: 'camera-outline', label: 'Antes y después', progress: (s) => [real(s).filter((a) => a.verification === 'evidence').length, 1] },
];

export function earnedBadges(state) {
  return BADGES.filter((b) => {
    const [c, t] = b.progress(state);
    return c >= t;
  });
}

/** The closest badge not yet earned, for "Próxima insignia". */
export function nextBadge(state) {
  let best = null;
  for (const b of BADGES) {
    const [c, t] = b.progress(state);
    if (c >= t) continue;
    const r = c / t;
    if (!best || r > best.ratio) best = { ...b, current: c, target: t, ratio: r };
  }
  return best;
}
