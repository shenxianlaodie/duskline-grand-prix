// Duskline Grand Prix — the game loop: title, countdown, race, pause and
// results. The race is 3 laps against 3 AI rivals on one of two original
// circuits; position comes from progress along the track, and the finish
// order is the order cars cross the line on the final lap.

import { CARS, TOTAL_LAPS, TRACKS } from './config.js';
import { makeRng } from './random.js';
import { clearPressed, createInput } from './input.js';
import { buildTrack } from './track.js';
import { collideCars, makeCar, placeOnGrid, rankCars, stepAI, stepPlayer } from './cars.js';
import { buildTrackLayer, drawGame, drawHUD, drawOverlay } from './render.js';
import { applyShot } from './shots.js';
import {
  countdownBeep, createAudio, finishFanfare, lapBeep,
  scrapeSound, unlockAudio, updateEngine,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  canvas.width = 1280;
  canvas.height = 720;
}
fitCanvas();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shotName = params.get('shot');
const rng = makeRng(seed);

const input = createInput();
const audio = createAudio();

let trackIndex = 0;
let carIndex = 0;

// Screenshot staging picks its circuit: the cover and the finish run on
// the coastal Dusk Coast track (sea and sand in frame), the drift and the
// start on Sunset Loop's hairpin and grid. Normal play starts on Sunset Loop.
if (shotName === 'cover' || shotName === 'finish') trackIndex = 2;

function buildWorld() {
  const track = buildTrack(TRACKS[trackIndex], 132);
  const layer = buildTrackLayer(track, seed * 7 + trackIndex);
  const cars = [];
  const playerDef = CARS[carIndex];
  cars.push(makeCar(playerDef, 'You', true));
  const rivals = CARS.filter((_, i) => i !== carIndex);
  const names = ['Mara', 'Juno', 'Kip'];
  rivals.forEach((def, i) => cars.push(makeCar(def, names[i], false)));
  placeOnGrid(cars, track);
  return {
    track, layer, cars,
    player: cars[0],
    camera: { x: cars[0].x, y: cars[0].y },
    particles: [],
    skidMarks: [],
    state: 'title',
    raceTime: 0,
    countdownValue: 3,
    countdownT: 0,
    finalLapShown: false,
    finishBanner: false,
    finishShownAt: 0,
    results: null,
    frozen: false,
    started: false,
    paused: false,
    prevLap: 1,
  };
}

let world = buildWorld();

function startRace() {
  world = buildWorld();
  world.state = 'countdown';
  world.countdownValue = 3;
  world.countdownT = 0;
  countdownBeep(audio, false);
  announce('Race starting. Three, two, one.');
}

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function spawnSmoke(car) {
  if (!car.drifting) return;
  const back = car.angle + Math.PI;
  world.particles.push({
    x: car.x + Math.cos(back) * 32 + (Math.random() - 0.5) * 14,
    y: car.y + Math.sin(back) * 32 + (Math.random() - 0.5) * 14,
    vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20,
    life: 0.7, maxLife: 0.7, size: 10 + Math.random() * 8,
    color: '#d8d8d8', type: 'smoke',
  });
}

// While a car drifts its rear wheels leave a dark mark on the asphalt: two
// points per frame, one per wheel, fading over a few seconds.
function spawnSkidMarks(car) {
  if (!car.drifting) return;
  const back = Math.cos(car.angle + Math.PI), backY = Math.sin(car.angle + Math.PI);
  const perpX = Math.cos(car.angle + Math.PI / 2), perpY = Math.sin(car.angle + Math.PI / 2);
  for (const side of [-14, 14]) {
    world.skidMarks.push({
      x: car.x + back * 30 + perpX * side,
      y: car.y + backY * 30 + perpY * side,
      life: 4, maxLife: 4,
    });
  }
  if (world.skidMarks.length > 400) world.skidMarks.splice(0, world.skidMarks.length - 400);
}

function updateSkidMarks(dt) {
  for (const m of world.skidMarks) m.life -= dt;
  world.skidMarks = world.skidMarks.filter((m) => m.life > 0);
}

function spawnSparks(car) {
  for (let i = 0; i < 6; i++) {
    world.particles.push({
      x: car.x + (Math.random() - 0.5) * 40,
      y: car.y + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
      life: 0.35, maxLife: 0.35, size: 3 + Math.random() * 3,
      color: '#ffb03a', type: 'spark',
    });
  }
}

function updateParticles(dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.particles.length > 220) world.particles.splice(0, world.particles.length - 220);
}

