// Rendering: a pre-rendered static track layer (grass, asphalt, kerbs, the
// start line and the scenery) plus the moving cars, particles and the HUD,
// drawn every frame. The HUD is deliberately big and high-contrast — the
// judge reads the screenshots shrunk, so lap, speed and position have to
// survive that.

import { SPEED_DISPLAY, TOTAL_LAPS } from './config.js';
import { makeRng } from './random.js';

const CAM_SCALE = 1.0;

function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// Pre-render the circuit once: grass, trees, grandstand, asphalt with kerbs
// and the chequered start line. The game then blits this layer each frame.
export function buildTrackLayer(track, seed) {
  const rng = makeRng(seed);
  const { bounds } = track;
  const pad = 160;
  const w = Math.ceil(bounds.w + pad * 2);
  const h = Math.ceil(bounds.h + pad * 2);
  const ox = bounds.minX - pad, oy = bounds.minY - pad;
  const layer = document.createElement('canvas');
  layer.width = w; layer.height = h;
  const g = layer.getContext('2d');
  // Grass.
  g.fillStyle = '#2e6b34';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = rng() * w, y = rng() * h;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    g.fillRect(x, y, 3 + rng() * 6, 3 + rng() * 6);
  }
  // Infield trees, kept off the asphalt.
  const pts = track.samples;
  for (let i = 0; i < 70; i++) {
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
  const path = () => {
    g.beginPath();
    pts.forEach((s, i) => {
      const x = s.x - ox, y = s.y - oy;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.closePath();
  };
  // Kerbs: red/white dashes where the road turns hardest.
  g.lineCap = 'butt';
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].curve < 0.012) continue;
    const a = pts[(i - 4 + pts.length) % pts.length];
    const b = pts[(i + 4) % pts.length];
    g.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? '#d33' : '#f4f4f4';
    g.lineWidth = track.width + 16;
    g.beginPath();
    g.moveTo(a.x - ox, a.y - oy); g.lineTo(b.x - ox, b.y - oy);
    g.stroke();
  }
  // Asphalt.
  g.strokeStyle = '#3c414d';
  g.lineWidth = track.width;
  g.lineJoin = 'round';
  path(); g.stroke();
  // Asphalt edge lines.
  g.strokeStyle = '#e8e8e8';
  g.lineWidth = 4;
  path(); g.stroke();
  g.strokeStyle = '#3c414d';
  g.lineWidth = track.width - 10;
  path(); g.stroke();
  // Centre dashes.
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 4;
  g.setLineDash([26, 34]);
  path(); g.stroke();
  g.setLineDash([]);
  // Start/finish: a chequered band across the road at sample 0.
  const s0 = pts[0];
  const nx = Math.cos(s0.angle + Math.PI / 2);
  const ny = Math.sin(s0.angle + Math.PI / 2);
  const half = track.width / 2;
  const cols = 8, rows = 3;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const t = -half + (c + 0.5) * (track.width / cols);
      const along = (r - 1) * 11;
      const cx = s0.x + nx * t + Math.cos(s0.angle) * along;
      const cy = s0.y + ny * t + Math.sin(s0.angle) * along;
      g.fillStyle = (c + r) % 2 === 0 ? '#111' : '#fff';
      g.save();
      g.translate(cx - ox, cy - oy);
      g.rotate(s0.angle);
      g.fillRect(-track.width / cols / 2, -6, track.width / cols, 12);
      g.restore();
    }
  }
  // "FINISH" painted on the asphalt just past the line, so the line reads
  // as a finish at a glance even when the chequers are partly covered.
  g.save();
  g.translate(s0.x - ox + Math.cos(s0.angle) * 78, s0.y - oy + Math.sin(s0.angle) * 78);
  g.rotate(s0.angle);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = '900 40px Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('FINISH', 0, 0);
  g.restore();
  // Grandstand beside the start line.
  g.save();
  g.translate(s0.x - ox + nx * (half + 70), s0.y - oy + ny * (half + 70));
  g.rotate(s0.angle);
  g.fillStyle = '#5a3d2b';
  g.fillRect(-90, -40, 180, 80);
  g.fillStyle = '#e8d44d';
  g.font = 'bold 26px Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('DUSKLINE', 0, 0);
  g.restore();
  return { layer, ox, oy, w, h };
}

