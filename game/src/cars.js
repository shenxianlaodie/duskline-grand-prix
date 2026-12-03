// Cars: one player car and three AI rivals. Arcade physics with a real
// velocity vector, so a handbrake drift slides the car sideways instead of
// just turning it; lap and position come from progress along the track's
// centreline, which is what the HUD and the race results read.

import { AI, TOTAL_LAPS } from './config.js';
import { angleDiff, clamp, lerp } from './random.js';
import { gridSlot, lateralOffset, nearestSample } from './track.js';

export function makeCar(def, name, isPlayer) {
  return {
    def, name, isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, drifting: false, offTrack: false,
    sampleIndex: 0, progress: 0, lap: 1, lapStart: 0,
    lapTimes: [], bestLap: null, finished: false, finishTime: null,
    position: 4, aiOffset: 0, aiSkill: 1, smoke: 0, scrape: 0,
  };
}

export function placeOnGrid(cars, track) {
  const stepLen = track.length / track.samples.length;
  cars.forEach((car, i) => {
    const slot = gridSlot(track, i);
    car.x = slot.x; car.y = slot.y; car.angle = slot.angle;
    car.vx = 0; car.vy = 0; car.speed = 0;
    // The grid sits behind the start line, so the first sample index is
    // near the end of the centreline; lap counting watches it wrap to 0.
    const back = 70 + Math.floor(i / 2) * 95;
    const idx = (track.samples.length - Math.round(back / stepLen)) % track.samples.length;
    car.sampleIndex = idx;
    car._prevDist = track.samples[idx].dist;
    car._totalDist = 0;
    car._gridBack = back;
    car.progress = -back;
    car.lap = 1; car.lapTimes = []; car.bestLap = null;
    car.finished = false; car.finishTime = null; car.drifting = false;
    car.aiOffset = (i - 1.5) * 26;
    car.aiSkill = 1.0 + (i % 3) * 0.03;
  });
}

// One physics step for the player car. dt in seconds.
export function stepPlayer(car, input, track, dt) {
  const forward = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const speedAlong = car.vx * forward.x + car.vy * forward.y;
  const accel = car.def.accel;
  if (input.up) {
    car.vx += forward.x * accel * dt;
    car.vy += forward.y * accel * dt;
  }
  if (input.down) {
    if (speedAlong > 30) { // brake
      car.vx -= forward.x * accel * 1.15 * dt;
      car.vy -= forward.y * accel * 1.15 * dt;
    } else { // reverse, slow
      car.vx -= forward.x * accel * 0.45 * dt;
      car.vy -= forward.y * accel * 0.45 * dt;
    }
  }
  // Steering: lighter at full speed so fast corners reward braking early,
  // but never zero at low speed, or a slow car could never turn back onto
  // the road after running wide.
  const speed = Math.hypot(car.vx, car.vy);
  const steerAuthority = clamp(0.3 + speed / 200, 0, 1) * (1 - clamp(speed / car.def.topSpeed, 0, 1) * 0.6);
  const steerRate = car.def.steer * steerAuthority * (input.brake ? 1.55 : 1);
  if (input.left) car.angle -= steerRate * dt;
  if (input.right) car.angle += steerRate * dt;

  // Grip pulls the velocity back toward the heading; drifting loosens it,
  // which is what makes the tail slide and the smoke appear.
  const grip = input.brake && speed > 200 ? 2.4 : car.def.grip;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const along = car.vx * fx + car.vy * fy;
  const latX = car.vx - fx * along, latY = car.vy - fy * along;
  const decay = Math.exp(-grip * dt);
  car.vx = fx * along + latX * decay;
  car.vy = fy * along + latY * decay;
  car.drifting = input.brake && speed > 200 && Math.abs(latX * fx + latY * fy) > 0;

  // Rolling drag, and a hard cap at the car's top speed.
  const drag = 0.35;
  car.vx *= Math.exp(-drag * dt);
  car.vy *= Math.exp(-drag * dt);
  const sp = Math.hypot(car.vx, car.vy);
  if (sp > car.def.topSpeed) {
    car.vx *= car.def.topSpeed / sp;
    car.vy *= car.def.topSpeed / sp;
  }
  if (sp < 8 && !input.up && !input.down) { car.vx = 0; car.vy = 0; }
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  constrainToRoad(car, track, dt);
  updateProgress(car, track);
}

