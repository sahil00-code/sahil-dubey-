# PITWALL: Race Strategy Simulator

**You are the race strategist.** The driver drives. You win or lose the race from the pit wall.

PITWALL is a live formula-racing strategy game that runs in the browser. Twenty cars race on a physics-based circuit
while you manage tyres, fuel, rain and safety cars in real time. Its main feature is the **Strategy Oracle**: a Monte
Carlo engine that plays out about 1,000 possible futures of the race from the current moment. It tells you which call
gives you the best expected finish, along with the full spread of finishing positions.

![Main menu](docs/menu.png)
![Track select](docs/track-select.png)
![Options](docs/options.png)
![Race HUD](docs/hud.png)
![Race on a phone](docs/race-phone.png)
![2026 cars](docs/car-2026.png)
![Car setup](docs/setup-car.png)
![Qualifying](docs/qualifying.png)
![Career](docs/career.png)
![Online room](docs/online.png)
![Livery editor](docs/livery.png)
![Mirror](docs/mirror.png)
![Back to 2024](docs/back-to-2024.png)
![2024 circuits](docs/circuits-2024.png)
![Cars](docs/cars.png)
![Driver mode](docs/driver.png)
![TV camera](docs/race.png)
![Onboard](docs/onboard.png)
![Helicopter](docs/heli.png)
![Night race](docs/night.png)
![Rain](docs/rain.png)
![Replay](docs/replay.png)
![Pit stop](docs/pitstop.png)
![Pit stop replay](docs/pit-replay.png)
![Results with highlights](docs/results-highlights.png)
![Championship](docs/championship.png)
![Photo mode](docs/photo-mode.png)
![Driver ratings](docs/ratings.png)
![Twilight](docs/twilight.png)
![Time trial](docs/time-trial.png)
![Circuits](docs/circuits.png)

## Two ways to race

- **Driver mode:** drive the car yourself with the keyboard (arrows or WASD), a gamepad, or on-screen touch pedals. The car uses a track-relative vehicle model with grip limits, understeer, grass, barriers, car-to-car contact, slipstream and automatic DRS. Grip and power come from the same lap-time model the AI uses, so worn tyres, fuel load, rain and the wrong compound all change how the car handles. Assists: **Full** (auto-steer and brakes), **Medium** (brake assist) or **Off**. Assists are safer but slightly slower, so a clean lap with assists off is the fastest. A racing line on the track (green, yellow, red) and 150/100/50 m boards help you find braking points. `R` recovers the car after a spin.
- **Strategist mode:** the original pit-wall game, where you call stops, tyres and pace while the AI drives.

## Graphics

Everything is generated in code (no image assets), on Three.js:

- **Lighting:** an HDR sky shader with sun and stars drives image-based lighting, so clear-coat paint, wet tarmac and glass reflect the sky. Shadows follow the camera.
- **Post-processing (own pipeline):** HDR render target with MSAA, two-level bloom (floodlights, brake discs, rain lights, start lights), ACES tone mapping, colour grading per time of day, vignette, film grain and speed blur.
- **Cars:** modern ground-effect single-seaters with a lofted fuselage (needle nose, roll-hoop airbox, tapering engine cover) and sculpted undercut sidepods, painted liveries with numbers and sponsors, four-element front wings, a spoon rear wing with beam wing and swan-neck pylons, wheel-wake deflectors, floor edges and diffuser strakes, a tube-built halo, lathe-turned tyres with printed compound-coloured sidewalls, spoked rims with brake discs that glow under heavy braking, liveries with numbers and sponsors, mirrors and T-cams. Static parts are merged per material, and far cars drop fine detail, so the whole grid costs about 350 draw calls.
- **Circuit:** procedural asphalt (albedo, normal and roughness maps), a rubbered-in racing line, skid marks, raised kerbs, gravel traps, painted run-off, catch fences, tyre walls, a start gantry whose lights really come on, a pit building, grandstands, a bridge, floodlight towers and marshal posts.
- **Scenery per circuit:** sea and a city skyline at Porto Azul, snow-capped peaks and pines at Kaltberg, cherry blossom and a torii gate at Sakura Hills, plus clouds. Around every circuit: dense mixed woods, rows of poplars, undergrowth beyond the fences, a patchwork of crop fields with tramlines (kept clear of the circuit grounds), a treeline on the horizon in front of hills that fade into the haze, palms at desert and tropical venues, a turning wind farm in open countryside, and TV camera towers at the corners.
- **Particles and weather:** rooster-tail spray, lock-up smoke, gravel dust, skid-block sparks, rain streaks and raindrops on the lens.
- **Quality levels:** Low, High or Ultra (`Q`).

## Pit crews

Every team has its own box in front of its garage. Boxes are spread along the pit lane, and because the lane speed is constant, where you stop doesn't change the time lost. A 17-person crew waits at each garage: 4 wheel guns, 4 off, 4 on, front and rear jacks, 2 side stabilisers and the lollipop. When their car comes down the lane they sprint to their stations. The stop then follows a timeline: jacks lift the car, old wheels come off and are carried away, new wheels in the new compound colour go on, jacks drop, and the lollipop turns green for the release. On a slow stop one corner visibly takes longer. Crews, tyres, guns and jacks are drawn with instanced meshes, so all 170 people cost about 10 draw calls. In Director mode your own stop gets a pit-lane camera and a broadcast stop timer, and team radio reports the stop time.

## Slow-motion replays

Every car's position, line, heading, speed, steering, tyres and DRS are recorded each simulation step into a 60-second buffer. Overtakes are detected from changes in on-track order (your own passes in Driver mode count too; pit-stop shuffles don't, and a pass must stick for a second). A replay opens with a logo wipe and plays with a speed ramp that slows to about 0.3× at the moment of the pass. It cuts from a low tracking shot alongside, to a low chase camera, to a trackside zoom at the pass point, and the engine note drops in pitch. The race waits while it plays.

- **Strategist mode:** big moments (you, or the podium places) replay automatically, at most every 35 seconds of racing.
- **Driver mode:** never interrupts you; open **⟲ Replays** or press `P`.
- The **⟲ Replays** menu lists recent overtakes and pit stops. `Esc` skips.

**Pit stop replays:** each car's pit state (stage, stop timer, tyre change, slow corner) is recorded too, so playback rebuilds the stop exactly: the crew sprints out, the car is jacked up, wheels are swapped, and the lollipop releases it. The script cuts from a camera up the lane as the car arrives, to an overhead shot of the crew, to a low shot from the fast lane, and back out as the car leaves. It runs at about 0.45× while the car is stationary (0.75× for very long stops), with a live stop timer in the banner. Slow stops and stops by front-runners can auto-replay.

## Game front end

- **Title screen and garage showroom:** the main menu is a 3D neon showroom: your team's car turns on a turntable between two rivals, with light tubes, an LED wall and a mirror-polished floor. ◀ ▶ (or ↑ ↓) switches team. Mode buttons run along the bottom (Quick Race, Championship, Time Trial). A profile badge shows your level, XP bar, races, wins and podiums; each race earns XP. **Continue season** appears when a championship is in progress.
- **Options** (⚙ or `O`, also in the pause menu): tabs for Gameplay (assists, auto replays, Oracle), Controls (control mode: automatic, keyboard, touch buttons or gamepad; steer sensitivity, accelerator and brake pressure; controller mapping), Video (quality, chase-camera FOV, speed blur, lens rain, racing line), Audio (master, engine and effects volume, mute) and Display (km/h or mph, dashboard size, mini map, timing tower, radio pop-ups). Everything is saved in your browser and applies straight away.
- **Step-by-step setup:** race type → **track select** (circuit list beside a large map with sectors, DRS zones, corner numbers and a dot lapping at reference pace, plus length, corners, pit loss, tyre wear and your best time-trial lap) → team → race settings. `Enter` goes forward, `Esc` goes back.
- **Loading screen** with the circuit outline and a racing tip.
- **2026-spec cars:**
  - **Model:** follows the current rules: a shorter 3.4 m wheelbase, 1.9 m width, narrower tyres, simpler wings with no beam wing, no front wheel covers, and boards ahead of the sidepods. The teams and liveries are original.
  - **Active aero:** in the straight-mode zones, every car's front and rear wing flaps open flat for less drag. They close again for the corners.
  - **Battery:** throttle drains it and braking or lifting off recharges it. Run it flat and the car "clips" and loses power. Hold **BOOST** (Shift / E / X, gamepad X or RB, or the touch button) for extra power. Being within a second of the car ahead at a zone unlocks **Overtake mode**, a stronger boost that uses less battery.
  - **Setup:** F1-style setup with five tabs:
    - Aerodynamics: front and rear wing angle, 0–50
    - Transmission: differential on and off throttle
    - Suspension: springs, anti-roll bars, front and rear ride height
    - Brakes: pressure and front bias
    - Tyres: front and rear pressures in psi

    It shows the engineer's pick for each circuit and a live car-balance readout covering top speed, grip, traction, turn-in, stability, braking and tyre wear.