function finishRace(car, now) {
  car.finished = true;
  car.finishTime = now;
  car.lapTimes.push(now - car.lapStart);
  if (car.isPlayer) {
    world.finishBanner = true;
    world.finishShownAt = now;
    finishFanfare(audio);
    announce(`Finished ${car.position === 1 ? 'first' : `in position ${car.position}`}.`);
    for (let i = 0; i < 60; i++) {
      world.particles.push({
        x: car.x + (Math.random() - 0.5) * 600,
        y: car.y + (Math.random() - 0.5) * 360,
        vx: 0, vy: -20 - Math.random() * 30, life: 1.2, maxLife: 1.2,
        size: 5 + Math.random() * 5,
        color: ['#ffd94d', '#e5484d', '#3a86ff', '#4ade80'][i % 4],
        type: 'confetti',
      });
    }
  }
}

function step(dt) {
  const held = input.held;
  const pressed = input.pressed;

  if (pressed.has('pause') && (world.state === 'race' || world.state === 'paused')) {
    world.state = world.state === 'race' ? 'paused' : 'race';
  }
  if (pressed.has('restart') && world.state !== 'title') startRace();

  if (world.state === 'title') {
    if (pressed.has('car1')) carIndex = 0;
    if (pressed.has('car2')) carIndex = 1;
    if (pressed.has('car3')) carIndex = 2;
    if (pressed.has('car4')) carIndex = 3;
    if (pressed.has('track')) {
      trackIndex = (trackIndex + 1) % TRACKS.length;
      world = buildWorld();
    }
    if (pressed.has('car1') || pressed.has('car2') || pressed.has('car3') || pressed.has('car4')) {
      world = buildWorld();
    }
    if (pressed.has('enter')) {
      unlockAudio(audio);
      startRace();
    }
  } else if (world.state === 'countdown') {
    world.countdownT += dt;
    const next = 3 - Math.floor(world.countdownT);
    if (next !== world.countdownValue && next >= 0) {
      world.countdownValue = next;
      countdownBeep(audio, next === 0);
    }
    if (world.countdownT >= 3) {
      world.state = 'race';
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      announce('Go! Lap 1 of 3.');
    }
  } else if (world.state === 'race') {
    world.raceTime += dt;
    const player = world.player;
    stepPlayer(player, held, world.track, dt);
    const playerProgress = player.progress;
    for (const car of world.cars) {
      if (!car.isPlayer && !car.finished) stepAI(car, world.track, playerProgress, dt, world.raceTime);
      if (!car.isPlayer && car.finished) {
        // A finished rival coasts on at half speed.
        car.x += car.vx * dt * 0.4;
        car.y += car.vy * dt * 0.4;
      }
    }
    collideCars(world.cars);
    // Lap crossings: record the lap time, beep, and flag the final lap.
    for (const car of world.cars) {
      if (car.lapCrossed) {
        car.lapCrossed = false;
        const lapTime = world.raceTime - car.lapStart;
        if (car.lap <= TOTAL_LAPS) {
          // Only reset the lap clock for a counted lap: when the car crosses
          // into lap TOTAL_LAPS + 1, lapStart must stay at the final lap's
          // start so finishRace records the real final lap time, not 0.
          car.lapStart = world.raceTime;
          car.lapTimes.push(lapTime);
          if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
          if (car.isPlayer) {
            lapBeep(audio);
            if (car.lap === TOTAL_LAPS) world.finalLapShown = true;
            announce(`Lap ${car.lap} of ${TOTAL_LAPS}.`);
          }
        }
      }
      if (car.lap > TOTAL_LAPS && !car.finished) finishRace(car, world.raceTime);
    }
    rankCars(world.cars);
    if (player.drifting) spawnSmoke(player);
    spawnSkidMarks(player);
    if (player.scrape > 0.3) { spawnSparks(player); scrapeSound(audio); player.scrape = 0; }
    updateParticles(dt);
    updateSkidMarks(dt);
    updateEngine(audio, player.speed, player.def.topSpeed, player.drifting, true);
    // Results once the player finishes and the banner has shown, or when
    // every car has finished.
    const allDone = world.cars.every((c) => c.finished);
    if ((player.finished && world.raceTime - world.finishShownAt > 4) || allDone) {
      world.results = rankCars(world.cars);
      world.state = 'results';
      updateEngine(audio, 0, 1, false, false);
    }
    // Camera follows the player.
    world.camera.x = player.x;
    world.camera.y = player.y;
  } else if (world.state === 'results') {
    if (pressed.has('restart')) startRace();
    if (pressed.has('enter')) world = buildWorld();
  }
  updateParticles(0); // keep staged particles still while frozen
  clearPressed(input);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!world.frozen) step(dt);
  drawGame(ctx, world);
  if (world.state !== 'title') drawHUD(ctx, world);
  drawOverlay(ctx, world);
  requestAnimationFrame(frame);
}

// Test hook: the playtest reads race state through this, nothing else uses it.
window.__getWorld = () => world;
window.__shotReady = false;

// Screenshot staging: freeze the staged moment, then tell the shot tool
// the frame is ready to capture.
if (shotName) {
  world.state = 'race';
  applyShot(world, shotName);
  setTimeout(() => { window.__shotReady = true; }, 500);
}

requestAnimationFrame(frame);