// One AI step: chase a point ahead on the racing line, brake for corners,
// ease off when far ahead and push when far behind so the field stays close.
export function stepAI(car, track, playerProgress, dt, raceTime) {
  const s = track.samples[car.sampleIndex];
  const lookahead = AI.lookaheadBase + car.speed * AI.lookaheadPerSpeed;
  const stepLen = track.length / track.samples.length;
  const aheadIdx = (car.sampleIndex + Math.round(lookahead / stepLen)) % track.samples.length;
  const ahead = track.samples[aheadIdx];
  // Corner ahead: slow for the sharpest curve in the next stretch.
  let maxCurve = 0;
  for (let k = 0; k < 14; k++) {
    maxCurve = Math.max(maxCurve, track.samples[(car.sampleIndex + k * 3) % track.samples.length].curve);
  }
  let targetSpeed = car.def.topSpeed * car.aiSkill * (1 - Math.min(0.35, maxCurve * 0.6));
  const gap = playerProgress - car.progress;
  if (gap > AI.rubberBandNear) targetSpeed *= AI.rubberBandBoost;
  if (gap < -AI.rubberBandNear) targetSpeed *= AI.rubberBandEase;
  const nx = Math.cos(ahead.angle + Math.PI / 2);
  const ny = Math.sin(ahead.angle + Math.PI / 2);
  const tx = ahead.x + nx * car.aiOffset;
  const ty = ahead.y + ny * car.aiOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const turn = angleDiff(wantAngle, car.angle);
  car.angle += clamp(turn, -1.8 * dt, 1.8 * dt);
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const along = car.vx * fx + car.vy * fy;
  if (along < targetSpeed) {
    car.vx += fx * car.def.accel * dt;
    car.vy += fy * car.def.accel * dt;
  } else if (along > targetSpeed) {
    car.vx -= fx * car.def.accel * 0.8 * dt;
    car.vy -= fy * car.def.accel * 0.8 * dt;
  }
  const decay = Math.exp(-car.def.grip * dt);
  const latX = car.vx - fx * along, latY = car.vy - fy * along;
  car.vx = fx * along + latX * decay;
  car.vy = fy * along + latY * decay;
  car.vx *= Math.exp(-0.3 * dt);
  car.vy *= Math.exp(-0.3 * dt);
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = false;
  constrainToRoad(car, track, dt);
  updateProgress(car, track);
}

// Grass slows you down; the outer edge is a soft wall so nobody leaves the
// map. Sparks and a scrape mark show the hit without any sound needed.
function constrainToRoad(car, track, dt) {
  const found = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = found.index;
  const half = track.width / 2;
  car.offTrack = found.dist > half - 6;
  if (found.dist > half + 26) {
    // Soft wall: push the car back to the edge and strip only the outward
    // part of its velocity, so it can slide along the wall and steer back
    // onto the road instead of being pinned there.
    const s = found.sample;
    const dx = car.x - s.x, dy = car.y - s.y;
    const len = Math.hypot(dx, dy) || 1;
    const push = (half + 26 - found.dist);
    car.x += (dx / len) * push;
    car.y += (dy / len) * push;
    const outward = car.vx * (dx / len) + car.vy * (dy / len);
    if (outward > 0) {
      car.vx -= (dx / len) * outward;
      car.vy -= (dy / len) * outward;
    }
    car.scrape = 0.35;
  } else if (car.offTrack) {
    // Grass: heavy drag, and the car tops out well below road speed.
    const cap = car.def.topSpeed * 0.45;
    const sp = Math.hypot(car.vx, car.vy);
    if (sp > cap) {
      car.vx *= 1 - 0.55 * dt;
      car.vy *= 1 - 0.55 * dt;
    }
  }
  car.scrape = Math.max(0, car.scrape - dt);
}

// Progress is a monotonic total distance driven along the centreline: each
// frame adds the change in distance-along-track, wrapped into
// (-length/2, length/2] so crossing the start line adds a small positive
// delta instead of a huge negative jump. Lap = floor(total / length) + 1,
// so the first crossing from the grid (total = grid-to-line distance, far
// under one lap) does NOT count as a lap, and every later crossing does.
// Progress subtracts the grid offset so cars keep their staggered grid
// positions for ranking. Driving backwards over the line lowers the lap
// again instead of counting a phantom lap.
function updateProgress(car, track) {
  const found = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = found.index;
  const distAlong = track.samples[found.index].dist;
  if (car._prevDist == null) car._prevDist = distAlong;
  let delta = distAlong - car._prevDist;
  if (delta > track.length / 2) delta -= track.length;
  else if (delta < -track.length / 2) delta += track.length;
  car._prevDist = distAlong;
  car._totalDist = (car._totalDist ?? 0) + delta;
  const newLap = Math.max(1, Math.floor(car._totalDist / track.length) + 1);
  if (newLap > car.lap) {
    car.lap = newLap;
    car.lapCrossed = true;
  } else if (newLap < car.lap) {
    car.lap = newLap;
  }
  car.progress = car._totalDist - (car._gridBack ?? 0);
  car.lateral = lateralOffset(track, found.sample, car.x, car.y);
}

// Simple circle collisions between cars: push apart and trade a little speed.
export function collideCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const av = a.vx * nx + a.vy * ny;
        const bv = b.vx * nx + b.vy * ny;
        const swap = (av - bv) * 0.4;
        a.vx -= nx * swap; a.vy -= ny * swap;
        b.vx += nx * swap; b.vy += ny * swap;
      }
    }
  }
}

// Rank the field by progress; returns the cars in race order.
export function rankCars(cars) {
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => { car.position = i + 1; });
  return order;
}

export { lerp };
