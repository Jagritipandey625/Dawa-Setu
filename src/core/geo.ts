// Distances and map links (issue #7, docs/PLAN.md §6.7). Owner: Manoj. Pure: no network, no maps SDK.

export type LatLng = { lat: number; lng: number }

const EARTH_RADIUS_KM = 6371

/** Great-circle (straight-line) distance in km. Road distance is longer; the UI never calls this "travel distance". */
export function haversineKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Google Maps directions deep link (opens the Maps app or website; no SDK, no API key). */
export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

/**
 * A distance ready to render. The words come from i18n (CLAUDE.md §7), so this returns parts, not a sentence:
 * - `approximate` is true when the outlet's location is only known to within more than 1 km (e.g. a pincode-level
 *   geocode) -> the UI says "about X km" and `value` is whole km (at least 1);
 * - otherwise `value` has one decimal below 10 km and is whole km from 10 km.
 */
export function formatDistance(
  km: number | null,
  locationAccuracyKm: number,
): { value: number; unit: 'km'; approximate: boolean } | null {
  if (km === null || !Number.isFinite(km) || km < 0) return null
  if (locationAccuracyKm > 1) return { value: Math.max(1, Math.round(km)), unit: 'km', approximate: true }
  return { value: km < 10 ? Math.round(km * 10) / 10 : Math.round(km), unit: 'km', approximate: false }
}
