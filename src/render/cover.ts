import type { Vector3 } from "three";

/**
 * Opacity of something at height `h` (radius `r`) over the point (x, z), seen from the camera at `cam`, so that it never
 * hides the ship at (px, pz): the camera's ray through it meets the plane near a point; the closer that point to the
 * ship, the fainter it gets (down to `floor`).
 */
export function coverFade(
  cam: Vector3,
  x: number,
  z: number,
  h: number,
  r: number,
  px: number,
  pz: number,
  floor = 0.12,
): number {
  const k = cam.y / Math.max(1, cam.y - h);
  const gx = cam.x + (x - cam.x) * k;
  const gz = cam.z + (z - cam.z) * k;
  const d = Math.hypot(gx - px, gz - pz) - r * k;
  return Math.min(1, Math.max(floor, (d - 20) / 120));
}
