// Trackside scenery: everything painted onto the pre-rendered track layer
// that is not the asphalt itself — dusk grass, the infield lake, tyre
// stacks at the corners, floodlights by the start straight and, on coastal
// circuits, the sand and sea along the bottom edge. render.js calls these
// while it builds the layer; the game then blits the layer every frame.

import { makeRng } from './random.js';

// The grass: a deep dusk green, speckled, with warm sunset patches low in
// the west and a faint violet dusk tint, so the infield is not flat green.
export function drawGrass(g, w, h, rng) {
  g.fillStyle = '#2a6331';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = rng() * w, y = rng() * h;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    g.fillRect(x, y, 3 + rng() * 6, 3 + rng() * 6);
  }
  // Warm sunset glow, strongest on the western (left) side.
  for (let i = 0; i < 14; i++) {
    const x = rng() * w * 0.45, y = rng() * h;
    const r = 90 + rng() * 180;
    g.fillStyle = 'rgba(255,154,61,0.05)';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 10; i++) {
    const x = rng() * w, y = rng() * h;
    const r = 80 + rng() * 160;
    g.fillStyle = 'rgba(122,92,255,0.04)';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
}

// Trees, kept off the asphalt: a dark canopy with a lighter crown offset
// toward the sunset, so each tree reads as one round shape at a glance.
export function drawTrees(g, track, ox, oy, seed) {
  const rng = makeRng(seed);
  const { bounds } = track;
  const pad = 160;
  const w = Math.ceil(bounds.w + pad * 2);
  const h = Math.ceil(bounds.h + pad * 2);
  const pts = track.samples;
  for (let i = 0; i < 80; i++) {
    const x = ox + rng() * w, y = oy + rng() * h;
    let near = false;
    for (let k = 0; k < pts.length; k += 8) {
      const dx = pts[k].x - x, dy = pts[k].y - y;
      if (dx * dx + dy * dy < (track.width * 0.9) * (track.width * 0.9)) { near = true; break; }
    }
    if (near) continue;
    const r = 14 + rng() * 16;
    g.fillStyle = '#1d4d24';
    g.beginPath(); g.arc(x - ox, y - oy, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f7a35';
    g.beginPath(); g.arc(x - ox - 4, y - oy - 4, r * 0.7, 0, Math.PI * 2); g.fill();
  }
}

// Distance from a world point to the nearest centreline sample (coarse
// stride: the lake and the stacks only need a safe margin, not exactness).
function nearestRoadDistance(track, x, y) {
  let best = Infinity;
  const pts = track.samples;
  for (let k = 0; k < pts.length; k += 4) {
    const dx = pts[k].x - x, dy = pts[k].y - y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// The infield lake: a blue ellipse with a sand rim, placed at the spot
// farthest from the road among a few candidates around the circuit's
// centre, so it never touches the asphalt. On a coastal circuit the lake
// is the harbour the track is named for.
export function drawInfieldLake(g, track, ox, oy, seed) {
  const rng = makeRng(seed);
  const pts = track.samples;
  let cx = 0, cy = 0;
  for (const s of pts) { cx += s.x; cy += s.y; }
  cx /= pts.length; cy /= pts.length;
  const candidates = [
    [cx, cy],
    [cx - 160, cy - 80], [cx + 160, cy - 80],
    [cx - 160, cy + 80], [cx + 160, cy + 80],
    [cx, cy - 180], [cx, cy + 180],
  ];
  let best = null, bestD = 0;
  for (const [x, y] of candidates) {
    const d = nearestRoadDistance(track, x, y);
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  // The lake needs its own radius plus a margin clear of the road.
  const r = 105 + rng() * 25;
  if (!best || bestD < track.width / 2 + r + 40) return;
  const [lx, ly] = best;
  const rx = r * 1.35, ry = r * 0.85;
  g.fillStyle = '#e8d9a0'; // sand rim
  g.beginPath(); g.ellipse(lx - ox, ly - oy, rx + 16, ry + 16, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2f7fc4'; // harbour water
  g.beginPath(); g.ellipse(lx - ox, ly - oy, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath(); g.ellipse(lx - ox - rx * 0.25, ly - oy - ry * 0.3, rx * 0.45, ry * 0.28, 0, 0, Math.PI * 2); g.fill();
}

// Tyre stacks at the outside of the hardest corners: three dark rings
// each, so braking zones read on the road even in a still frame.
export function drawTyreStacks(g, track, ox, oy) {
  const pts = track.samples;
  const cx = pts.reduce((a, s) => a + s.x, 0) / pts.length;
  const cy = pts.reduce((a, s) => a + s.y, 0) / pts.length;
  let placed = 0;
  for (let i = 0; i < pts.length && placed < 16; i += 6) {
    if (pts[i].curve < 0.014) continue;
    const s = pts[i];
    // Outward = away from the circuit's centre.
    let oxn = s.x - cx, oyn = s.y - cy;
    const len = Math.hypot(oxn, oyn) || 1;
    oxn /= len; oyn /= len;
    const bx = s.x + oxn * (track.width / 2 + 30);
    const by = s.y + oyn * (track.width / 2 + 30);
    for (const [dx, dy] of [[-9, -6], [10, -7], [0, 9]]) {
      g.fillStyle = '#16181d';
      g.beginPath(); g.arc(bx - ox + dx, by - oy + dy, 10, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(bx - ox + dx, by - oy + dy, 6, 0, Math.PI * 2); g.stroke();
    }
    placed++;
  }
}

// Floodlights beside the start straight: a pole, a warm glow and a bright
// core, so the start line reads as a lit-up place at dusk.
export function drawFloodlights(g, track, ox, oy) {
  const pts = track.samples;
  const s0 = pts[0];
  const nx = Math.cos(s0.angle + Math.PI / 2);
  const ny = Math.sin(s0.angle + Math.PI / 2);
  const half = track.width / 2;
  for (const along of [-160, -40, 90, 210]) {
    const px = s0.x + Math.cos(s0.angle) * along + nx * (half + 58);
    const py = s0.y + Math.sin(s0.angle) * along + ny * (half + 58);
    g.fillStyle = '#22252c';
    g.fillRect(px - ox - 3, py - oy - 3, 6, 6);
    g.fillStyle = 'rgba(255,214,110,0.22)';
    g.beginPath(); g.arc(px - ox, py - oy, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath(); g.arc(px - ox, py - oy, 7, 0, Math.PI * 2); g.fill();
  }
}

// The coast, for circuits flagged coast: a sand strip and the sea along
// the bottom edge of the layer, just past the lowest straight, with pale
// wave lines. The road is drawn over it, so the beach never covers asphalt.
export function drawCoast(g, track, ox, oy, layerW, layerH) {
  const { bounds } = track;
  const seaTop = bounds.maxY + 95 - oy; // world y where the sea starts
  const sandTop = bounds.maxY + 38 - oy;
  if (seaTop >= layerH) return;
  g.fillStyle = '#e8d9a0'; // sand
  g.fillRect(0, Math.max(0, sandTop), layerW, Math.max(0, seaTop - sandTop));
  g.fillStyle = '#2b6cb0'; // sea
  g.fillRect(0, Math.max(0, seaTop), layerW, layerH - Math.max(0, seaTop));
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const y = seaTop + 18 + i * 22;
    if (y >= layerH) break;
    g.beginPath();
    for (let x = 0; x <= layerW; x += 40) {
      const wy = y + Math.sin(x / 90 + i * 1.7) * 5;
      if (x === 0) g.moveTo(x, wy); else g.lineTo(x, wy);
    }
    g.stroke();
  }
}
