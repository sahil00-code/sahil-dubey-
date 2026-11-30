// PITWALL — static data: teams, circuits, tyre compounds, engine modes.
// All teams, drivers and circuits are fictional.
window.PW = window.PW || {};
(function (PW) {
  // perf = seconds per lap slower than the fastest car. drivers: [name, code, skill delta (s)]
  PW.TEAMS = [
    { id: 'aur', accent: '#13213f', name: 'Aurora Racing',     color: '#ff7a1a', perf: 0.00, drivers: [['Leo Varga', 'VAR', -0.10], ['Mika Sato', 'SAT', 0.10]] },
    { id: 'vor', accent: '#0b0d12', name: 'Vortex GP',         color: '#19d3c5', perf: 0.15, drivers: [['Elias Brandt', 'BRA', -0.05], ['Tomas Okafor', 'OKA', 0.12]] },
    { id: 'fer', accent: '#ffffff', name: 'Ferro Corse',       color: '#e8102d', perf: 0.25, drivers: [['Luca Moretti', 'MOR', 0.00], ['Javier Ruiz', 'RUI', 0.08]] },
    { id: 'hel', accent: '#ffd23f', name: 'Helix Motorsport',  color: '#3b6bff', perf: 0.38, drivers: [['Noah Lindqvist', 'LIN', 0.05], ['Kai Tanaka', 'TAN', 0.15]] },
    { id: 'nov', accent: '#ffffff', name: 'Nova Dynamics',     color: '#b06bff', perf: 0.60, drivers: [['Arjun Mehta', 'MEH', 0.00], ['Felix Duval', 'DUV', 0.20]] },
    { id: 'kes', accent: '#101418', name: 'Kestrel Racing',    color: '#2ecc71', perf: 0.80, drivers: [['Oscar Hale', 'HAL', 0.05], ['Rafael Costa', 'COS', 0.18]] },
    { id: 'sol', accent: '#15171c', name: 'Solaris Team',      color: '#ffd400', perf: 0.95, drivers: [['Yuki Mori', 'MRI', 0.10], ['Ben Archer', 'ARC', 0.20]] },
    { id: 'tit', accent: '#0b0d12', name: 'Titan Works',       color: '#a7b0bd', perf: 1.10, drivers: [['Viktor Petrov', 'PET', 0.05], ['Sam Kowalski', 'KOW', 0.25]] },
    { id: 'mer', accent: '#ffffff', name: 'Meridian GP',       color: '#ff5fa2', perf: 1.25, drivers: [['Dev Kapoor', 'KAP', 0.08], ['Lars Jensen', 'JEN', 0.22]] },
    { id: 'cor', accent: '#262b33', name: 'Corvo Racing',      color: '#a3e635', perf: 1.40, drivers: [['Hugo Laurent', 'LAU', 0.10], ['Theo Nakamura', 'NAK', 0.30]] },
  ];

  // Control points (0-100 space, y down). The spline passes through them; point 0 sits on the main straight.
  PW.CIRCUITS = [
    {
      id: 'porto', name: 'Porto Azul', place: 'Coastal street circuit', length: 5100, pitLoss: 21.0, abrasion: 1.0, grip: 36,
      blurb: 'Tight harbour hairpins, two long DRS straights. Overtaking is possible but track position is king.',
      points: [[10, 80], [40, 80], [70, 80], [88, 78], [92, 65], [80, 55], [65, 58], [55, 50], [60, 35], [78, 30], [90, 20], [80, 8], [55, 10], [35, 15], [25, 28], [30, 42], [20, 55], [8, 62]],
    },
    {
      id: 'kalt', name: 'Kaltberg Ring', place: 'Alpine high-speed circuit', length: 5600, pitLoss: 19.0, abrasion: 1.18, grip: 38,
      blurb: 'Fast, flowing and brutal on tyres. Cheap pit lane — expect two-stoppers.',
      points: [[15, 75], [45, 75], [75, 75], [90, 65], [88, 45], [75, 40], [70, 25], [80, 12], [60, 6], [40, 12], [45, 28], [35, 40], [18, 35], [8, 50], [8, 65]],
    },
    {
      id: 'sakura', name: 'Sakura Hills', place: 'Twisty parkland circuit', length: 4800, pitLoss: 22.5, abrasion: 0.88, grip: 35,
      blurb: 'Twenty-one turns and a long pit lane. Gentle on tyres, hard to pass — the one-stop rules.',
      points: [[20, 85], [50, 85], [75, 85], [90, 75], [85, 60], [70, 62], [60, 70], [50, 62], [55, 48], [72, 45], [88, 38], [85, 20], [68, 15], [55, 25], [40, 18], [25, 10], [10, 20], [15, 38], [30, 45], [28, 60], [12, 68]],
    },
  ];

  // life = laps to 100% wear in a full-length (52 lap) race; degK = s lost per lap of age.
  PW.COMPOUNDS = {
    S: { name: 'Soft',         color: '#ff3341', offset: 0.00, life: 18, degK: 0.085, slick: true },
    M: { name: 'Medium',       color: '#ffd23f', offset: 0.60, life: 28, degK: 0.052, slick: true },
    H: { name: 'Hard',         color: '#f2f2f2', offset: 1.10, life: 40, degK: 0.034, slick: true },
    I: { name: 'Intermediate', color: '#2fd161', offset: 0.00, life: 30, degK: 0.050, slick: false },
    W: { name: 'Full Wet',     color: '#3b8bff', offset: 0.00, life: 36, degK: 0.045, slick: false },
  };

  PW.MODES = {
    push: { label: 'Push',     dt: -0.35, wear: 1.35, fuel: 1.12 },
    std:  { label: 'Balanced', dt: 0.00,  wear: 1.00, fuel: 1.00 },
    save: { label: 'Conserve', dt: 0.50,  wear: 0.72, fuel: 0.88 },
  };

  PW.POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  PW.NUMBERS = [7, 12, 3, 21, 5, 16, 9, 28, 30, 42, 8, 19, 26, 33, 11, 47, 6, 60, 13, 88];

  // Small seeded PRNG (mulberry32) so races and Monte Carlo runs are reproducible.
  PW.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  PW.gauss = (r) => (r() + r() + r() + r() - 2) * 1.732;
  PW.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  PW.mod = (v, m) => ((v % m) + m) % m;
})(window.PW);
