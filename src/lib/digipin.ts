/**
 * DIGIPIN: India Post's 10-character geocode for a ~4 m x 4 m cell.
 *
 * Port of the official reference implementation (INDIAPOST-gov/digipin,
 * src/digipin.js, Apache-2.0). The same algorithm runs in Postgres as
 * scripd_private.digipin(lat, lng); tests/digipin.test.ts checks both against
 * the examples published by India Post and against each other.
 *
 * Stored and passed around as the continuous 10-character form, as the
 * official README asks for APIs and storage.
 */

const GRID = ["FC98", "J327", "K456", "LMPT"];
export const DIGIPIN_BOUNDS = { minLat: 2.5, maxLat: 38.5, minLon: 63.5, maxLon: 99.5 } as const;
export const DIGIPIN_RE = /^[2-9CFJKLMPT]{10}$/;

export function encodeDigipin(lat: number, lon: number): string {
  const B = DIGIPIN_BOUNDS;
  if (!(lat >= B.minLat && lat <= B.maxLat)) throw new Error("Latitude out of range");
  if (!(lon >= B.minLon && lon <= B.maxLon)) throw new Error("Longitude out of range");
  let minLat: number = B.minLat;
  let maxLat: number = B.maxLat;
  let minLon: number = B.minLon;
  let maxLon: number = B.maxLon;
  let pin = "";
  for (let level = 1; level <= 10; level++) {
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;
    let row = 3 - Math.floor((lat - minLat) / latDiv);
    let col = Math.floor((lon - minLon) / lonDiv);
    row = Math.max(0, Math.min(row, 3));
    col = Math.max(0, Math.min(col, 3));
    pin += GRID[row][col];
    maxLat = minLat + latDiv * (4 - row);
    minLat = minLat + latDiv * (3 - row);
    minLon = minLon + lonDiv * col;
    maxLon = minLon + lonDiv;
  }
  return pin;
}

/** Centre of the DIGIPIN cell. */
export function decodeDigipin(input: string): { lat: number; lng: number } {
  const pin = normaliseDigipin(input);
  if (!pin) throw new Error("Invalid DIGIPIN");
  let minLat: number = DIGIPIN_BOUNDS.minLat;
  let maxLat: number = DIGIPIN_BOUNDS.maxLat;
  let minLon: number = DIGIPIN_BOUNDS.minLon;
  let maxLon: number = DIGIPIN_BOUNDS.maxLon;
  for (const ch of pin) {
    const ri = GRID.findIndex((r) => r.includes(ch));
    const ci = GRID[ri].indexOf(ch);
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;
    const lat1 = maxLat - latDiv * (ri + 1);
    const lat2 = maxLat - latDiv * ri;
    const lon1 = minLon + lonDiv * ci;
    minLat = lat1;
    maxLat = lat2;
    minLon = lon1;
    maxLon = lon1 + lonDiv;
  }
  return { lat: (minLat + maxLat) / 2, lng: (minLon + maxLon) / 2 };
}

/** Accepts "4t3-96f-42l7", "4T3 96F4 2L7" etc. Returns the 10-character form or null. */
export function normaliseDigipin(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/[\s-]/g, "");
  return DIGIPIN_RE.test(s) ? s : null;
}
