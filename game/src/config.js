// Duskline Grand Prix — configuration: tracks, cars and race constants.
// Everything here is original: the two circuits and the four cars are our own
// shapes, names and numbers, nothing copied from a commercial racing game.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 132;

// Two circuits. Each is a closed loop of control points on a 2600x1700 map;
// track.js turns them into a smooth centreline. The start/finish line sits
// on the long bottom straight (control point 0), so the first straight is
// where the grid lines up and where a finish reads at a glance.
export const TRACKS = [
  {
    id: 'sunset',
    name: 'Sunset Loop',
    blurb: 'Fast sweepers, one hairpin, a long final straight.',
    points: [
      [420, 1390], [900, 1520], [1500, 1490], [2050, 1370],
      [2330, 1040], [2260, 640], [1960, 410], [1500, 340],
      [1100, 420], [860, 640], [1060, 900], [700, 1050], [380, 1100],
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour Hairpin',
    blurb: 'Tight chicane, two hairpins, short bursts between corners.',
    points: [
      [400, 1180], [950, 1450], [1650, 1470], [2210, 1240],
      [2380, 840], [2140, 500], [1580, 380], [960, 400],
      [520, 620], [700, 920],
    ],
  },
  {
    id: 'coast',
    name: 'Dusk Coast',
    blurb: 'A long seaside straight, one big carousel, a double-apex hairpin.',
    coast: true,
    points: [
      [420, 1380], [950, 1510], [1550, 1480], [2120, 1320],
      [2400, 980], [2380, 620], [2050, 400], [1500, 330],
      [980, 380], [640, 600], [840, 880], [580, 1060], [370, 1130],
    ],
  },
];

// Four cars: the player picks one on the title screen (keys 1-4), the other
// three become rivals. Different top speed / acceleration / grip, so each
// car and each track play differently.
export const CARS = [
  { id: 'comet', name: 'Comet', color: '#e5484d', dark: '#8f1d20', topSpeed: 560, accel: 430, grip: 8.0, steer: 2.0, number: 7 },
  { id: 'azure', name: 'Azure', color: '#3a86ff', dark: '#1c4d9e', topSpeed: 545, accel: 470, grip: 8.6, steer: 2.1, number: 12 },
  { id: 'amber', name: 'Amber', color: '#f5a623', dark: '#9e6408', topSpeed: 575, accel: 400, grip: 7.4, steer: 1.9, number: 23 },
  { id: 'violet', name: 'Violet', color: '#8e6fd8', dark: '#4e3485', topSpeed: 535, accel: 500, grip: 9.2, steer: 2.3, number: 44 },
];

export const RIVAL_NAMES = ['Mara', 'Juno', 'Kip', 'Sena'];

// How far ahead of the car the AI aims, and how the field stays close.
export const AI = {
  lookaheadBase: 150,
  lookaheadPerSpeed: 0.55,
  rubberBandNear: 600,   // px of progress gap that triggers catch-up / easing
  rubberBandBoost: 1.12, // speed multiplier when far behind the player
  rubberBandEase: 0.95,  // speed multiplier when far ahead of the player
};

// Speed shown on the HUD: px/s * this = km/h.
export const SPEED_DISPLAY = 0.42;
