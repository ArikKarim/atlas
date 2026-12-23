import { land, islands } from "./land.js";

// Unit vectors keep the island marks and traveling dots on the same sphere.
export const radians = Math.PI / 180;
export function unit([lon, lat]) {
  const phi = lat * radians, lambda = lon * radians;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}
export const islandPoints = islands.map(unit);

// Sample the same half-degree land mask used by the ASCII renderer.
export function onLand(row, column) {
  const bit = row * 720 + ((column + 720) % 720);
  return Boolean(land.charCodeAt(bit >> 3) & (128 >> (bit & 7)));
}

export function camera(longitude, tilt) {
  const sin = Math.sin(longitude * radians), cos = Math.cos(longitude * radians);
  const up = Math.sin(tilt * radians), front = Math.cos(tilt * radians);
  return ([x, y, z]) => {
    const depth = z * cos + x * sin;
    return [x * cos - z * sin, depth * up - y * front, depth * front + y * up];
  };
}
