/**
 * Opening camera of the map, shared by MapLibre and the server-drawn first
 * frame so the two line up. Kept apart from the map component because that
 * one pulls in MapLibre, which cannot be imported on the server.
 */
export const GERMANY_VIEW = { center: [10.45, 51.16] as [number, number], zoom: 4.9 };

/** Eurostat NUTS code. */
export const BERLIN_STATE_ID = "DE3";