- **Game-style screens:** the main menu has a chrome logo, three cars on a blue neon garage floor and silver slanted mode buttons. In Driver mode the race fills the whole screen with only the race tag, mini map, dashboard and three buttons (strategy, camera, pause). The pause menu has camera, photo mode and strategy.
- **Car damage (Driver mode):**
  - **Parts:** wall hits and contact with other cars damage the left and right front wing, the rear wing, the floor and the suspension, scaled by impact speed and angle.
  - **Handling:** front wing damage costs grip and turn-in, floor damage costs downforce, rear wing damage makes the rear loose, and suspension damage makes the car pull to one side so you have to counter-steer.
  - **On the car:** the front wing droops or breaks off and drags sparks, the rear wing bends, a wheel tilts, and a battered car smokes.
  - **Display:** a small diagram on the dashboard shows each part's condition, and the engineer calls out each kind of damage.
  - **Pit stops:** a stop replaces damaged wings, which adds about 6 s for the nose and 8 s for the rear wing. Floor and suspension damage can't be fixed until the end of the race.
  - **AI cars:** they get damaged too, from failed overtakes, scraps on the first lap, kerb strikes, and you running into them. Damage costs them lap time (up to about 3 s a lap for a wrecked nose), and a car with a broken wing pits for a new one. The engineer reports damage on cars near you and at the front. Typically a few cars a race pick up damage.
  - **Options:** set damage to Full, Visual only or Off. Online, other players see your damage.
- **The full 2024 calendar:** 10 more real circuits: Jeddah (night), Shanghai, Miami, Imola, Hungaroring, Zandvoort, Baku, Mexico City, Las Vegas (night) and Lusail (night). That makes 24 real and 27 in total. Each is a hand-drawn approximation of the layout, with its length and pace tuned to the 2024 pole lap, plus scenery for the venue. The World tour and 2024 season calendars now run all 24 rounds in 2024 order, and the Full season has 27.
- **Driving feel:**
  - **Chase camera:** it hangs on a spring. It trails the car's heading, so it swings wide through corners, drops back under acceleration and closes in under braking, sinks lower and widens with speed (with an FOV kick on BOOST), leans into turns, and buzzes with road vibration and kerb thumps.
  - **Cockpit:** your head is pushed around by g-forces.
  - **Engine sound:** a V6 note at the real firing frequency with saturation, turbo and electric-motor whine, a duller note off throttle, exhaust crackles on lift-off and an ignition cut on every gearshift.
  - **Other sounds:** tyre squeal at the grip limit and kerb rumble.
  - **TV commentator:** a second voice with 31 calls: the start, formation lap, overtakes and a new leader, contact and crashes, safety car, VSC, red flag and restart, rain and drying, pit stops and slow stops, penalties, punctures, fastest lap, the last lap and the win, plus remarks in quiet spells. It names the drivers: every one of the 20 has a recorded name call plus full sentences for winning and taking the lead ("Mika Sato wins the Grand Prix!"), and names join recorded endings for overtakes, crashes, retirements, pit stops, fastest laps, punctures and penalties. Loudest on the TV and helicopter cameras; the engineer always speaks first. Has its own volume slider and on/off switch.
  - **Recorded engine:** two steady recorded engine loops are pitch-shifted with the revs (in unison with the synth, or an octave below) and blended across the rev range, with the synth underneath; plus downshift pops under heavy braking, a recorded tyre screech, and the pit-lane limiter buzz.
  - **Racing sounds:** fly-bys when cars sweep past the TV and pit-lane cameras, an overtake whoosh when you pass or get passed (and for passes near the car on screen), and the whole field roaring away at lights out.
  - **Recorded audio (made with ElevenLabs):** a two-minute menu playlist (four clips that crossfade into each other) and podium music, crowd and rain ambience, crashes, gravel spray, pit-stop wheel guns, and a race engineer who speaks over team radio: 40 calls covering pit stops, safety car and VSC, flags, rain, overtakes, tyres, fuel, track limits, damage, punctures, qualifying, last lap, fastest lap and your result, with alternate takes so it doesn't repeat itself. Your driver answers back in a voice of their own, with 34 replies ("Copy, boxing this lap.", "These tyres are dead!", "Yes! Got him!", "We did it! We won it!"). Big moments always get an answer; routine calls get one about 60% of the time. Replies have their own on/off switch. Every seat on the grid has its own driver voice, and you inherit it when you take a seat in career mode. For now each one is the same recorded voice with its own pitch and radio sound. Separate recorded voices for 12 more seats are set up (`tools/driver_voices.py`) but not recorded yet, because the ElevenLabs credits ran out. Music, voice and effects each have a volume slider, and the voice can be switched off. Files are in `sounds/`, with `sounds/pack.js` as a fallback for hosts that don't serve .mp3.
- **Tracks:**
  - **Tarmac:** finer and darker, with stone chips and patches of wear instead of bright speckle.
  - **Horizon:** one continuous rolling ridgeline (with snowcaps in mountain venues) in place of cone "pyramids".
  - **Trees:** lumpy, irregular, smoothly shaded canopies.
