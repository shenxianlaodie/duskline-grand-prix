// The circuit: a closed Catmull-Rom spline through the track's control
// points, sampled into a dense centreline. Every car measures its race
// progress as distance along this line, and the renderer draws the asphalt
// by stroking the same path — so the track you drive is the track you see.

import { clamp } from './random.js';

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, width) {
  const pts = def.points;
  const n = pts.length;
  const samples = []; // {x, y, angle, dist}
  let dist = 0;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      if (prev) {
        dist += Math.hypot(x - prev[0], y - prev[1]);
      }
      samples.push({ x, y, angle: 0, dist });
      prev = [x, y];
    }
  }
  // Heading of each sample from its neighbours.
  const total = samples.length;
  for (let i = 0; i < total; i++) {
    const a = samples[(i - 1 + total) % total];
    const b = samples[(i + 1) % total];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature at each sample: how sharply the road turns there. The AI
  // brakes for it, and the renderer paints kerbs on it.
  const length = dist;
  for (let i = 0; i < total; i++) {
    const a = samples[(i - 6 + total) % total];
    const b = samples[(i + 6) % total];
    samples[i].curve = Math.abs(angleBetween(a.angle, b.angle));
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return {
    def, width, samples, length,
    bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
  };
}

function angleBetween(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

// Nearest centreline sample to (x, y), searching a window around a hint
// index (the car's last sample) so the call stays cheap every frame.
export function nearestSample(track, x, y, hint) {
  const { samples } = track;
  const total = samples.length;
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + total) % total;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window search looks lost (far from the road), do a full scan.
  if (bestD > (track.width * 1.4) * (track.width * 1.4)) {
    for (let i = 0; i < total; i++) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD), sample: samples[best] };
}

// Distance along the centreline at sample index, in world px.
export function sampleDist(track, index) {
  return track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length].dist;
}

// Grid slots: two rows behind the start/finish line (sample 0), staggered.
export function gridSlot(track, slot) {
  const back = 70 + Math.floor(slot / 2) * 95;
  const side = slot % 2 === 0 ? -34 : 34;
  const idx = (track.samples.length - Math.round(back / (track.length / track.samples.length))) % track.samples.length;
  const s = track.samples[(idx + track.samples.length) % track.samples.length];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  return { x: s.x + nx * side, y: s.y + ny * side, angle: s.angle };
}

// Lateral offset of a point from the centreline, signed: positive = left.
export function lateralOffset(track, sample, x, y) {
  const nx = Math.cos(sample.angle + Math.PI / 2);
  const ny = Math.sin(sample.angle + Math.PI / 2);
  return (x - sample.x) * nx + (y - sample.y) * ny;
}

export { clamp };