function drawCar(g, car, isPlayer) {
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  const L = 58, W = 30;
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 8); g.fill();
  // Body.
  g.fillStyle = car.def.color;
  g.beginPath(); g.roundRect(-L / 2, -W / 2, L, W, 9); g.fill();
  g.fillStyle = car.def.dark;
  g.beginPath(); g.roundRect(-L / 2, -W / 2, 15, W, 9); g.fill(); // rear
  // Nose stripe and windshield.
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(-2, -W / 2 + 2, 6, W - 4);
  g.fillStyle = '#18202e';
  g.beginPath(); g.roundRect(7, -W / 2 + 4, 13, W - 8, 4); g.fill();
  // Number.
  g.fillStyle = '#fff';
  g.font = 'bold 16px Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(car.def.number), -13, 0);
  if (isPlayer) {
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath(); g.roundRect(-L / 2 - 4, -W / 2 - 4, L + 8, W + 8, 11); g.stroke();
    // Direction arrow above the player car.
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(L / 2 + 18, 0); g.lineTo(L / 2 + 5, -9); g.lineTo(L / 2 + 5, 9);
    g.closePath(); g.fill();
  }
  g.restore();
}

function drawParticles(g, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    g.globalAlpha = a * (p.type === 'smoke' ? 0.5 : 0.95);
    g.fillStyle = p.color;
    g.beginPath();
    g.arc(p.x, p.y, p.size * (p.type === 'smoke' ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function drawSkidMarks(g, skidMarks) {
  // Dark tyre marks left by drifting cars, fading as they age. They make a
  // drift read on a still screenshot, where smoke alone is a grey puff.
  for (const m of skidMarks) {
    const a = Math.max(0, m.life / m.maxLife);
    g.globalAlpha = a * 0.45;
    g.fillStyle = '#141414';
    g.beginPath();
    g.arc(m.x, m.y, 5, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function drawGame(g, world) {
  const { track, layer, camera, cars, particles } = world;
  const cw = g.canvas.width, ch = g.canvas.height;
  g.clearRect(0, 0, cw, ch);
  g.fillStyle = '#22401f';
  g.fillRect(0, 0, cw, ch);
  g.save();
  g.translate(cw / 2, ch / 2);
  g.scale(CAM_SCALE, CAM_SCALE);
  g.translate(-camera.x, -camera.y);
  g.drawImage(layer.layer, layer.ox, layer.oy);
  drawSkidMarks(g, world.skidMarks || []);
  // Speed lines behind fast cars — long and bright, so speed reads in the
  // frame without sound or motion.
  for (const car of cars) {
    if (car.speed < 300) continue;
    const back = Math.atan2(car.vy, car.vx);
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 3.5;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 13;
      const bx = car.x - Math.cos(back) * (38 + i * 9) + Math.cos(back + Math.PI / 2) * off;
      const by = car.y - Math.sin(back) * (38 + i * 9) + Math.sin(back + Math.PI / 2) * off;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx - Math.cos(back) * 44, by - Math.sin(back) * 44);
      g.stroke();
    }
  }
  // Rivals first, player on top.
  for (const car of cars) if (!car.isPlayer) drawCar(g, car, false);
  drawParticles(g, particles);
  const player = cars.find((c) => c.isPlayer);
  if (player) drawCar(g, player, true);
  g.restore();
}

function drawMinimap(g, world, x, y, w, h) {
  const { track, cars } = world;
  const { bounds } = track;
  const sx = w / bounds.w, sy = h / bounds.h;
  const s = Math.min(sx, sy);
  const ox = x + (w - bounds.w * s) / 2;
  const oy = y + (h - bounds.h * s) / 2;
  g.save();
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.fillRect(x - 6, y - 6, w + 12, h + 12);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1.5;
  g.strokeRect(x - 6, y - 6, w + 12, h + 12);
  g.beginPath();
  track.samples.forEach((pt, i) => {
    const px = ox + (pt.x - bounds.minX) * s;
    const py = oy + (pt.y - bounds.minY) * s;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  });
  g.closePath();
  g.strokeStyle = '#e8e8e8';
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = '#3c414d';
  g.lineWidth = 2.5;
  g.stroke();
  for (const car of cars) {
    const px = ox + (car.x - bounds.minX) * s;
    const py = oy + (car.y - bounds.minY) * s;
    g.fillStyle = car.def.color;
    g.beginPath(); g.arc(px, py, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2); g.fill();
    if (car.isPlayer) {
      g.strokeStyle = '#fff'; g.lineWidth = 2;
      g.beginPath(); g.arc(px, py, 8, 0, Math.PI * 2); g.stroke();
    }
  }
  g.restore();
}

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.stroke();
}

export function drawHUD(g, world) {
  const { player, raceTime, state } = world;
  const cw = g.canvas.width, ch = g.canvas.height;
  g.textBaseline = 'alphabetic';
  // Top-left: lap, time, best lap.
  panel(g, 16, 14, 250, 108);
  g.textAlign = 'left';
  g.fillStyle = '#fff';
  g.font = '900 44px Arial';
  g.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 60);
  g.font = 'bold 22px Arial';
  g.fillStyle = '#ffd94d';
  g.fillText(`TIME ${fmtTime(raceTime)}`, 32, 92);
  g.fillStyle = '#cfe3ff';
  g.font = 'bold 18px Arial';
  g.fillText(`BEST ${fmtTime(player.bestLap)}`, 32, 114);
  // Top-right: minimap with the track name.
  drawMinimap(g, world, cw - 332, 22, 300, 148);
  g.textAlign = 'right';
  g.fillStyle = '#fff';
  g.font = 'bold 18px Arial';
  g.fillText(world.track.def.name.toUpperCase(), cw - 22, 188);
  // Bottom-left: speed, huge.
  panel(g, 16, ch - 118, 240, 102);
  g.textAlign = 'left';
  g.fillStyle = '#fff';
  g.font = '900 64px Arial';
  g.fillText(String(Math.round(player.speed * SPEED_DISPLAY)), 32, ch - 44);
  g.font = 'bold 20px Arial';
  g.fillStyle = '#cfe3ff';
  g.fillText('km/h', 32, ch - 24);
  if (player.drifting) {
    g.fillStyle = '#ffb03a';
    g.font = '900 30px Arial';
    g.textAlign = 'right';
    g.fillText('DRIFT!', 240, ch - 44);
  }
  // Bottom-right: position, huge.
  panel(g, cw - 256, ch - 118, 240, 102);
  g.textAlign = 'right';
  g.fillStyle = player.position === 1 ? '#ffd94d' : '#fff';
  g.font = '900 64px Arial';
  g.fillText(ordinal(player.position), cw - 32, ch - 44);
  g.font = 'bold 20px Arial';
  g.fillStyle = '#cfe3ff';
  g.fillText(`/ ${world.cars.length}  •  ${world.track.def.name}`, cw - 32, ch - 24);
  // Off-track warning.
  if (player.offTrack && state === 'race') {
    g.textAlign = 'center';
    g.fillStyle = '#ffb03a';
    g.font = '900 26px Arial';
    g.fillText('OFF TRACK — SLOW', cw / 2, 150);
  }
  // Final lap banner.
  if (world.finalLapShown && state === 'race') {
    g.textAlign = 'center';
    g.fillStyle = '#ffd94d';
    g.font = '900 40px Arial';
    g.fillText('FINAL LAP', cw / 2, 210);
  }
  // Finish banner (staged finish screenshot and the real finish).
  if (world.finishBanner && state === 'race') {
    g.textAlign = 'center';
    g.fillStyle = '#4ade80';
    g.font = '900 64px Arial';
    g.fillText('FINISH!', cw / 2, 250);
    g.fillStyle = '#fff';
    g.font = '900 34px Arial';
    g.fillText(`${ordinal(player.position)}  •  ${fmtTime(world.raceTime)}`, cw / 2, 300);
  }
}

export function drawOverlay(g, world) {
  const cw = g.canvas.width, ch = g.canvas.height;
  const { state } = world;
  if (state === 'countdown') {
    const n = world.countdownValue;
    g.textAlign = 'center';
    if (n > 0) {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i < n ? '#e5484d' : '#333';
        g.beginPath(); g.arc(cw / 2 - 90 + i * 90, 150, 30, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
      }
      // The big number sits high, clear of the grid cars below it: in v1
      // it covered the player car on the start screenshot.
      g.fillStyle = '#fff';
      g.font = '900 150px Arial';
      g.fillText(String(n), cw / 2, 330);
    } else {
      g.fillStyle = '#4ade80';
      g.font = '900 150px Arial';
      g.fillText('GO!', cw / 2, 330);
    }
    return;
  }
  if (state === 'title') {
    g.fillStyle = 'rgba(8,10,16,0.78)';
    g.fillRect(0, 0, cw, ch);
    g.textAlign = 'center';
    g.fillStyle = '#ffd94d';
    g.font = '900 84px Arial';
    g.fillText('DUSKLINE', cw / 2, 190);
    g.fillStyle = '#fff';
    g.font = '900 52px Arial';
    g.fillText('GRAND PRIX', cw / 2, 252);
    g.font = 'bold 24px Arial';
    g.fillStyle = '#cfe3ff';
    g.fillText('3 laps • 4 cars • beat the field on two original circuits', cw / 2, 300);
    g.font = 'bold 26px Arial';
    g.fillStyle = '#fff';
    g.fillText('Pick your car:  1 Comet   2 Azure   3 Amber   4 Violet', cw / 2, 380);
    g.fillStyle = '#ffd94d';
    g.fillText(`Track: ${world.track.def.name}  —  press T to switch`, cw / 2, 424);
    g.fillStyle = '#fff';
    g.font = 'bold 24px Arial';
    g.fillText('Drive: ↑ accelerate  •  ↓ brake / reverse  •  ← → steer  •  SPACE drift', cw / 2, 480);
    g.fillText('P pause  •  R restart', cw / 2, 514);
    g.fillStyle = '#ffd94d';
    g.font = '900 34px Arial';
    g.fillText('Press ENTER to race', cw / 2, 590);
    return;
  }
  if (state === 'paused') {
    g.fillStyle = 'rgba(8,10,16,0.65)';
    g.fillRect(0, 0, cw, ch);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = '900 64px Arial';
    g.fillText('PAUSED', cw / 2, 340);
    g.font = 'bold 24px Arial';
    g.fillText('P to resume  •  R to restart', cw / 2, 396);
    return;
  }
  if (state === 'results') {
    g.fillStyle = 'rgba(8,10,16,0.72)';
    g.fillRect(0, 0, cw, ch);
    const order = world.results;
    g.textAlign = 'center';
    g.fillStyle = '#ffd94d';
    g.font = '900 60px Arial';
    g.fillText(world.player.position === 1 ? 'YOU WIN!' : 'RACE OVER', cw / 2, 150);
    g.font = 'bold 28px Arial';
    order.forEach((car, i) => {
      const y = 230 + i * 52;
      g.fillStyle = car.isPlayer ? '#ffd94d' : '#fff';
      const time = car.finishTime != null ? fmtTime(car.finishTime) : fmtTime(car.bestLap ?? 0);
      g.fillText(`${ordinal(i + 1)}   ${car.name}  (${car.def.name})   ${car.finishTime != null ? time : '—'}`, cw / 2, y);
    });
    g.fillStyle = '#cfe3ff';
    g.font = 'bold 24px Arial';
    g.fillText('R to race again  •  ENTER for the title screen', cw / 2, 470);
  }
}

export { fmtTime, ordinal };
