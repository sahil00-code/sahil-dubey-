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
      blurb: 'Tight harbour hairpins, two long straight-mode zones. Overtaking is possible but track position is king.',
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
    // ---- real circuits (hand-drawn approximations: corner sequence, shape and length, no elevation) ----
    {
      id: 'monza', real: true, flag: '🇮🇹', name: 'Monza', place: 'Italy · Temple of Speed', length: 5793, pitLoss: 24, abrasion: 0.92, grip: 27.9,
      blurb: 'Flat-out straights, first-gear chicanes, the Lesmos and the Parabolica. Low downforce, late braking, slipstream battles.',
      points: [[70,85],[45,85],[24,85],[18,84],[16,81],[14,82],[11,80],[7,70],[7,55],[10,43],[12,39],[14,37],[13,33],[14,25],[18,19],[24,15],[30,17],[45,25],[60,33],[66,36],[69,40],[73,41],[77,45],[84,55],[89,65],[91,75],[87,83],[80,86]],
    },
    {
      id: 'spa', real: true, flag: '🇧🇪', name: 'Spa-Francorchamps', place: 'Belgium · Ardennes forest', length: 7004, pitLoss: 18.5, abrasion: 1.05, grip: 30.6,
      blurb: 'The longest lap: La Source hairpin, Eau Rouge and Raidillon, the Kemmel straight, Pouhon and Blanchimont. Famous for sudden rain.',
      points: [[20,62],[18,50],[17,44],[19,40],[22,41],[23,45],[26,52],[29,57],[32,53],[45,38],[60,25],[70,17],[74,13],[77,15],[79,12],[83,15],[86,24],[84,30],[80,28],[75,35],[73,44],[77,51],[83,56],[84,61],[82,69],[75,74],[60,80],[45,84],[33,82],[28,78],[25,74],[22,71],[24,67],[21,64]],
    },
    {
      id: 'silverstone', real: true, flag: '🇬🇧', name: 'Silverstone', place: 'Great Britain · former airfield', length: 5891, pitLoss: 20, abrasion: 1.2, grip: 25.6,
      blurb: 'High-speed sweeps through Copse and Maggotts-Becketts-Chapel, the Hangar straight and Stowe. Hard on tyres.',
      points: [[30,85],[45,84],[55,82],[62,82],[68,86],[72,90],[76,88],[74,84],[70,80],[76,70],[78,55],[78,48],[74,44],[70,44],[66,46],[63,42],[64,35],[62,25],[59,15],[54,10],[48,10],[43,13],[40,18],[36,22],[28,35],[20,50],[16,58],[17,64],[20,69],[18,75],[20,80],[25,84]],
    },
    {
      id: 'monaco', real: true, flag: '🇲🇨', name: 'Monaco', place: 'Monte Carlo · street circuit', length: 3337, pitLoss: 19, abrasion: 0.7, grip: 20.7,
      blurb: 'Sainte Dévote, Casino Square, the hairpin, the tunnel and the swimming pool. Barely any overtaking: qualifying and strategy decide it.',
      points: [[20,75],[32,73],[42,70],[47,67],[48,62],[54,52],[60,42],[63,37],[67,34],[71,35],[73,39],[76,46],[74,50],[70,52],[67,56],[70,59],[74,57],[80,62],[82,67],[78,74],[68,80],[56,84],[50,84],[47,86],[44,84],[38,86],[34,84],[30,86],[27,88],[24,86],[20,88],[16,88],[13,85],[14,81],[16,77]],
    },
    {
      id: 'interlagos', real: true, flag: '🇧🇷', name: 'Interlagos', place: 'Brazil · São Paulo', length: 4309, pitLoss: 21, abrasion: 1.05, grip: 19.7,
      blurb: 'Anticlockwise: the Senna S, a long back straight, the twisty infield and the climb to the line. Great racing, changeable weather.',
      points: [[70,20],[55,18],[42,20],[36,24],[34,30],[30,33],[26,40],[28,48],[40,62],[52,72],[58,76],[62,72],[68,64],[70,56],[66,50],[58,48],[52,44],[50,38],[55,36],[62,40],[70,46],[80,48],[86,40],[84,28],[78,22]],
    },
    {
      id: 'suzuka', real: true, flag: '🇯🇵', name: 'Suzuka', place: 'Japan · figure-of-eight', length: 5807, pitLoss: 22.5, abrasion: 1.1, grip: 22.8, bridge: { pt: [55, 50], pass: 2, h: 7.5, span: 300 },
      blurb: 'The only figure-of-eight: the Esses, Degner, under the bridge to the hairpin, Spoon, back over the bridge into 130R and the Casio chicane.',
      points: [[36,84],[24,84],[14,82],[10,76],[12,69],[16,63],[19,59],[21,54],[24,51],[26,46],[26,39],[24,33],[25,27],[29,24],[34,26],[41,33],[48,42],[55,50],[60,55],[66,61],[70,66],[74,64],[73,58],[76,46],[80,36],[84,31],[82,25],[76,25],[68,33],[60,44],[55,50],[50,56],[45,62],[43,68],[41,74],[43,77],[41,80]],
    },
    {
      id: 'singapore', real: true, flag: '🇸🇬', name: 'Singapore', place: 'Marina Bay · night street circuit', length: 4940, pitLoss: 28, abrasion: 0.9, grip: 14.5, nightRace: 'night',
      blurb: 'Hot, humid and under floodlights: 19 corners between the walls of Marina Bay, a long pit lane and safety cars almost every year.',
      points: [[25,85],[45,85],[60,85],[66,84],[68,80],[72,79],[74,75],[76,60],[77,45],[78,38],[74,34],[60,33],[45,32],[40,30],[38,26],[34,25],[30,28],[28,34],[27,45],[27,52],[32,55],[40,56],[46,60],[44,66],[38,67],[32,70],[28,74],[22,76],[16,78],[15,83],[19,86]],
    },
    {
      id: 'abudhabi', real: true, flag: '🇦🇪', name: 'Abu Dhabi', place: 'Yas Marina · twilight finale', length: 5281, pitLoss: 22, abrasion: 0.85, grip: 18.9, nightRace: 'dusk',
      blurb: 'The season finale from sunset into night: two long straight-mode zones, the banked turn 9 and the marina section under the hotel.',
      points: [[22,82],[36,82],[42,80],[44,75],[42,70],[46,66],[53,64],[70,50],[86,36],[91,28],[89,20],[83,19],[70,26],[55,36],[42,46],[35,52],[31,58],[33,64],[29,68],[31,72],[25,74],[17,75],[13,78],[16,82]],
    },
    {
      id: 'bahrain', real: true, flag: '🇧🇭', name: 'Bahrain', place: 'Sakhir · desert night race', length: 5412, pitLoss: 22.5, abrasion: 1.25, grip: 23.5, nightRace: 'night',
      blurb: 'The season opener under floodlights: heavy braking into turn 1, a twisty infield, the tricky turn 10 and an abrasive surface that eats rear tyres.',
      points: [[70,15],[70,40],[70,65],[69,80],[66,86],[60,86],[57,80],[55,74],[50,70],[38,70],[30,70],[24,68],[22,62],[26,56],[22,50],[26,44],[30,38],[26,32],[20,34],[16,40],[14,48],[10,46],[9,36],[10,22],[16,10],[26,9],[36,13],[42,21],[50,24],[60,18],[64,12],[68,11]],
    },
    {
      id: 'melbourne', real: true, flag: '🇦🇺', name: 'Albert Park', place: 'Melbourne · lakeside park circuit', length: 5278, pitLoss: 19, abrasion: 0.95, grip: 20.6, 
      blurb: 'Fast and flowing around the lake: the turn 1-2 chicane, quick esses at 9-10 and four straight-mode zones. Safety cars are common.',
      points: [[20,80],[38,80],[55,80],[62,79],[66,75],[70,78],[76,74],[78,66],[79,50],[80,38],[76,30],[70,22],[60,16],[48,14],[35,14],[28,16],[24,22],[18,30],[15,42],[14,52],[18,58],[14,64],[16,72],[18,77]],
    },
    {
      id: 'barcelona', real: true, flag: '🇪🇸', name: 'Barcelona', place: 'Spain · Circuit de Catalunya', length: 4657, pitLoss: 21, abrasion: 1.15, grip: 30.8, 
      blurb: 'The test track every team knows: long turn 3, Campsa, the La Caixa hairpin and a long final sweep. Hard to overtake, hard on front tyres.',
      points: [[20,20],[40,20],[60,20],[68,22],[70,28],[76,34],[80,44],[76,52],[68,56],[62,52],[56,52],[54,58],[58,66],[64,70],[68,78],[66,86],[58,88],[45,88],[32,88],[26,85],[27,79],[33,75],[35,69],[29,63],[26,57],[22,52],[24,46],[20,40],[17,32],[17,25]],
    },
    {
      id: 'montreal', real: true, flag: '🇨🇦', name: 'Montreal', place: 'Canada · Île Notre-Dame', length: 4361, pitLoss: 18, abrasion: 0.9, grip: 19.7, 
      blurb: 'Stop-go island circuit: the Senna hairpin, chicanes, the slow hairpin and the long back straight to the Wall of Champions. Brakes suffer.',
      points: [[60,37],[70,37],[78,37],[84,40],[84,47],[78,50],[70,51],[66,54],[60,52],[52,52],[46,54],[40,57],[34,55],[28,55],[22,58],[16,57],[10,54],[9,47],[14,40],[22,37],[35,36],[48,36],[53,34],[56,38]],
    },
    {
      id: 'redbull', real: true, flag: '🇦🇹', name: 'Red Bull Ring', place: 'Austria · Styrian mountains', length: 4318, pitLoss: 19.5, abrasion: 1, grip: 25, 
      blurb: 'Ten corners in the hills: up to turn 1, the long climb to the Remus hairpin and fast sweepers back down. The shortest lap of the year.',
      points: [[30,80],[55,80],[72,80],[80,76],[82,68],[84,40],[86,20],[84,12],[76,12],[55,20],[38,26],[30,28],[26,34],[28,42],[24,48],[20,54],[22,62],[18,68],[16,76],[21,80]],
    },
    {
      id: 'cota', real: true, flag: '🇺🇸', name: 'COTA', place: 'Austin · Circuit of the Americas', length: 5513, pitLoss: 20, abrasion: 1.05, grip: 23.4, 
      blurb: 'Steep climb to the turn 1 hairpin, Silverstone-style esses, a 1 km back straight and a triple-apex stadium section.',
      points: [[70,85],[50,85],[36,84],[28,82],[26,74],[30,66],[24,60],[30,54],[24,48],[30,42],[26,36],[28,28],[24,20],[30,14],[38,18],[60,26],[80,34],[86,40],[84,48],[76,52],[70,56],[66,62],[70,68],[78,70],[84,72],[88,77],[84,84],[77,86]],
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
