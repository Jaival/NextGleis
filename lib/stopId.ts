// EFA stop ids carry their regional operator as a prefix ("vvs:de:08111:6118").
// Arrival boards on the backend are HAFAS-only: EFA stops and legacy bare EVA
// numbers ("8000105") have no arrival endpoint and return 404.
const EFA_NETWORK_PREFIXES = new Set(['vvs', 'kvv', 'mvv', 'vgn']);

export function supportsArrivals(stopId: string | null | undefined): boolean {
  if (!stopId) return false;
  const separator = stopId.indexOf(':');
  if (separator <= 0 || separator === stopId.length - 1) return false;
  const prefix = stopId.slice(0, separator);
  return !EFA_NETWORK_PREFIXES.has(prefix);
}