- **Menus:** screens slide in, the loading screen wipes in, the selected mode plate catches the light, buttons press down, a glint runs across the logo, and the timing tower is slimmer in Driver mode.
- **Real 3D car model:**
  - **The car:** the 2026-era cars use a real model, ["2027 Formula 1 Car"](https://sketchfab.com/3d-models/2027-formula-1-car-900b2d93db1b4fd7bfce436067e25287) by [Abu Saif](https://sketchfab.com/abuhossain844), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  - **Conversion:** `models/convert.mjs` rescales it to F1 size and turns it to the game's axes, splits out the four wheels (spin and steer) and the front and rear wings (damage), and generates livery coordinates so team colours, numbers, sponsors and custom liveries paint onto the body.
  - **Size:** it cuts the model from 2.17 M triangles (63 MB) to two levels of detail, about 79k near and 36k far, in a 3.3 MB file.
  - **Far model:** `models/add_lod2.mjs` adds a third level of detail (under 5k triangles) simplified from the far one, for cars well away from the camera.
  - **Fallback:** Options → Video → *Car model* → Simple switches back to the lighter built-in cars, which are also used in Back to 2024 and if the model can't load.
- **Wet roads:** the tarmac turns dark and glassy as it gets wet, mirroring the sky. Every car's rear rain light (brighter when braking) and, at night, every floodlight casts a long reflection streak on the road towards the camera.
- **Cinematic colour grade:** teal shadows, warm highlights, crushed blacks and a gentle S-curve, with extra warmth at golden hour and dusk. Applied to races, replays and the garage, and can be switched off in Options → Video.
- **Smoky garage:** a darker hall with drifting haze, aluminium truss towers with neon tubes and stronger bloom, to match the key art.
- **Car materials:** glossier clearcoated paint, lacquered 2×2 twill carbon weave and a faint sheen on the slicks. The paint reflects a treeline and the ground as well as the sky, so a sharp horizon line runs along the bodywork, and livery whites sit at a believable brightness instead of blowing out in the sun. Above about 50 km/h the wheels switch to a motion-blurred rim and sidewall, as on TV, instead of strobing spokes and lettering.
- **Performance:**
  - **Lighter rendering:** distant trees and forests skip the shadow pass and use lighter crowns. The pit building's sections are instanced, each grandstand's columns and side walls are merged, and the car decals share one atlas. Together that cut triangles per frame by about 40% and draw calls by about 30%.
  - **Dynamic resolution:** when frames run slow for about a second, the game renders fewer pixels (down to 50%) to keep the motion smooth, and steps back up once there's headroom. If it still can't hold 40 fps at half resolution for six seconds, it drops one graphics level for good and says so on screen.
  - **Medium graphics:** a level between Low and High for laptops with built-in graphics. It keeps the colour grade and bloom but skips MSAA, sun shafts and the rear-view mirror (a second render of the scene), uses smaller hard-edged shadows and plants fewer trees. On a first visit the game picks Medium for Intel UHD/Iris and AMD Radeon Graphics chips, Low for phones and software renderers, and High otherwise.
  - **No first-lap stutter:** every texture and shader is sent to the graphics chip while the race loads, instead of the first time each part of the track comes into view.
  - **Lighter HUD:** the on-screen gauges and maps no longer force the browser to re-measure the page every frame.
  - **No wasted screen antialiasing:** with post-processing on, the scene is already antialiased off-screen, so the screen buffer no longer carries its own 4× MSAA.
- **Foliage and turf:**
  - **Leafy canopies:** trees, poplars and trackside bushes are shaded as clumps of leaves, with darker gaps between clumps, shaded undersides and clumps that each catch the sun, instead of smooth green blobs. Low and Medium use a lighter version of the effect.
  - **Lawns:** the grass has clumps at two scales, a deeper, cooler green, and broad mowing stripes on the lawns round the circuit, which show from the helicopter and TV cameras.
- **Sky and hills:**
  - **Clouds:** the sky draws its own fair-weather cumulus on a high layer, lit on the side towards the sun with darker bellies, silver edges near the sun, a slow drift and a fade into the haze at the horizon. Desert venues get fewer clouds, rain brings more and greys them. The old flat cloud cut-outs are gone. Clouds are off on Low.
  - **Horizon:** a pale haze band sits low on the horizon.
  - **Hills in two ranges:** a near range with a more varied ridgeline, gullies, darker forest on the lower slopes and rock higher up, and behind it a taller, paler range fading into the haze. Mountain venues get snow on both.
- **Clearer TV shots:** trackside TV cameras now sit midway between the floodlight towers, so a tower no longer fills the frame right in front of the lens.
- **Grandstands and buildings:**
  - **Grandstands:** a raked bowl of seats with aisles. Fans of the same team sit together, the rest wear everyday colours, and the back rows sit in the roof's shade. Concrete side walls step up with the rake, and the front has an advertising wall with a glass balustrade. The cantilevered roof hangs from tall back columns on tie rods, with a sponsor fascia along its front edge.
  - **Pit building:** a canopy over the garages, a glass balustrade on the terrace, fins on the glazed hospitality floor and plant on the roof.
  - **City skylines:** glass curtain-wall towers, concrete offices and blocks of flats with balconies, all with real-sized floors and windows. Some towers have setback crowns and roof plant, and at night a share of the windows is lit.
- **Realistic track surface:** the tarmac has broad lighter and darker stretches, strips of fresh black repair, tar-sealed cracks and dusty edges off the racing line, without the old blue cast. Braking skid marks are feathered streaks of rubber. Kerbs are scuffed and rubber-smeared with moulded ribs, painted run-off is weathered and marked, and the grass verges are mottled with dry patches. The garages show lit interiors in team colours under team-name signs, and the paddock motorhomes have glazing, doors and trim.
- **Car detail:** a driver in the cockpit (race suit in team colours, HANS collar, gloves) holding a steering wheel with a lit display that turns with the steering. Also centre-lock wheel nuts ringed in the team colour and grained rubber on the tyre tread. Decals are projected onto the model's own wing surfaces: the team name across the rear wing, the sponsor and car number on the endplates, and the sponsor on the front wing. The driver and nuts hide at a distance like the other fine detail.
- **Spark showers:** titanium skid-block sparks are drawn as streaks along their motion, fading from white-hot through orange to red. They skip off the tarmac and glow through the bloom, with a flickering orange light on the car and track. They come from the floor flat out on the straights, over kerbs, under heavy braking and from a broken front wing, and are much rarer in the wet. They can be switched off in Options → Video.
- **Key art:** cinematic pictures (made with Google Flow) behind the title screen, on every loading screen and behind the career, online and options screens, all with a slow camera drift. Options → Video → *Main menu background* swaps the live 3D garage for the art, which is lighter on phones.
- **Banked corners:** Zandvoort's Hugenholtz (19°) and final Arie Luyendyk corner (18°), and the Madring's La Monumental (13.5°), are banked. The road rises to the outside, with kerbs, barriers and fences following it and an embankment back down behind. Cars lean with the camber, and the banking adds cornering grip for you and the AI (about 10% more speed through those corners). Lap pace is re-tuned so the reference laps still match the pole times.
- **The 2026 calendar:** the new Madring (Madrid's semi-street circuit around IFEMA, with the long La Monumental corner) brings the game to 25 real and 28 circuits in total. In the 2026 era, championships offer a **2026 season** of 24 rounds in 2026 order, from Melbourne to Abu Dhabi with Madrid in September and no Imola. In Back to 2024, the 2024 season is offered instead.
- **Back to 2024:**
  - **Switching:** the ⏪ button on the main menu (or Options → Gameplay → Era) switches the whole game to the 2022–2025 era.
  - **Cars:** longer (3.6 m wheelbase) and wider (2 m), on fatter tyres, with front-wheel covers, curved endplates, a spoon rear wing with a DRS flap and a beam wing.
  - **DRS rules:** usable in the DRS zones only within a second of the car ahead at the detection point, from lap 3. It's free in practice, qualifying and time trial, and the AI follows the same rule.
  - **Other rules:** no manual Overtake boost and no battery clipping, and the cars carry a little more downforce and a little more drag.
  - **Calendar and online:** championships offer a 2024 season calendar in 2024 race order. Online races use the host's era.
- **Full race weekend extras** (Options → Gameplay):
  - **Free practice:** an untimed session before qualifying. You can change the car setup mid-session from 🔧 Setup, and the change applies as soon as you're back on track.
  - **Formation lap:** a slow lap with the field in grid order (no overtaking, no lap counted), then back to the grid for the lights.
- **Flags:**
  - **Blue flag:** shown when a car a lap ahead is right behind you.
  - **Red flag:** comes out after a multi-car crash, or sometimes after a big crash or in heavy rain. The race is suspended, everyone fits fresh tyres and repairs wings, then it restarts behind the safety car.
- **Tilt steering:** steer by tilting the phone (Options → Controls → Tilt). It has adjustable sensitivity and a ⟲ centre button, and works whichever way the phone is held.
- **Rear-view mirror:** a mirror strip on the chase and onboard cameras (High and Ultra quality, can be switched off).
- **Crashes and safety cars:**
  - **The crash:** a crashing AI car slides on, spins off its line into the barrier and stops there with its wings ripped off, in tyre smoke and sparks. Debris is left on the track.
  - **Multi-car crashes:** the car right behind may be caught up, either crashing too or damaging its nose. A failed overtake can occasionally become a collision.
  - **Flags:** yellow flags come out at once. A few seconds later race control calls a Safety Car, a Virtual Safety Car or yellows only. The TV director cuts to the crash, and marshals clear the debris once the track is green again.
- **Custom liveries:**
  - **Opening it:** 🎨 *Customize livery* on the main menu opens a paint shop beside your car on the garage turntable, which repaints as you change things.
  - **What you can change:** main, accent and pattern colours (16 swatches or any colour), seven patterns (classic, racing stripes, two-tone, fade, chevrons, halftone, waves), gloss, matte or metallic paint, the name on the bodywork, your race number and helmet colour.
  - **Shortcuts:** eight presets and a random button.
  - **Where it shows:** on your car in every mode, and the other players see it in online races. Switch it off to go back to your team's colours.
- **Online races:**
  - **Where it works:** in the claude.ai-hosted version only (the page's `room` capability), with people you've shared the game with who are signed in to Claude.
  - **Lobby and rooms:** the lobby lists open rooms. A host creates a room with a 4-character code, players join from the list or by code and pick a team (two per team), and the host picks the circuit, laps and day or night.
  - **Racing:** everyone gets the same grid and the start lights go out together on a shared clock. Each player drives their own car locally and shares its position about 30 times a second, so you see the others' cars live. Cars are equal, with no AI cars and no random incidents. Pausing doesn't stop an online race.
  - **Elsewhere:** the GitHub Pages copy shows the Online screen but explains it isn't available there.
- **Career mode:**
  - **Start:** create your driver (name, 3-letter code, race number) and sign for one of the three slowest teams. Pick a season length (6, 24 or 27 races) and a race distance.
  - **Each race:** your team sets a target finishing position based on how fast its car is. Beat it to raise your **driver rating**, which makes you faster, and your **reputation**.
  - **Between races:** after each round you pick a factory upgrade, and the rival teams develop their cars too.
  - **End of season:** teams make contract offers based on your reputation, so you can move up to a faster team. Your career is saved in the browser.
- **Mandatory pit stop:** in a dry race every car must use two different dry tyre compounds, like in real F1. The engineer reminds you, the **BOX** button pits you, and finishing without a second compound adds a 30 s penalty.
- **Race weekend (Driver mode):**
  - **Car setup:** set wings, gearing and suspension per circuit. You can see the effect on top speed, grip, acceleration, turn-in and tyre wear, or use the engineer's pick for that track.
  - **Qualifying:** two flying laps set your grid slot against the rest of the field. Skip it in Options if you prefer a simulated grid.
  - **Start and penalties:** jump starts get a 5 s penalty, and your reaction time is shown at lights out. Three track-limits warnings, then a 5 s time penalty, which is added at the chequered flag.
- **Graphics:** sun rays through the scenery, sharpening, and lens colour fringing at high speed. Turn them off under Options → Video.
- **Race HUD:** a race tag top-left (big position, field size, lap, gaps to the cars ahead and behind, current camera) and a round dashboard bottom-centre: shift lights above a red rev ring with gear and speed inside, a tyre-wear and lap-time wing on the left, and a DRS light with throttle and brake bars on the right. Timing tower, mini map, camera bar and drawer share the same charcoal-and-red style.
- **In-race layout:** full-screen 3D under a slim broadcast top bar, a timing tower on the left, the strategy panels in a slide-out **drawer** (`Tab`), and race charts with team radio as an overlay (`G`).
- **Pause menu** (`Esc`): Resume, Restart, graphics and sound, and Quit to main menu. Results screens add **Main menu**.

## Circuits

Seventeen circuits: three originals (Porto Azul, Kaltberg Ring, Sakura Hills) and fourteen real ones.

| Circuit | Length | Character |
| --- | --- | --- |
| 🇮🇹 Monza | 5.793 km | Flat-out straights, first-gear chicanes, Lesmos, Ascari, Parabolica |
| 🇧🇪 Spa-Francorchamps | 7.004 km | La Source, Eau Rouge/Raidillon, Kemmel, Pouhon, Blanchimont, Bus Stop |
| 🇬🇧 Silverstone | 5.891 km | The Loop, Copse, Maggotts-Becketts-Chapel, Hangar straight, Stowe; hard on tyres |
| 🇲🇨 Monaco | 3.337 km | Sainte Dévote, Casino, the hairpin, the tunnel, swimming pool, Rascasse |
| 🇧🇷 Interlagos | 4.309 km | Anticlockwise: Senna S, back straight, twisty infield, climb to the line |
| 🇯🇵 Suzuka | 5.807 km | Figure-of-eight with a real bridge: Esses, Degner, hairpin, Spoon, 130R, Casio chicane |
| 🇸🇬 Singapore | 4.940 km | Marina Bay night street race, 19 corners, long pit lane |
| 🇦🇪 Abu Dhabi | 5.281 km | Yas Marina twilight finale, two long DRS straights |
| 🇧🇭 Bahrain | 5.412 km | Desert night race: turn 1 braking, twisty infield, abrasive surface |
| 🇦🇺 Albert Park | 5.278 km | Fast lakeside park circuit, turn 1-2 chicane, quick 9-10 esses |
| 🇪🇸 Barcelona | 4.657 km | Long turn 3, Campsa, La Caixa hairpin, long final sweep |
| 🇨🇦 Montreal | 4.361 km | Island stop-go: hairpins, chicanes, Wall of Champions |
| 🇦🇹 Red Bull Ring | 4.318 km | Ten corners in the hills, the shortest lap of the year |
| 🇺🇸 COTA | 5.513 km | Turn 1 hairpin, esses, 1 km back straight, triple-apex stadium |

The real layouts are hand-drawn approximations of the shape, corner sequence and length (flat apart from Suzuka, where the track rises 7.5 m over a bridge with pillars and the cars, cameras and ghost follow the height). Each one is checked so no part of the track runs within 90 m of another, and its grip is calibrated so lap times land near real F1 pace (about 1:20 at Monza, 1:44 at Spa, 1:27 at Silverstone, 1:11 at Monaco and 1:10 at Interlagos). Pit loss and tyre wear follow each circuit, and the scenery matches: harbour, sea and city at Monaco; Ardennes pine forest at Spa; parkland at Monza; a city around Interlagos. Championships offer three calendars: **Classic** (3 originals), **European swing** (6 rounds), **World tour** (all 14 real circuits in calendar order) or a **Full season** (all 17). Singapore always runs at night and Abu Dhabi at twilight in a championship.

## Challenges

🎯 **Challenges** on the main menu: eighteen short, hand-made race scenarios, each with bronze, silver and gold finishing targets. Your best medal for each is saved in the browser.

**Daily challenge:** the first card is a new scenario every day: a random circuit, team, grid slot, time of day and a twist (rain, worn tyres, an early safety car or hard tyres against a field on softs). Everyone gets the same one on the same date. Targets sit between your grid slot and where that car would normally finish. Win a medal on consecutive days to build a 🔥 streak. Daily medals don't count towards the 54 points.

| Challenge | Set-up | 🥉 / 🥈 / 🥇 |
|---|---|---|
| From the back | Porto Azul, fastest car, starts P20, 5 laps | P8 / P5 / P3 |
| Hold the lead | Monaco, leading on 62%-worn mediums, everyone behind on fresh softs, 4 laps | P3 / P2 / win |
| Rain is coming | Spa, P7 on slicks, heavy rain from lap 2, 6 laps | P8 / P5 / P2 |
| Points for the minnows | Silverstone, slowest car, P14, 6 laps | P12 / P10 / P8 |
| Under the lights | Singapore at night, P10, 5 laps | P8 / P6 / P4 |
| Slipstream battle | Monza, P5, 4 laps | P4 / P2 / win |
| Drying line | Interlagos, soaked start on full wets, rain stops early, P12, 7 laps | P10 / P7 / P4 |
| Call the race | Bahrain in Strategist mode, P9, 14 laps, two-compound rule on | P8 / P6 / P4 |
| Broken wing | Barcelona, P4 with a damaged front wing, 6 laps | P12 / P8 / P5 |
| Safety car restart | Jeddah at night, P6, safety car on lap 2, 6 laps | P5 / P3 / win |
| Fuel saver | Baku in Strategist mode, P7, 5% short of fuel (run dry and you're out), 12 laps | P8 / P5 / P3 |
| Back to 2024 | Suzuka in the 2024 cars with DRS, P8, 5 laps | P5 / P3 / win |
| No assists | Red Bull Ring with assists forced off, P3, 5 laps | P3 / P2 / win |
| Tyre whisperer | Hungaroring in Strategist mode, P8 on hards against a field on softs, 18 laps | P7 / P5 / P3 |
| Golden hour banking | Zandvoort at golden hour, P12, 5 laps | P10 / P8 / P6 |
| Strip sprint | Las Vegas at night, P16, 4 laps | P14 / P11 / P8 |
| Storm front | Madring, P9, a short heavy storm mid-race, 7 laps | P7 / P5 / P3 |
| Two-lap shootout | Albert Park, P4, 2 laps | P3 / P2 / win |

Challenges skip practice, qualifying and the formation lap. The weather and the Safety car restart's safety car are scripted, so they always come when the briefing says. In Fuel saver the engineer tells you each lap how many laps of fuel are left and how long to run Conserve. The short races waive the two-compound rule except *Call the race*. The results screen shows the medal you earned and what the next one needs, with **Retry** and **Challenges** buttons. The pause menu's Restart keeps the same set-up.

## Trophies

🏅 **Trophies** on the main menu: 20 achievements earned by what you do in races, such as your first win, lights to flag from pole, winning from P10 or further back, gaining 10 places, the fastest lap, a rain or night win, a win with assists off or on Pro rival pace, a Strategist win, a challenge gold, a 3-day daily streak, races at 10 circuits and 10 wins. A toast pops up the moment you earn one, and the cabinet shows progress towards the counted ones. Saved in the browser.

## Race feel

- **Slipstream:** tucked in behind another car on a straight, you gain a little top speed. A SLIPSTREAM tag lights up under the gaps and wind streaks rush round the edge of the screen while you're in the tow.
- **Sector times:** in Driver mode races, each lap is split into three sectors. The board under the gaps shows your time for each one as you cross the line: purple for the fastest anyone has done in the race, green for your own best, yellow when slower. At the finish line it shows your lap time and the gap to your best lap.
- **Heat haze:** on dry, sunny days the air shimmers over the far end of the track just below the horizon, strongest at the desert venues, gentler at golden hour, and off at night, in the rain and in the mountains (Medium graphics and above).
- **Podium fireworks:** finish in the top three and fireworks go up over the start line. They're brightest at dusk and night.
- **Marbles:** as the race goes on, worn rubber builds up as dark pellets on the outside of the corners, off the racing line. It shows up after the first few laps and is fully built by about a third of the race. In Driver mode, running wide over it costs up to 14% grip, and a MARBLES tag warns you; the engineer tells you once it gets bad. Rain washes it away.
- **Pit launch:** in Driver mode you leave the pit box yourself. When the stop is done the lollipop (and a big light on screen) turns green: hit the throttle. Your reaction is added to the stop time, so a sharp launch beats the average stop and a slow one loses time. Go before the green and the crew holds you for an extra 0.6 s. If you don't go, the crew waves you out after 1.5 s.
- **Race rival:** each race picks one driver from another team with about the same pace as you and a nearby grid slot. A RIVAL tag under the gaps shows their position and the gap (green when you're ahead, red when they are), they get a ⚔ in the timing tower, and the engineer calls it when the order between you changes. The results card says who won the duel and keeps a running tally; beat your rival 5 times for the **Nemesis** trophy. Works in Driver and Strategist mode, not in time trial, practice or online races.
- **Rain splashes:** while it rains, drops land on the tarmac around the car the camera follows. Each leaves a ripple ring that spreads and fades, and many throw up a small crown of droplets. Heavier rain means more splashes; they're dimmed at dusk and night.
- **Living crowd:** fans in the grandstands wave flags in team colours, and camera flashes sparkle along the stands: a few in daylight, lots at dusk and night, and bursts whenever cars go past and after the chequered flag.
- **Stewards:** in Driver mode, running into the back of another car at more than about 32 km/h faster than them puts the incident under investigation. Four seconds later the stewards decide: a first, moderate hit gets a warning; a big hit (about 50 km/h or more) or a second offence costs 5 seconds, and putting the other car out of the race costs 10. Light touches are racing incidents. Switched off with the penalties setting.
- **Camera shake:** in Driver mode the chase, cockpit and onboard cameras judder over the kerbs, rattle on the grass, jolt on contact and buzz at top speed. Phones vibrate gently on the kerbs. Options → Video → Camera shake turns it off.
- **Circuit records:** each circuit keeps your best finish, races and wins there, and your best race lap in Driver mode. The circuit cards on the setup screen show them, beating your best race lap mid-race gets a NEW CIRCUIT RECORD call, and the results card lists what you improved. Time trial, practice, online races and challenges don't count.
- **Speed trap:** every circuit has a trap at the end of its fastest straight, just before the braking zone. Each car's speed is taken there every lap. In Driver mode you get a readout with your rank in the field as you pass, a SPEED TRAP board under the minimap lists the top three, and the results card shows your best against the fastest car. Readings under a safety car don't count.
- **Floodlight beams:** at dusk and at night every lit floodlight throws a soft cone of light onto the track. The beams show up more in rain, when the light catches the spray.
- **TV helicopter:** a broadcast helicopter follows the race leader high above the circuit, banking through the corners with a blinking beacon. It hides when you're on the helicopter camera or in a time trial.
- **Birds:** small flocks circle over the circuit on clear days. They stay away at dusk, at night and in heavy rain.
- **Car grime:** cars pick up road dirt as the race goes on. It builds on the lower bodywork and underside, dulls the clear coat and builds faster on a wet track. Every car starts each race clean.
- **Tyre temperature (Driver mode):** your tyres leave the blankets at about 75°C, and each compound only grips fully inside its working window: Soft 86–112°C, Medium 92–116°C, Hard 98–122°C, Inter 50–80°C, Wet 38–62°C. Cornering and braking heat them up. Slow running behind a safety car, and a wet track, cool them down. Cold tyres cost up to 8% grip. Overheated tyres cost up to 7% and wear faster. The HUD shows the temperature beside TYRES: blue when cold, green in the window, flashing orange when hot. Your engineer tells you when they're cold, back in the window or overheating. You can turn it off in Options → Gameplay.
- **LED flag panels:** marshal light boards stand on posts along the barrier, angled towards oncoming cars. They show:
  - yellow under a safety car;
  - flashing yellow during a VSC;
  - flashing double yellows for 380 m before a fresh crash;
  - red for a red flag;
  - green for a few seconds when racing resumes;
  - flashing blue just ahead of you when a leader is about to lap you.
- **Wingtip vortices:** in damp air (rain, a wet track, dusk or night), thin white trails stream off the rear wing tips of fast cars. They're strongest through quick corners.
- **Pit limiter (Driver mode):** when your car turns into the pit lane you have 1.8 seconds to switch the speed limiter on before the line. Press `L`, brake, or tap the flashing PIT LIMITER button. Miss it and you're caught speeding: a 5-second penalty in a race, or a warning in practice or with penalties off. Full assists switch it on for you.
- **Flag marshals:** at the orange marshal posts nearest the camera, a marshal in orange overalls stands on a step behind the barrier. They wave the same flag as the LED panels (yellow, red, green or blue) and keep it down while the track is clear.
- **Lock-ups and flat spots (Driver mode):** asking for more brake than the tyres can hold locks the front wheels. That happens when you brake while turning in, on a wet track or on cold tyres. A locked car brakes worse, barely steers and puffs tyre smoke. Locking up leaves a flat spot: the camera judders, the car grips a little less, the tyres wear faster and a FLAT SPOT tag shows until your next pit stop. The engineer warns you, and calls for a stop if it gets bad. Full assists act like ABS. With Medium assists, only your own brake pedal can lock the wheels, never the automatic braking. Rewind undoes a flat spot along with the mistake.
- **Live TV on the big screens:** the big screens round the circuit show the race live. A camera in the TV helicopter follows the leader, with a LIVE bug and a P1 / lap caption on top. High and Ultra only.
- **Blue flags with teeth (Driver mode):** a car a lap ahead can't drive through you. Stay on its racing line and it's held up behind you; move off the line and it goes by. Hold it up for 5 seconds and race control warns you; at 10 seconds it's a 5-second penalty (only a warning when penalties are off). Full assists move you over by themselves.
- **Wind in the trees:** tree canopies sway gently, each on its own rhythm and more at the top. They move harder when it rains.
- **Dirty air (Driver mode):** the slipstream helps on the straights, but the wake hurts in the corners. Within about 30 m of another car, on its line through a medium or fast corner, you lose up to 7% of your grip and the tyres run hotter. Drop back a little or move off its line to get clean air back. A DIRTY AIR tag shows by the gaps, and the engineer warns you the first time. Options → Gameplay → Dirty air turns it off.
- **Braking boards:** white 300, 200 and 100 m marker boards with striped edges stand on both sides of the approach to every big stop, counting down to the corner. They're lit at dusk and at night.
- **Helmet cam (Driver mode):** the default driving view sits just behind the driver's head: your helmet low in the frame under the black halo, with both front tyres and the road ahead. Bodywork right round the camera (the roll hoop) is cut away so it doesn't block the view. The dashboard moves to the bottom-right corner. Chase, cockpit, T-cam and TV are still on the 🎥 button and under Options → Video → Driving camera.
- **Dashed braking guide:** with assists on, the racing line is drawn as bright dashes: green where you're on the power, yellow as the braking point comes up, red while you should be braking. They read clearly at night.
- **Darker nights:** night races now have a near-black sky full of stars, so the floodlights, signs and city lights stand out. The moon's glow is smaller and the colour grade keeps blacks black instead of tinting them blue.
- **Street circuits feel like a city:** on street circuits (Singapore, Monaco, Jeddah, Baku, Las Vegas, Miami, Porto Azul, Madring) rows of glass towers stand just past the walls and grandstands, and tall street lights line both sides of the track every 36 m. At night whole office floors light up, lobbies glow and the tallest towers have a lit crown. Palms line the tropical and desert street circuits between the catch fence and the grandstands. At night every street lamp throws a pool of warm light on the road with a soft halo round the lamp, the tallest towers blink red aircraft warning lights, and distant towers keep their lit floors instead of blurring into a flat glow.
- **Track evolution:** the racing line rubbers in as the field laps. Street circuits start green and dusty (about 4% less grip), permanent circuits part rubbered (about 1.5%). The AI slows by the same amount, so the whole field's lap times drop through the race. Heavy rain washes the rubber off. The weather panel shows how rubbered-in the line is, and the engineer calls it on the radio. It's off in time trial and online, and you can switch it off on the gameplay tab. You can see it too: a dark double groove builds along the racing line, heaviest in the braking zones and through the apexes, and disappears when the track is wet.
- **Track temperature:** the asphalt is as warm as the air at night and up to about 20°C hotter in full sun. It follows the sun through the race (a twilight race cools as night falls) and drops under rain. A 50°C desert track wears everyone's tyres about 15% faster and pushes your tyre temperatures towards overheating; a cold night track (Las Vegas, about 13°C) wears them slower but makes it hard to get heat in. The heat haze shimmers harder on a hot track. The weather panel shows it, and the engineer mentions it at the start when it's unusual.
- **Live delta (Driver mode races):** under the sector times, a running gap to your best lap of the race, measured every 10 m: green and negative while you're up on it, red when you're down. It starts after your first clean lap.
- **Cloud shadows:** on day races the shadows of the clouds drift across the circuit with the wind. Stretches of track, grandstands and cars fall into soft shade and come back into the sun. Only direct sunlight is blocked, so the shade keeps the sky's light. More cloud and rain mean more shade; none at night or on Low quality.
- **Woods by the track:** clusters of round trees and pines stand 55–95 m back from the circuit, in patches with clearings between them, each with a soft shade blob beneath. They stay clear of the track, the paddock and every building, use the circuit's own foliage colours, and are left out on desert and street circuits. Low quality grows fewer trees.
- **Textured astroturf:** the turf strips on corner exits now show tufted fibre rows, sun-faded patches and dark rubber where cars run wide, instead of a flat green.
- **Wind:** every race has its own wind, from calm to about 30 km/h, stronger in rain and storms, and it gusts. In Driver mode a tailwind adds up to about 2% top speed but makes the car brake later and slide more in the corner at the end (less downforce); a headwind costs speed but helps braking and grip; a gusty crosswind nibbles at the grip in fast corners. A WIND chip on the dash shows the strength and an arrow for where it blows relative to your car, the weather panel gives the speed and direction, and the engineer calls a strong wind at the start. Over a lap it evens out, so the AI is left alone. You can switch it off on the gameplay tab. You can see it too: flags on poles along the main straight and round the outside of the corners stream downwind, ripple faster as the wind picks up and hang limp when it drops, and the trees sway harder.
- **Brighter, punchier look:** livery colours are richer and the paint is brighter under its clear coat; tyres are a deep black rubber with a soft sheen instead of grey; the wheel covers are gloss black; and the whole picture has a little more colour and contrast. On day races the sky is a deeper blue with less white haze, the tarmac is a cleaner, darker charcoal, and the grass is a richer green with bolder mowing stripes (desert sand keeps its own colour).
- **Team orders (Driver mode races):** when you and your teammate run nose to tail for two laps and one of you is clearly quicker (fresher tyres or faster laps), the pit wall steps in. If your teammate is faster, the engineer asks you to let them through: do it within a minute and the team thanks you; ignore it and it's noted, which in career mode costs reputation (obeying earns a little). If you're the faster one, your teammate is told to back off for up to 30 seconds so you can pass. At most two orders a race, never on the first two laps or the last one, and not in practice, time trial or online. You can switch it off on the gameplay tab.
- **A real-looking crowd:** fans in the grandstands now sit in blocks in their team's colours and mostly wear dark, muted clothes, instead of looking like coloured static, and the seats are one colour per stand.
- **Golden hour you can see:** with the sun low, shaded tarmac used to turn almost black. The sky fill is stronger and the tarmac is lifted at golden hour and dusk, so the road reads as warm sunlit stretches crossed by long tree shadows. TV cameras also no longer sit right behind an orange marshal post that filled half the shot.
- **Rivals defend (Driver mode races):** close up behind a car on the run to a corner and it may make one move to cover the inside, holding it through the apex. Dive down the inside and you'll bump it; go round the outside instead, or use the better exit, because the tighter defensive line costs it speed out of the corner. Some drivers defend more often than others. Not in time trial, practice or online; you can switch it off on the gameplay tab.
- **Painted logos on the grass:** big sponsor names (all invented) are painted on the grass verges along the straights, alternating sides, slightly faded and scuffed, and they take shadows like the grass.
- **Fuel follows your right foot (Driver mode races):** the share of each lap you spend on the throttle sets how much fuel you burn, so flat-out laps use a little more and lifting early into the big braking zones saves some. A FUEL chip on the dash shows how many laps over or short you are once it gets tight, the engineer tells you when you're short, and while you're short a green LIFT cue flashes on the run to each big braking zone. Off in time trial and online; you can switch it off on the gameplay tab.
- **Cars tear up the grass:** run two wheels onto the grass (AI cars too) and the tyres throw clods of turf and soil with a puff of dust; sand on the desert circuits. Rejoin and you drag dirt onto the tarmac: brown smears that wear away over a minute or two, faster in the rain.
- **Engine temperature (Driver mode):** the radiators need clean air. In clean air the water runs at about 90–100°C (a little hotter at hot circuits, cooler in the rain). Sit within a few car lengths of the car ahead and the temperature climbs: an ENGINE chip appears on the dash and the engineer tells you to pull out of the tow. Stay glued to its gearbox for about 25 seconds and it passes 118°C. The engine then protects itself and cuts power, up to 3.5% top speed at 130°C, until you drop back or find clean air, which cools it in about 20 seconds. Following at around 15 m runs hot but never loses power. Crawling behind the safety car or in the pit lane warms it too. Options → Gameplay → Engine temperature turns it off.
- **Wet tarmac that looks wet:** in the rain the road had turned glassy and mirrored the grey sky, so a wet circuit looked like pale concrete. It now goes dark, with a soft sheen of water. The puddles and spray stay glossy, and at night the floodlights still streak across it.
- **Tyre graining (Driver mode):** slide a slick tyre while it is still below its working window (on the out-lap, after the safety car, on a cool track) and the rubber tears into little rolls instead of gripping. The car understeers and loses up to 6% grip, the dash shows a GRAIN chip and the engineer warns you. Softs grain most easily, hards least, and inters and wets not at all. It wears off once the tyre is warm and you drive cleanly, usually within a lap; sliding warm tyres doesn't make it worse. Options → Gameplay → Tyre graining turns it off.
- **Rainbows:** when the rain stops or eases to a drizzle while the track is still wet and the sun is out, a rainbow stands in the sky opposite the sun. It has the bright main bow (red on the outside), a faint second bow outside it with the colours reversed, and a slightly brighter sky inside. It is low and wide in the afternoon and tall at golden hour, and stands behind grandstands, trees and buildings. It fades in over a few seconds and fades out as the track dries or the rain returns.
- **Grey tarmac, not navy:** in daylight the track came out dark blue. The cinematic colour grade put a strong teal into the shadows and crushed the blacks, which stripped the red out of dark asphalt. On top of that, the deep-blue sky dome lit every shaded patch of road and run-off and was reflected at low angles. Now the grade keeps only a hint of cool in the shade, the road and run-off take a neutral grey from the sky's light, and daytime tarmac is a touch warmer, like real asphalt. Repair patches are a subtle darker grey instead of near-black rectangles. Golden hour, night and wet races keep their own looks.
- **TV cameras with a clear view:** the broadcast cameras were placed before the woods, flags, camera scaffolds and other roadside dressing were added, so some filmed a tree or a scaffold with the car a speck behind it (every circuit had at least one fully blocked camera, and Singapore's city blocks hid more than half of the action). Once the circuit is built, each camera now checks its view of the whole stretch it covers, from where the car comes into shot to where the shot cuts away. A camera standing just behind the catch fence, which filmed the race through giant diamonds of mesh, counts as blocked too. If the view is poor, it moves to the clearest nearby spot: a little along the track, further back, higher up on a crane, or across to the other side. On average the cameras now see 95–97% of their stretch, up from 45% at Singapore and about 88% elsewhere.
- **Auto throttle and a phone-sized menu:**
  - **Auto throttle** (Options → Controls, off by default): one press of GAS and the car drives flat out by itself, so you only steer and brake. The GAS button turns green and says AUTO. It switches off at the start lights and in a pit stop, so launches stay yours to time; press GAS again to turn it back on.
  - **Menu fits a landscape phone:** the seven menu buttons sit in two columns. Before, they ran off the bottom, and Time trial, Challenges and Trophies couldn't be tapped.
  - **Speed dial clear of GAS:** with touch buttons in the helmet camera, the gear and speed dial moves to the bottom centre instead of sitting under the GAS button.
  - **FPS chip under the mini-map,** so it no longer covers the qualifying banner. The team arrows on the title screen have bigger touch areas.
- **Phones:** a round aimed at Android phones, where the processor, not the screen, holds the game back.
  - **Fewer draw commands:** on Smooth, scenery pieces that look alike and sit in the same 250 m patch are merged into one mesh. A guard splits a patch back the moment anything in it moves, hides or changes. Far cars draw their tyres and halo as one still piece. Together these cut draw commands by about 30% with the pack in view.
  - **A steady 30 FPS on phones:** a frame limit keeps a phone cool, so it doesn't throttle itself into stutter. It's on by default on phones and off elsewhere, and switchable in the graphics picker.
  - **Lighter loading:** sounds decode one at a time instead of about 200 at once, phones skip three of the four menu music tracks, and the car model unpacks with the browser's own decoder. Memory in testing dropped from 86 MB to 57 MB.
  - **Sharper picture:** the automatic resolution adjuster stops at 75% on phones instead of 50%, which only made the picture blocky there.
  - **See your frame rate:** a small FPS chip shows at the top while driving. Tap it to open the graphics picker, which now shows where each frame's time goes on your own device: game, drawing, and the browser plus graphics chip.
- **A much lighter Smooth setting:** Smooth (Low) was still slow on laptop graphics chips, for three reasons now fixed. It used 4x edge multisampling, the costliest thing it did, which Balanced never had; it's gone on Smooth. Every surface used the full lighting model worked out for each pixel; on Smooth the scenery now uses simple lighting worked out at the corners of each triangle, while grass, track, trees and city keep their painted patterns, and cars keep their full paint. It also drew every pixel of a big screen; Smooth now draws at most about a million pixels a frame and lets the browser scale it up. In testing Smooth draws about 1.7x as many frames at 1280x720, and about 2x on bigger screens, while looking almost the same. The automatic resolution adjuster also waits longer before stepping back up, so a laptop near 50 FPS no longer hitches every few seconds. Switching to Smooth mid-race gets the full speed-up after one reload.
- **Smoother on laptops, and a graphics picker:** the game now draws about half as many triangles on Low and 40% fewer on Medium. Cars far from the camera use a new third, much lighter model (under 5,000 triangles instead of 31,000; the close-up model has 140,000), and switch to the lighter models sooner on the lower settings. A zoomed-in TV camera keeps full detail. Trees on Low and Medium use simpler crowns, and tyre walls and wheels are lighter. The graphics button now shows your frame rate and opens a picker with three plain choices: Smooth, Balanced and Sharp, plus Ultra. If a race runs under 40 FPS for 12 seconds, the picker opens once by itself and suggests Smooth. Press Q any time to open it.
- **Car markers in the wide shots:** in the TV, helicopter and grid cameras a car is only a few pixels long. A small tag in your team colour with your position now floats above your car, with a pointer down to it. When you're watching or running the strategy game, it floats above the car being followed. Your race rival gets one too, with their code and position, outlined in yellow like their row in the timing tower. The tags fade out as the camera closes in and never show in the close-up cameras. Switch them off in Options → Display → Car marker.
- **Wet starts and tyre smoke:** on a wet grid the AI drivers fight wheelspin off the line too. Every AI launch is a little slower, and a few drivers bog down badly (up to about a second lost), so a clean getaway in the rain can gain places. Your own spinning rear tyres now throw smoke (more of a spray in the wet), just as locked fronts already did. Both come with the Wheelspin setting.
- **Wheelspin:** braking always had a limit (lock-ups), and now the throttle does too. Only the rear tyres drive the car, so they can put down about two thirds of its grip, less when they're also cornering. That limit is lower on a wet track (much less so on intermediates and wets), on cold rear tyres and off the line. With assists off, flooring it spins the rears: you lose drive, the tyres squeal and heat up, a red WHEELSPIN tag flashes and your engineer tells you to feed the throttle in. On a Monza start, flooring it from lights out covered about 12 m less in the first 4 seconds. Full and Medium assists act as traction control, which steps in just past the limit and costs almost nothing. Only your car is affected. Switch it off in Options → Gameplay → Wheelspin.
- **Golden hour stays green:** with the clean look on, the shade at golden hour is now a cool blue instead of a warm cream, and the amber colour wash is halved. Sunlit surfaces stay warm, but the grass no longer turns olive-yellow, most noticeably from the helicopter at Spa.
- **Trees stand on the ground:** soft shadows under the trees beside the track had always been built, but they sat a few centimetres above the grass, and the mown verges and lawn layers drew over them. They're now lifted clear and slightly stronger, and with the clean look on, the distant forests get soft shadows too, pushed away from the sun. Trees no longer look pasted onto the grass in the TV and helicopter views.
- **Helicopter camera that sees the car:** the helicopter circles the car 85 m out. When a tower, a grandstand roof or a clump of trees gets between it and the car, it swings round to the nearest clear angle, climbing to 90 m or 125 m if it has to. When the way is clear again at its normal height, it drops back down. Tall city towers now also count as blockers when the TV cameras are placed, so at Monaco their average clear view went from about half to over 90%.
- **Clean buildings:** with the clean bright look on, the towers beside the street circuits have painted walls in ochre, coral, teal, cream, pale grey and white, with blue windows (punched windows on most, ribbon glazing on some) and pale roofs, instead of dark mirrored glass. The distant skyline is matt and paler too. At night the windows still light up as before.
- **Clean car paint:** with the clean bright look on, liveries are bolder and purer, whites stay white instead of glaring, the clear coat mirrors less sky, and the dirt that builds up over a race is only a light film. Switching the clean look off brings back the old paint.
- **Clean shapes:** trees now have crisp, faceted crowns: a few low-poly balls bunched together, or pines as three stacked cones. Each facet catches the sun as one clean tone, in place of smooth blobs covered in leafy noise, and the bushes match. Kerbs are bright red and white with only light scuffs. Catch fences are a fine mesh that fades out with distance instead of a grey wall. Grandstands have bright blue, white and red seat blocks and pale, clean concrete. All of this belongs to the clean bright look, so switching that off brings the old shapes back.
- **Clean bright look:** the whole picture has one consistent, sunny style. The sun is stronger and shade is a soft neutral grey instead of the blue the sky used to cast into every shadow. Grass, walls and stands reflect less sky and have softer bumps, so they read as clean, solid colours, and the tarmac is a little darker against the bright grass. Film grain, colour fringing and the teal film grade are gone, the vignette is lighter, colours are richer and contrast is crisper. Glare is softer when you drive into a low sun. Night races keep their mood. You can switch back to the older film look in Options → Video → Clean bright look.
- **Cockpit camera at eye level:** the cockpit camera sat low in the tub, so the white sides of the cockpit filled half the screen. It now sits at the driver's eye level, just over the rim: the road and the distance are clear, the halo's top bar sits above the horizon with its pillar in the middle, both front tyres and mirrors show, and the cockpit rim is a slim arc at the bottom of the frame.
- **Tyre wear you can see:** a fresh set has a slight sheen. As it wears, the tread goes grey and matt, grains into uneven ridges and picks up dark lumps of rubber. Each car shows its own tyres' wear, and the helmet cam looks straight at your front tyres.
- **Brake temperature:** every stop heats the discs and the straights cool them. A normal hard stop takes them to about 800–1000°C. Stop after stop, riding the brakes, or braking in another car's wake (hot air in the ducts, less cooling) pushes them past 1000°C and they fade: up to 22% less stopping power until they cool. Your discs glow with their real temperature, a BRAKES chip shows on the dash when they're hot, and the engineer warns you the first time they fade. Switch it off on the gameplay tab.
- **True carbon fibre:** the halo surround, floor, bargeboards, wing undersides and suspension arms are now glossy black carbon with a visible weave up close, instead of pale grey. The tyres are a deeper black.
- **Halo:** every car now has a proper carbon halo, a hoop over the driver's head with a centre pillar down to the nose. The 3D car model didn't have one.
- **Chequered flag:** when the leader takes the flag, a marshal on the pit wall at the line waves the chequered flag until the race is over.
- **Tyre marks:** your car leaves black streaks on the tarmac when it slides or spins and brown ruts when it runs onto the grass. They stay for the rest of the race.

## Rewind and rival pace

- **Rewind:** made a mistake in Driver mode? Press ⟲ on screen (or `Backspace` / `Z`) to wind the whole race back three seconds and try again. Press again quickly to go further, up to about twelve seconds. Pressing it during a crash replay jumps straight back into the car. The results screen shows how many rewinds you used. Rewind is off in challenges, online races and timed laps.
- **Rival pace:** Options → Gameplay sets how quick the other 19 drivers are when you drive: Rookie (about 3% a lap slower), Easy, Normal, Hard, or Pro (1.6% quicker). Challenges and online races keep their own field.

## Time trial

Pick **⏱ Time trial** on the setup screen for solo hot laps. The rest of the field stays in the garage, the track is dry, and you start on a flying out-lap; timing starts when you cross the line, with low fuel and fresh tyres every lap. A translucent **ghost car** drives your personal best lap. Its position, line, heading and speed are recorded 20 times a second and saved per circuit in your browser, so it's waiting for you next time. Before you have a lap, or if you pick **Target lap**, the ghost drives the predicted pole lap for your car. A live **delta** shows how far ahead or behind the ghost you are at the same point of the lap. **Sector times** are coloured like F1: purple for your record, green for a session best, yellow for slower. Going wide past the kerbs or pressing `R` to recover **deletes the lap**. **Medals:** 🥇 for the predicted pole time, 🥈 within 1% and 🥉 within 2.5%. Assists cost time, so gold needs a clean lap with them off.

## Lighting and weather

- **Twilight races:** pick *Twilight* on the setup screen. The race starts at golden hour and ends under the lights: sky, sun, fog, ambient light and exposure blend from sunset to night as the leader covers the distance, the reflection map is re-baked as it changes, and floodlights, garages, signage and city windows switch on as it gets dark.
- **Floodlit nights:** a dim moon, with pools of floodlight on the tarmac under each tower.
- **Sun flare:** a warm glow, streak and lens ghosts when the camera looks toward a day or golden-hour sun, fading in rain and included in photo captures.
- **Storms:** a low, dark cloud deck rolls in with heavy rain; lightning lights up the whole scene and is followed by synthesised thunder after a delay.
- **Drying track:** when the rain stops, the racing line dries first and shows as a lighter strip, while glossy puddles off the line keep reflecting the sky until the track is nearly dry.

## Driver ratings

After every race each driver gets a mark out of 10, like a broadcaster's or newspaper's ratings. It starts at 6 and adds or subtracts for: the **result against what the car deserved** (pace-ranked car and driver, plus credit for where they actually finished and for wins and podiums), **places gained** from the grid, **pace against the team-mate** in the same car (best lap), **racecraft** (overtakes made minus times passed), **consistency** (spread of clean green-flag laps compared with the rest of the field, so rain and safety cars don't punish everyone) and **tyre care** (punctures, finishing far past the cliff). Crashes cap the mark low; mechanical retirements don't blame the driver. The results screen shows your rating card with each factor, a one-line verdict and **Driver of the Day**, plus a **Driver ratings** tab ranking the whole field. In a championship the standings show each driver's average rating.

## Photo mode

Press **📷 Photo** or `F` at any time, including during a replay or the highlights reel. The race freezes and a free camera orbits the car you pick (◀ ▶ cycles through the field). Drag to orbit, scroll to zoom, and Shift+drag to pan. You can set field of view, roll and camera height. **Depth of field** is real: a packed depth pass measures every pixel's distance, so things nearer or farther than your subject blur by how far they are from it, with an adjustable falloff. Six looks (Natural, Vivid, Cinematic, Noir, Golden, Retro) plus sliders for exposure, saturation, contrast, vignette and grain. Optional cinema bars, a hide-overlays switch and a caption stamp (PITWALL logo, driver, team, circuit, lap). **Capture** (`Enter`) saves the frame at full canvas resolution into a gallery of the last 12 shots, where you can view, save as PNG or delete them. On the Low graphics setting, depth of field and tint aren't available, but exposure, saturation and contrast still apply.

## Championship season

Pick **🏆 Championship** on the setup screen to race all three circuits in order: Porto Azul, Kaltberg Ring, then Sakura Hills. The time of day rotates each round from the one you chose. Points go 25-18-15-12-10-8-6-4-2-1, plus 1 for the fastest lap if that driver finishes in the top 10. The **championship hub** between rounds shows the calendar with each winner and your result, the drivers' standings with per-round finishes and movement arrows, and the constructors' standings. Before rounds 2 and 3 your team picks an **R&D upgrade**: an aero package (about 0.12 s a lap), tyre-friendly suspension (8% less wear) or pit crew training (stops about 15% quicker). Rival teams develop too, by a small random amount. The season is saved in your browser, so **Continue season** appears on the setup screen if you close the tab. After the final round the hub crowns the drivers' and constructors' champions.

## Highlights reel

When the race ends, the results screen offers **★ Watch highlights**. As each moment's window finishes recording, its frames are kept as a clip, so moments outlive the 60-second replay buffer. Frames are never changed after recording, so clips just hold references; up to 30 clips are kept, least important dropped first. Besides overtakes and pit stops, the recorder also marks **lights out**, **crashes** (a chase shot, then a trackside camera at the scene, slowing to about 0.25×) and **the winner taking the chequered flag**. The reel plays the start, up to six of the best moments in race order (at most 3 passes, 2 pit stops and 2 crashes, so you get a mix), then the finish. Each clip has a logo wipe and a "★ HIGHLIGHTS n/8" banner. **Next ⏭** skips a clip, and **Exit** or `Esc` returns to the results. Older moments also stay available in the **⟲ Replays** menu during the race.

## Cinematic broadcast mode

- **3D circuit (Three.js):** run-off, kerbs, barriers with advertising, grandstands with crowds, pit garages, trees and hills, in day, golden hour or night lighting.
- **TV director:** cuts automatically between battles, overtakes and your car. You can also pick a trackside zoom camera, chase cam, helmet cam, cockpit view with a live steering-wheel display, onboard T-cam or helicopter (`C`), and click any driver in the timing tower to follow them.
- **Driving feel:** staggered grid, racing lines through corners, cars pulling out to overtake, DRS flaps that open, wheels that spin, tyre-colour sidewalls, body roll and pitch, and rain spray behind cars on a darkened, shiny wet track.
- **Race start:** five red lights, then "lights out and away we go".
- **HUD and TV graphics:** speed, gear, RPM LEDs, throttle/brake, DRS, lower-third banners, team radio bubbles and a minimap.
- **Synthesised sound:** RPM-driven engine with Doppler pass-bys on TV cameras, wind and crowd (`M` to mute). **Theatre mode** (`T`) gives the view more room.

The 3D view loads Three.js from a CDN. If it can't load (for example offline), the game falls back to the 2D map.

## Run it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then go to http://localhost:8000.

## What's inside

| Layer | What it does |
| --- | --- |
| **Track engine** (`js/track.js`) | Builds each circuit from control points with a centripetal Catmull-Rom spline and computes curvature. It generates a speed profile from lateral grip limits, with forward (traction) and backward (braking) passes. DRS zones, corner numbers and the pit lane are derived automatically. |
| **Performance model** (`js/model.js`) | Lap time = car + driver + compound offset + tyre degradation (with a cliff) + fuel mass + engine mode + track wetness. Slick/inter crossover sits near 15% wetness and inter/wet near 75%. Wear depends on compound, mode, track abrasion and dirty air. |
| **Race engine** (`js/sim.js`) | Continuous simulation with traffic and DRS overtakes (success depends on pace delta and aggression), a real pit lane with slow stops, safety cars and VSCs that bunch the field, crashes, punctures, mechanical failures, the two-compound rule, and timing loops for intervals and gaps. |
| **AI strategists** | Every rival plans its own stops, reacts to safety cars, reads the weather forecast with its own risk appetite, and manages fuel and engine modes. |
| **Weather** | Hidden rain events plus a *forecast* that sharpens as rain approaches. Some forecasts are false alarms that fade away. |
| **Strategy Oracle** (`js/oracle.js`) | Snapshots the live race and runs about 140 simulations for each candidate call (stay out, box now on each compound, box in 3 or 6 laps). Weather comes from the forecast, not the hidden truth, and every candidate uses the same random numbers so the comparison is fair. Results are ranked by expected points. |
| **UI** (`js/ui.js`) | Broadcast-style timing tower, animated track map with rain and safety car, weather radar, gap / position / speed-trace charts, team radio feed and a results screen with strategy bars. |

## Controls

| Key | Action |
| --- | --- |
| `↑` `↓` `←` `→` / `W` `A` `S` `D` | Drive (Driver mode) |
| `R` | Recover after a spin |
| `Backspace` / `Z` | Rewind three seconds (Driver mode) |
| `Esc` | Pause menu |
| `Tab` | Strategy drawer |
| `G` | Charts and team radio |
| `Space` | Pause / resume |
| `B` | Box this lap (or cancel) |
| `1` `2` `3` | Push / Balanced / Conserve |
| `O` | Run the Strategy Oracle |
| `C` | Cycle camera |
| `T` | Theatre mode |
| `M` | Sound on / off |
| `Q` | Graphics quality |
| `P` | Replay the last overtake |
| `F` | Photo mode (`Enter` captures) |
| `Esc` | Skip replay |

**On a phone:** the on-screen buttons follow your thumb. Slide from ◀ to ▶, or from GAS to BRAKE, without lifting. Each press gives a light buzz where the phone supports it. Tilt steering is in Options. Held upright, the speed gauge moves to the top right, so it no longer covers your car.

The **AI race engineer** toggle hands pit calls to the built-in strategist. Watch it, then try to beat it.

## Ideas to take it further

- Real data mode: feed real lap and tyre data from a public timing API to calibrate the model.
- Head-to-head: two players as rival strategists on the same race.
- Train a reinforcement-learning strategist against the simulator and compare it with the Oracle.
- Season mode with car development and a championship table.

All teams, drivers and circuits are fictional.
