export const colors = {
  forest: '#1E4D3A',
  leaf: '#2F9E62',
  mint: '#E2F3E9',
  amber: '#E39B2D',
  amberSoft: '#FBEFD9',
  coral: '#D4553C',
  coralSoft: '#F9E1DA',
  violet: '#6A4C9C',
  route: '#2F6FD6',
  ink: '#18221E',
  muted: '#4F5953',
  line: '#E3E0D8',
  bg: '#F4F2EC',
  card: '#FFFFFF',
};

export const STATUS = {
  clean: { label: 'Limpia', color: colors.leaf, fill: 'rgba(47,158,98,0.32)', soft: colors.mint },
  partial: { label: 'Parcial', color: colors.amber, fill: 'rgba(227,155,45,0.32)', soft: colors.amberSoft },
  pending: { label: 'Pendiente', color: colors.coral, fill: 'rgba(212,85,60,0.30)', soft: colors.coralSoft },
};

export const ACTIVITY_TYPES = [
  { key: 'walk', label: 'Caminar', icon: 'walk' },
  { key: 'run', label: 'Correr', icon: 'run' },
  { key: 'dog', label: 'Con perro', icon: 'dog-side' },
  { key: 'bike', label: 'Bici', icon: 'bike' },
  { key: 'hike', label: 'Senderismo', icon: 'hiking' },
];
export const SPOT_TYPE = { key: 'spot', label: 'Limpieza puntual', icon: 'broom' };
export const typeInfo = (key) => ACTIVITY_TYPES.find((t) => t.key === key) || SPOT_TYPE;

// Waste catalogue: weight is kept per category, and common items can also be
// counted one by one (the way beach-litter protocols such as LIBERA/OSPAR do).
// `code` is our own stable id; the mapping to official protocol codes still
// has to be validated with the partner organisation before exporting.
export const WASTE = [
  { key: 'plastic', label: 'Plástico y envases', icon: 'bottle-soda', items: [
    { key: 'pl_bottle', label: 'Botellas de bebida', code: 'ET-PL-01' },
    { key: 'pl_cap', label: 'Tapones y anillas', code: 'ET-PL-02' },
    { key: 'pl_bag', label: 'Bolsas', code: 'ET-PL-03' },
    { key: 'pl_wrap', label: 'Envoltorios de snacks', code: 'ET-PL-04' },
    { key: 'pl_cutlery', label: 'Vasos, platos y cubiertos', code: 'ET-PL-05' },
  ] },
  { key: 'butts', label: 'Colillas', icon: 'smoking', items: [{ key: 'butt', label: 'Colillas', code: 'ET-CO-01' }] },
  { key: 'glass', label: 'Vidrio', icon: 'glass-fragile', items: [
    { key: 'gl_bottle', label: 'Botellas y tarros', code: 'ET-GL-01' },
    { key: 'gl_shard', label: 'Cristales rotos', code: 'ET-GL-02' },
  ] },
  { key: 'metal', label: 'Latas y metal', icon: 'magnet', items: [
    { key: 'mt_can', label: 'Latas de bebida', code: 'ET-MT-01' },
    { key: 'mt_foil', label: 'Papel de aluminio', code: 'ET-MT-02' },
  ] },
  { key: 'paper', label: 'Papel y cartón', icon: 'package-variant', items: [
    { key: 'pa_carton', label: 'Briks y cartones', code: 'ET-PA-01' },
  ] },
  { key: 'hygiene', label: 'Higiene', icon: 'lotion-outline', items: [
    { key: 'hy_wipe', label: 'Toallitas', code: 'ET-HI-01' },
    { key: 'hy_bud', label: 'Bastoncillos', code: 'ET-HI-02' },
    { key: 'hy_mask', label: 'Mascarillas y guantes', code: 'ET-HI-03' },
    { key: 'hy_dog', label: 'Bolsas de excrementos', code: 'ET-HI-04' },
  ] },
  { key: 'organic', label: 'Orgánico', icon: 'food-apple', items: [] },
  { key: 'bulky', label: 'Voluminosos', icon: 'sofa', items: [] },
];
export const wasteInfo = (key) => WASTE.find((w) => w.key === key) || (key === 'hazard' ? { key, label: 'Peligroso', icon: 'biohazard' } : null);
export const itemInfo = (key) => {
  for (const w of WASTE) {
    const i = w.items.find((x) => x.key === key);
    if (i) return { ...i, category: w.key };
  }
  return null;
};

// Hazardous waste is never weighed or picked up: it's reported with its
// exact position so the right service can remove it.
export const HAZARDS = [
  { key: 'syringe', label: 'Jeringuillas', icon: 'needle' },
  { key: 'asbestos', label: 'Amianto / fibrocemento', icon: 'wall' },
  { key: 'chemical', label: 'Químicos o bidones', icon: 'flask-outline' },
  { key: 'battery', label: 'Pilas y baterías', icon: 'battery-alert-variant-outline' },
  { key: 'other', label: 'Otro peligroso', icon: 'biohazard' },
];
export const hazardInfo = (key) => HAZARDS.find((h) => h.key === key) || HAZARDS[HAZARDS.length - 1];

export const ENVIRONMENTS = [
  { key: 'urban_park', label: 'Parque urbano' },
  { key: 'street', label: 'Calle o plaza' },
  { key: 'path', label: 'Camino o cuneta' },
  { key: 'forest', label: 'Bosque o monte' },
  { key: 'river', label: 'Río o ribera' },
  { key: 'beach', label: 'Playa' },
  { key: 'lot', label: 'Solar' },
];
export const envInfo = (key) => ENVIRONMENTS.find((e) => e.key === key);

export const VERIFICATION = {
  none: { label: 'Sin verificar', color: '#4F5953' },
  evidence: { label: 'Con fotos y GPS', color: '#2F6FD6' },
  validated: { label: 'Validada', color: '#2F9E62' },
};
