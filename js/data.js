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
    // ---- more of the 2024 calendar ----
    {
      id: 'jeddah', real: true, flag: '🇸🇦', name: 'Jeddah', place: 'Saudi Arabia · Corniche night street circuit', length: 6174, pitLoss: 20.5, abrasion: 0.85, grip: 24.7, nightRace: 'night',
      blurb: "The fastest street circuit: 27 corners of flat-out sweeps between the walls along the Red Sea, under floodlights. Tiny mistakes end in the barriers.",
      points: [[60,88],[60,74],[57,68],[61,62],[57,54],[61,48],[57,40],[61,33],[58,25],[60,16],[57,9],[51,6],[46,10],[47,20],[45,30],[47,40],[45,50],[47,60],[45,72],[47,82],[51,90],[56,93]],
    },
    {
      id: 'shanghai', real: true, flag: '🇨🇳', name: 'Shanghai', place: 'China · Shanghai International Circuit', length: 5451, pitLoss: 23, abrasion: 1.1, grip: 13.4,
      blurb: "The tightening \"snail\" of turns 1 and 2, then a 1.2 km back straight into the turn 14 hairpin: one of the best overtaking spots of the year. Hard on the front-left tyre.",
      points: [[25,75],[50,75],[64,74],[74,68],[76,58],[70,52],[62,54],[58,48],[62,40],[70,36],[80,34],[86,28],[82,20],[70,20],[50,22],[30,22],[16,22],[10,28],[16,34],[24,36],[22,46],[16,56],[14,66],[18,72]],
    },
    {
      id: 'miami', real: true, flag: '🇺🇸', name: 'Miami', place: 'USA · Miami International Autodrome', length: 5412, pitLoss: 20, abrasion: 0.9, grip: 18.9,
      blurb: "Around the stadium in the Florida heat: fast esses, three long straights and the tight chicane under the overpass at turns 14 and 15.",
      points: [[22,72],[42,72],[56,72],[62,68],[60,60],[66,54],[74,56],[80,50],[80,40],[74,34],[64,32],[56,26],[60,18],[74,16],[88,18],[92,26],[88,34],[90,46],[92,62],[88,78],[78,84],[60,86],[40,86],[26,84],[16,80],[14,74]],
    },
    {
      id: 'imola', real: true, flag: '🇮🇹', name: 'Imola', place: 'Italy · Autodromo Enzo e Dino Ferrari', length: 4909, pitLoss: 28, abrasion: 1.0, grip: 33.9,
      blurb: "Old-school and narrow, run anticlockwise: Tamburello, Tosa, Piratella, the Acque Minerali dip and the double-left Rivazza. Gravel punishes mistakes; passing is hard.",
      points: [[20,75],[45,72],[60,70],[66,66],[70,68],[74,64],[80,58],[84,60],[90,52],[86,46],[74,40],[66,36],[58,30],[50,34],[46,28],[40,24],[32,26],[30,32],[24,40],[18,48],[12,56],[14,64],[10,70]],
    },
    {
      id: 'hungaroring', real: true, flag: '🇭🇺', name: 'Hungaroring', place: 'Hungary · near Budapest', length: 4381, pitLoss: 20, abrasion: 1.05, grip: 21.3,
      blurb: "\"Monaco without the walls\": twisty, dusty and hot, with one real straight into the turn 1 hairpin. Qualifying matters; the undercut is powerful.",
      points: [[30,80],[55,80],[70,80],[78,76],[76,68],[68,64],[64,58],[70,52],[76,42],[78,34],[74,26],[66,24],[62,28],[56,26],[48,22],[42,26],[38,34],[44,40],[40,48],[32,52],[24,48],[18,56],[16,66],[20,76]],
    },
    {
      id: 'zandvoort', real: true, flag: '🇳🇱', name: 'Zandvoort', place: 'Netherlands · in the dunes by the North Sea', length: 4259, pitLoss: 21, abrasion: 1.15, grip: 26.0, banks: [{ corner: 3, deg: 19 }, { corner: 17, deg: 18 }],
      blurb: "Rollercoaster through the dunes: the 19° banked Hugenholtz at turn 3 and the 18° banked final corner onto the straight. Narrow, sandy and hard to pass.",
      points: [[24,84],[44,84],[62,84],[70,80],[68,72],[58,70],[52,64],[56,56],[64,52],[70,44],[66,36],[58,34],[52,28],[56,20],[66,16],[72,8],[60,5],[44,8],[34,14],[30,24],[36,32],[38,42],[30,50],[22,56],[16,64],[14,74],[18,82]],
    },
    {
      id: 'baku', real: true, flag: '🇦🇿', name: 'Baku', place: 'Azerbaijan · Baku City Circuit', length: 6003, pitLoss: 19, abrasion: 0.8, grip: 23.9,
      blurb: "Two tracks in one: a 2.2 km flat-out run along the waterfront and the 7.6 m-wide climb past the old city walls at turn 8. Safety cars and chaos are common.",
      points: [[85,85],[60,85],[52,85],[52,76],[44,76],[40,70],[44,64],[52,60],[50,52],[44,50],[40,44],[44,38],[40,32],[36,28],[30,30],[26,24],[30,18],[38,14],[44,16],[50,12],[56,16],[60,24],[58,30],[64,36],[74,44],[86,52],[92,62],[94,74],[90,84]],
    },
    {
      id: 'mexico', real: true, flag: '🇲🇽', name: 'Mexico City', place: 'Mexico · Autódromo Hermanos Rodríguez', length: 4304, pitLoss: 22, abrasion: 0.85, grip: 24.9,
      blurb: "At 2,200 m the thin air cuts downforce and cooling. A huge run to turn 1, flowing esses, then through the stadium in front of the fans.",
      points: [[15,40],[45,40],[70,40],[78,38],[80,44],[86,46],[88,54],[82,58],[74,60],[66,58],[60,62],[54,58],[48,62],[42,58],[36,62],[30,68],[24,66],[22,60],[26,56],[20,52],[14,48],[11,44]],
    },
    {
      id: 'vegas', real: true, flag: '🇺🇸', name: 'Las Vegas', place: 'USA · Las Vegas Strip night circuit', length: 6201, pitLoss: 20, abrasion: 0.75, grip: 14.6, nightRace: 'night',
      blurb: "Saturday night on the Strip: a 1.9 km flat-out blast past the casinos, cold track, low grip and top speeds above 340 km/h.",
      points: [[30,85],[50,85],[58,84],[60,78],[66,76],[70,80],[78,78],[82,70],[80,40],[78,20],[72,12],[60,12],[56,18],[50,20],[30,20],[22,22],[18,30],[18,60],[20,76],[24,84]],
    },
    {
      id: 'lusail', real: true, flag: '🇶🇦', name: 'Lusail', place: 'Qatar · Lusail International Circuit', length: 5419, pitLoss: 26, abrasion: 1.3, grip: 24.6, nightRace: 'night',
      blurb: "Fast, flowing MotoGP track under the lights: long high-speed corners that punish the tyres. Expect a two- or three-stopper.",
      points: [[20,80],[45,80],[60,80],[72,78],[76,70],[70,62],[74,54],[80,46],[78,36],[70,32],[62,36],[56,30],[60,22],[52,16],[40,18],[30,24],[24,32],[18,42],[22,50],[16,60],[14,72],[16,78]],
    },
    // ---- new for 2026 ----
    {
      id: 'madring', real: true, flag: '🇪🇸', name: 'Madring', place: 'Spain · Madrid, around IFEMA', length: 5474, pitLoss: 22, abrasion: 1.0, grip: 17.9, banks: [{ corner: 12, deg: 13.5 }],
      blurb: "New for 2026: a semi-street circuit around Madrid's IFEMA exhibition centre. 22 corners, tight sections through the venue and La Monumental, a long banked sweeper (13.5°).",
      points: [[20,80],[44,80],[56,78],[62,71],[58,63],[50,61],[45,55],[49,47],[58,45],[66,40],[64,32],[57,28],[59,20],[70,15],[82,16],[90,24],[92,36],[89,48],[83,56],[86,64],[91,72],[88,82],[78,88],[60,90],[40,90],[26,88],[16,85]],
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
