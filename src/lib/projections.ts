/**
 * The two map projections our official sources use, converted to and from
 * WGS84 longitude/latitude.
 *
 *  - UTM zone 32N (EPSG:25832): Regensburg's district WFS
 *  - LAEA Europe  (EPSG:3035):  the census grid
 *
 * Both sit on the GRS80 ellipsoid. ETRS89 and WGS84 differ by well under a
 * metre, which is irrelevant for district outlines and 100 m cells. Written
 * out instead of pulling in a projection library: it is two formulas
 * (Snyder, "Map Projections: A Working Manual").
 */

const A = 6378137;
const F = 1 / 298.257222101;
const E2 = F * (2 - F);
const E = Math.sqrt(E2);
const RAD = Math.PI / 180;

export type LonLat = [lon: number, lat: number];

/** UTM zone 32N easting/northing → lon/lat. */
export function utm32ToLonLat(easting: number, northing: number): LonLat {
  const k0 = 0.9996;
  const x = easting - 500000;
  const ep2 = E2 / (1 - E2);
  const m = northing / k0;
  const mu = m / (A * (1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sin = Math.sin(phi1);
  const cos = Math.cos(phi1);
  const tan = Math.tan(phi1);
  const c1 = ep2 * cos ** 2;
  const t1 = tan ** 2;
  const n1 = A / Math.sqrt(1 - E2 * sin ** 2);
  const r1 = (A * (1 - E2)) / (1 - E2 * sin ** 2) ** 1.5;
  const d = x / (n1 * k0);

  const lat =
    phi1 -
    ((n1 * tan) / r1) *
      (d ** 2 / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6) / 720);
  const lon =
    (d -
      ((1 + 2 * t1 + c1) * d ** 3) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5) / 120) /
    cos;

  return [9 + lon / RAD, lat / RAD];
}

const LAT0 = 52 * RAD;
const LON0 = 10 * RAD;
const FALSE_E = 4321000;
const FALSE_N = 3210000;

function authalicQ(phi: number): number {
  const s = Math.sin(phi);
  return (
    (1 - E2) *
    (s / (1 - E2 * s * s) - (1 / (2 * E)) * Math.log((1 - E * s) / (1 + E * s)))
  );
}

const QP = authalicQ(Math.PI / 2);
const RQ = A * Math.sqrt(QP / 2);
const BETA0 = Math.asin(authalicQ(LAT0) / QP);
const D =
  (A * (Math.cos(LAT0) / Math.sqrt(1 - E2 * Math.sin(LAT0) ** 2))) / (RQ * Math.cos(BETA0));

/** lon/lat → LAEA Europe easting/northing. */
export function lonLatToLaea(lon: number, lat: number): [easting: number, northing: number] {
  const beta = Math.asin(authalicQ(lat * RAD) / QP);
  const dLon = lon * RAD - LON0;
  const b =
    RQ *
    Math.sqrt(
      2 /
        (1 +
          Math.sin(BETA0) * Math.sin(beta) +
          Math.cos(BETA0) * Math.cos(beta) * Math.cos(dLon)),
    );
  return [
    FALSE_E + b * D * Math.cos(beta) * Math.sin(dLon),
    FALSE_N +
      (b / D) *
        (Math.cos(BETA0) * Math.sin(beta) -
          Math.sin(BETA0) * Math.cos(beta) * Math.cos(dLon)),
  ];
}

/** LAEA Europe easting/northing → lon/lat. */
export function laeaToLonLat(easting: number, northing: number): LonLat {
  const x = easting - FALSE_E;
  const y = northing - FALSE_N;
  const rho = Math.hypot(x / D, D * y);
  if (rho === 0) return [10, 52];
  const c = 2 * Math.asin(rho / (2 * RQ));
  const beta = Math.asin(
    Math.cos(c) * Math.sin(BETA0) + (D * y * Math.sin(c) * Math.cos(BETA0)) / rho,
  );
  const lon =
    LON0 +
    Math.atan2(
      x * Math.sin(c),
      D * rho * Math.cos(BETA0) * Math.cos(c) - D * D * y * Math.sin(BETA0) * Math.sin(c),
    );
  const lat =
    beta +
    (E2 / 3 + (31 * E2 ** 2) / 180 + (517 * E2 ** 3) / 5040) * Math.sin(2 * beta) +
    ((23 * E2 ** 2) / 360 + (251 * E2 ** 3) / 3780) * Math.sin(4 * beta) +
    ((761 * E2 ** 3) / 45360) * Math.sin(6 * beta);
  return [lon / RAD, lat / RAD];
}
