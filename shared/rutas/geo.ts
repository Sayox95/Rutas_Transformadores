/** Distancia en kilómetros entre dos coordenadas (haversine). */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Velocidades y rodeo para estimar cuando no hay motor de ruteo. */
export const ESTIMACION = {
  a_pie: { kmh: 4.5, rodeo: 1.3 },
  vehiculo: { kmh: 35, rodeo: 1.35 },
} as const;

/**
 * Matriz estimada de segundos y metros en línea recta por un factor de
 * rodeo. Respaldo cuando el motor no responde.
 */
export function matrizEstimada(
  puntos: [number, number][],
  modo: keyof typeof ESTIMACION,
): { segundos: number[][]; metros: number[][] } {
  const { kmh, rodeo } = ESTIMACION[modo];
  const metros = puntos.map(a =>
    puntos.map(b => haversineKm(a[0], a[1], b[0], b[1]) * rodeo * 1000),
  );
  return {
    metros,
    segundos: metros.map(f => f.map(m => (m / 1000 / kmh) * 3600)),
  };
}

/** Si un punto está dentro de un polígono [lat, lon] (rayo hacia el este). */
export function dentroDePoligono(
  lat: number,
  lon: number,
  vertices: [number, number][],
): boolean {
  let dentro = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [ai, oi] = vertices[i]!;
    const [aj, oj] = vertices[j]!;
    if (
      ai > lat !== aj > lat &&
      lon < ((oj - oi) * (lat - ai)) / (aj - ai) + oi
    )
      dentro = !dentro;
  }
  return dentro;
}
