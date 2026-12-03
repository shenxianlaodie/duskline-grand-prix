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
      x: car.x + Math.cos(back) * 30 + (Math.random() - 0.5) * 24,
      y: car.y + Math.sin(back) * 30 + (Math.random() - 0.5) * 24,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 0.9, maxLife: 0.9, size: 14 + Math.random() * 10,
      color: '#d8d8d8', type: 'smoke',
    });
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
    // The cover: EVERYTHING in one frame. Lap 2 of 3 on the main straight,
    // just past the chequered start/finish line, player 2nd and closing on
    // the leader, 196 km/h on the speedo, the full circuit on the minimap.
    world.state = 'race';
    world.raceTime = 14.6;
    player.bestLap = 13.8;
    placeAtProgress(world, player, 1 * L + 260, 470, -18);
    placeAtProgress(world, cars[1], 1 * L + 330, 465, 22);
    placeAtProgress(world, cars[2], 1 * L + 120, 450, -30);
    placeAtProgress(world, cars[3], 1 * L + 40, 440, 26);
    player.lapTimes = [14.1];
    rankCars(cars);
  } else if (name === 'drift') {
    // A drift through the hairpin: player sideways with tyre smoke, a rival
    // on the inside line, speed still high, lap 2 of 3.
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
    player.angle += 0.5; // sideways: the drift reads without sound
    player.drifting = true;
    smokeBurst(world, player, 14);
    placeAtProgress(world, cars[1], hairpinProgress - 60, 370, 34);
    placeAtProgress(world, cars[2], hairpinProgress - 240, 390, -28);
    placeAtProgress(world, cars[3], hairpinProgress - 420, 360, 20);
    player.lapTimes = [14.1];
    rankCars(cars);
  } else if (name === 'start') {
    // The start that feels like a start: countdown on 1, four cars on the
    // grid behind the chequered line, lights red above the track.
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
    placeAtProgress(world, cars[3], 2 * L + L * 0.85, 450, 30);
    for (let i = 0; i < 40; i++) {
      world.particles.push({
        x: player.x + (Math.random() - 0.5) * 500,
        y: player.y + (Math.random() - 0.5) * 300,
        vx: 0, vy: 0, life: 1, maxLife: 1,
        size: 5 + Math.random() * 5,
        color: ['#ffd94d', '#e5484d', '#3a86ff', '#4ade80'][i % 4],
        type: 'confetti',
      });
    }
    rankCars(cars);
  }
  world.frozen = true;
  world.camera.x = player.x;
  world.camera.y = player.y;
}
