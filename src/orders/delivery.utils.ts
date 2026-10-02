/**
 * Legacy delivery-zone helpers.
 * Delivery now uses a fixed place name (deliveryPlace → deliveryAddress).
 * TODO: remove this module and SHOP_LATITUDE / SHOP_LONGITUDE / DELIVERY_RADIUS_KM
 * once clients no longer reference these constants.
 */

/** @deprecated Unused — delivery uses place names, not GPS. */
export const DEFAULT_SHOP_LATITUDE = 32.3729318;
/** @deprecated Unused — delivery uses place names, not GPS. */
export const DEFAULT_SHOP_LONGITUDE = -6.3192986;
/** @deprecated Unused — delivery uses place names, not GPS. */
export const DEFAULT_DELIVERY_RADIUS_KM = 4;

/** @deprecated Use DEFAULT_SHOP_LATITUDE */
export const DEFAULT_STORE_LATITUDE = DEFAULT_SHOP_LATITUDE;
/** @deprecated Use DEFAULT_SHOP_LONGITUDE */
export const DEFAULT_STORE_LONGITUDE = DEFAULT_SHOP_LONGITUDE;
/** @deprecated Use DEFAULT_DELIVERY_RADIUS_KM */
export const DEFAULT_DELIVERY_MAX_RADIUS_KM = DEFAULT_DELIVERY_RADIUS_KM;

/** @deprecated Zone check removed. */
export const OUTSIDE_DELIVERY_ZONE_CODE = 'OUTSIDE_DELIVERY_ZONE' as const;
/** @deprecated Coords no longer required. */
export const MISSING_DELIVERY_COORDS_CODE = 'MISSING_DELIVERY_COORDS' as const;

/** @deprecated Zone check removed. */
export const OUTSIDE_DELIVERY_ZONE_MESSAGE = 'Adresse hors zone de livraison';
/** @deprecated Coords no longer required. */
export const MISSING_DELIVERY_COORDS_MESSAGE =
  'deliveryLatitude and deliveryLongitude are required when type is DELIVERY';

export type DeliveryCoordinates = {
  latitude: number;
  longitude: number;
};

/** @deprecated Unused — no server-side haversine zone check. */
export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * @deprecated Unused.
 * Parse coordinates embedded in free-text addresses, e.g.
 * "Bâtiment 3 (32.372932, -6.319299)" — legacy client fallback only.
 */
export function parseCoordinatesFromAddress(
  address: string,
): DeliveryCoordinates | null {
  const match = address.match(
    /\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?/,
  );
  if (!match) return null;

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}
