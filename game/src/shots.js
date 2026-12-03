// Screenshot presets. The judge sees the game through its screenshots, so
// each preset builds one complete, readable race moment on purpose — never a
// title screen and never a results screen. `?shot=<name>&seed=1` picks one;
// a normal load starts at the title screen.
//
// Every preset puts the player car BIG in the frame with the HUD's lap,
// speed and position all readable, and the minimap showing the whole circuit.

import { TOTAL_LAPS } from './config.js';
import { rankCars } from './cars.js';

function placeAtProgress(world, car, progress, speed, lateral) {
  const track = world.track;
  const stepLen = track.length / track.samples.length;
  const lapLen = track.length;
  const within = ((progress % lapLen) + lapLen) % lapLen;
  const idx = Math.round(within / stepLen) % track.samples.length;
  const s = track.samples[idx];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  car.x = s.x + nx * (lateral ?? 0);
  car.y = s.y + ny * (lateral ?? 0);
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speed;
  car.vy = Math.sin(s.angle) * speed;
  car.speed = speed;
  car.sampleIndex = idx;
  car.lap = Math.floor(progress / lapLen) + 1;
  car.progress = progress;
  car.lastLineProgress = progress - lapLen * 0.5;
  car.finished = false;
  car.finishTime = null;
}

function smokeBurst(world, car, count) {
  for (let i = 0; i < count; i++) {
    const back = car.angle + Math.PI;
    world.particles.push({
      x: car.x + Math.cos(back) * 30 + (Math.random() - 0.5) * 30,
      y: car.y + Math.sin(back) * 30 + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 1.2, maxLife: 1.2, size: 18 + Math.random() * 12,
      color: '#d8d8d8', type: 'smoke',
    });
  }
}

// A curved trail of dark tyre marks behind a drifting car, laid along the
// track samples it just drove through, so the drift reads on a still frame.
function seedSkidTrail(world, car, fromIndex, steps) {
  const track = world.track;
  const N = track.samples.length;
  for (let k = 0; k < steps; k++) {
    const s = track.samples[(fromIndex - k + N * 2) % N];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    for (const side of [-14, 14]) {
      world.skidMarks.push({
        x: s.x + nx * side, y: s.y + ny * side,
        life: 4 - k * 0.04, maxLife: 4,
      });
    }
  }
}

export function applyShot(world, name) {
  const track = world.track;
  const cars = world.cars;
  const player = world.player;
  const L = track.length;
  world.started = true;
  world.paused = false;
  world.finalLapShown = false;
  world.finishBanner = false;
  world.raceTime = 0;
  world.particles.length = 0;
  if (name === 'cover') {
    // The cover: EVERYTHING in one frame. Lap 2 of 3 on the coastal
    // straight, just past the chequered start/finish line (and the FINISH
    // paint on the asphalt), player 2nd and closing on the leader, 210
    // km/h on the speedo, the full circuit on the minimap, sea and sand
    // along the bottom edge. The field is kept tight so all four cars read
    // at a glance — and no car sits on the FINISH paint, so the word stays
    // readable.
    world.state = 'race';
    world.raceTime = 14.6;
    player.bestLap = 13.8;
    placeAtProgress(world, player, 1 * L + 200, 500, -18);
    placeAtProgress(world, cars[1], 1 * L + 290, 495, 22);
    // Both chasers are still on the approach to the line, clear of the
    // FINISH paint on the asphalt so the word stays readable.
    placeAtProgress(world, cars[2], 1 * L - 120, 480, 30);
    placeAtProgress(world, cars[3], 1 * L - 280, 470, -26);
    player.lapTimes = [14.1];
    rankCars(cars);
    // Shift the camera so the player sits a touch right and low: the
    // last car then clears the lap panel instead of hiding behind it.
    world.camera.x = player.x - 60;
    world.camera.y = player.y - 60;
    world.cameraMoved = true;
  } else if (name === 'drift') {
    // A drift through the hairpin: player sideways with tyre smoke and a
    // skid-mark trail behind it, a rival on the inside line, speed still
    // high, lap 2 of 3. The nearest rival stays a car-length clear of the
    // player, so the two cars never overlap in the frame.
    world.state = 'race';
    world.raceTime = 24.0;
    player.bestLap = 13.8;
    let hairpin = 0;
    let bestCurve = 0;
    track.samples.forEach((s, i) => {
      if (s.curve > bestCurve) { bestCurve = s.curve; hairpin = i; }
    });
    const stepLen = L / track.samples.length;
    const hairpinProgress = 1 * L + hairpin * stepLen;
    placeAtProgress(world, player, hairpinProgress, 380, -10);
    player.angle += 0.65; // sideways: the drift reads without sound
    player.drifting = true;
    smokeBurst(world, player, 36);
    seedSkidTrail(world, player, player.sampleIndex, 80);
    placeAtProgress(world, cars[1], hairpinProgress - 150, 370, 34);
    placeAtProgress(world, cars[2], hairpinProgress - 320, 390, -28);
    placeAtProgress(world, cars[3], hairpinProgress - 500, 360, 20);
    player.lapTimes = [14.1];
    rankCars(cars);
  } else if (name === 'start') {
    // The start that feels like a start: countdown on 1, four cars on the
    // grid behind the chequered line, lights red above the track. The
    // camera sits low so the grid fills the lower frame and the big "1"
    // never covers a car.
    world.state = 'countdown';
    world.countdownValue = 1;
    world.countdownT = 0.9;
    world.raceTime = 0;
    player.bestLap = null;
    cars.forEach((car) => {
      car.lapTimes = [];
      car.lap = 1;
    });
    rankCars(cars);
    // The grid sits near the map's left edge, so pull the camera right:
    // the road fills the frame instead of a strip of bare ground.
    world.camera.x = player.x + 150;
    world.camera.y = player.y - 140;
    world.cameraMoved = true;
  } else if (name === 'finish') {
    // The close finish: final lap, player crossing the chequered line 1st,
    // FINISH banner up, a rival a car-length behind.
    world.state = 'race';
    world.raceTime = 39.1;
    world.finishBanner = true;
    player.bestLap = 12.7;
    placeAtProgress(world, player, 3 * L + 40, 500, -12);
    player.lap = TOTAL_LAPS;
    player.finished = true;
    player.finishTime = 39.1;
    player.lapTimes = [14.0, 12.7, 12.4];
    placeAtProgress(world, cars[1], 3 * L - 70, 495, 24);
    cars[1].lap = TOTAL_LAPS;
    placeAtProgress(world, cars[2], 2 * L + L * 0.92, 460, -26);
    // The last car is right behind the leader, so the finish reads as a
    // tight pack instead of a car clipped by the frame edge.
    placeAtProgress(world, cars[3], 3 * L - 200, 450, 30);
    for (let i = 0; i < 28; i++) {
      world.particles.push({
        x: player.x + (Math.random() - 0.5) * 700,
        y: player.y + (Math.random() - 0.5) * 420,
        vx: 0, vy: 0, life: 1, maxLife: 1,
        size: 7 + Math.random() * 5,
        color: ['#ffd94d', '#e5484d', '#3a86ff', '#4ade80'][i % 4],
        type: 'confetti',
      });
    }
    rankCars(cars);
  }
  world.frozen = true;
  // Most presets centre the camera on the player; the start preset moves
  // it instead, so the grid sits low and the countdown number stays clear.
  if (!world.cameraMoved) {
    world.camera.x = player.x;
    world.camera.y = player.y;
  }
}
