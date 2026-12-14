# kendalhead12.github.io

## Pixel Fighter Engine

A M.U.G.E.N-inspired 2D pixel-art fighting game **with a no-code character creator**.

- Play: [`/pixel-fighter/`](./pixel-fighter/) (static build, served by GitHub Pages)
- Source: [`/pixel-fighter-src/`](./pixel-fighter-src/) (TypeScript + React + Canvas, built with Vite)

Build: `cd pixel-fighter-src && npm install && npm run build` (outputs to `../pixel-fighter`).

## Aaron the Fighter!

A complete GBA-style 2D pixel-art platformer: 8 worlds, 24 acts, 8 minibosses and a 3-phase final boss.

- Play: [`/aaron-the-fighter/`](./aaron-the-fighter/) (plain HTML5 Canvas + JavaScript, no build step; also runs straight from the file system)
- Controls: Arrows/WASD move, Space jump, J attack (hold to charge), K special, Shift dash/roll, Enter pause. On-screen touch controls on phones/tablets.
- Dev tool: `node aaron-the-fighter/tools/check_levels.js` simulates jump physics over every level and reports any unreachable goal, medallion, ability capsule or artifact.

## Chaos Sandbox

A 3D first-person physics sandbox (Three.js + Rapier, plain JavaScript modules, no build step). Spawn humans, zombies, monsters, props, vehicles and weapons, then watch what happens.

- Play: [`/physics-sandbox/`](./physics-sandbox/) (served by GitHub Pages; needs a web server because it uses ES modules, so it won't run from `file://`)
- Maps: Superflat, Abandoned City, Forest, Testing Facility, Desert
- Creatures: humans with personalities (fear, panic, hiding, warning others, anger and retaliation), four zombie types, the Maneater, a juvenile Maneater, skeletons and training dummies, all with jointed ragdolls
- Weapons: fists, bat, crowbar, hammer, sword, pistol, revolver, shotgun, SMG, assault rifle, sniper rifle, physics gun, gravity gun, freeze ray, energy blaster, shockwave cannon, tool gun
- Tools: remover, weld, freeze, health editor, NPC possession, NPC spawner, free camera, time controller, faction editor, save/load, undo
- Controls: WASD move, mouse look, LMB attack, RMB aim/secondary, Space jump, Shift sprint, E pick up, G drop, Q spawn menu, R reload, F interact, V noclip, C free camera, Z undo, T slow motion, P pause simulation, ESC pause menu
- Gore: limbs and heads can be cut, shot or blown off, explosions and crushing impacts gib bodies, wounds and stumps bleed (NPCs can bleed out), and blood pools spread under corpses. Maneaters eat their prey part by part (sometimes everything, sometimes throwing half away) and scavenge corpses. Turn off Blood Effects or Dismemberment & Gibs in Settings → Effects to disable it; the Maneater then uses a non-graphic attack.
- Code: `physics-sandbox/js/` (`main.js` loop, `player.js`, `weapons.js`, `interact.js` tools, `combat.js`, `physics.js`, `maps.js`, `spawn.js`, `ui.js`, `creatures/*` AI + rigs + ragdolls). Libraries are vendored in `physics-sandbox/lib/` (MIT / Apache-2.0 licenses included).

## Pixel World: Civilization Sandbox

A 2D pixel-art god sandbox focused on civilization, geography, languages, diplomacy and long-form history (plain HTML5 Canvas + JavaScript, no build step; also runs straight from the file system).

- Play: [`/pixel-world/`](./pixel-world/)
- Worlds: random continents (seed, size, land coverage, island frequency, rivers, lakes, mountain ranges), blank ocean, or hand-drawn continents
- Terrain editing: layered materials (soil, grass, sand, shallow/deep water, stone, mountains, snow, forest), 8 biome brushes, pencil, eraser (peels the top layer), paint-bucket flood fill, line, picker, coastline smoothing, brush size, undo/redo
- Simulation: bands of named humans explore, camp, settle, farm and migrate; settlements grow from hamlets to metropolises through six eras (Primitive → Modern) with era-specific buildings, roads, walls, ports, factories, railways and highways
- Nations: procedural names, flags, colours, governments, cultures and languages; wars with occupation, peace treaties, alliances, trade, independence, collapse and unification, with ink-bleed territory animation
- History: per-country gallery (past borders, flags, names, population graphs, events), fallen-civilizations archive, world timelapse, statistics and comparisons
- Map modes: terrain, political, administrative, language, population, diplomacy, technology, infrastructure
- Saves: multiple IndexedDB slots, autosave, rename, JSON export/import
- Controls: drag/right-drag/Space to pan, wheel or pinch to zoom, `P` pause, `1`–`8` map modes, `I B E F L K M H G` tools, `[`/`]` brush size, `Ctrl+Z`/`Ctrl+Y` undo/redo

## UNMADE

An original story-driven RPG inspired by Undertale (plain HTML5 Canvas + JavaScript, no build step, runs straight from the file system). A small round creation with stick legs and no hands falls through the Creator's unfinished machine into the sealed monster dimension.

- Play: [`/unmade/`](./unmade/)
- Chapter 1 is complete and fully playable: the Creator's workshop prologue, the Dark Hallways (Sun's "tutorial", the Ex-Queen's rescue, puzzles, her home, her test at the great door) and Frostwood (FunnyGuyDev and Superkendal, the ice puzzle, Catty, the town of Snowbell, Princess Calia's "combat training", and Superkendal's final test on the bridge).
- Battles: FIGHT (timed kick), ACT (enemy-specific actions), ITEM, MERCY (spare / flee); bullet-hell dodging with your SOUL; black-and-white battle sprites, coloured overworld.
- Routes are tracked from the first step: Pacifist, Neutral, No Mercy and Genocide (area encounter populations, the HANDS weapon, empty areas, route-specific scenes). Sun and FunnyGuyDev remember resets; a second Genocide run makes monsters afraid.
- Saves use `localStorage` (only keys starting with `unmade.`). RESET restarts the story but keeps "meta" memories; Settings → Erase All Data wipes everything after two confirmations.
- Controls: Arrows/WASD move, Z/Enter confirm, X/Shift cancel (hold to run / move the SOUL slowly), C/Ctrl menu, Esc pause. On-screen D-pad and buttons appear on touch devices (or force them in Settings).
- Settings: music and sound volume, text speed, reduce flashing, reduce screen shake, touch controls, fullscreen.
- Code: `unmade/js/` — `core.js` (coroutines), `font.js`, `input.js`, `audio.js` + `music.js` (synth + original soundtrack), `gfx.js`, `art_*.js`, `tiles.js`, `state.js` (save/routes), `dialogue.js`, `world.js`, `battle.js` + `bullets.js`, `enemies_ch1.js`, `bosses_ch1.js`, `rooms_*.js` (maps + story), `menus.js`, `main.js`. New areas are added with `U.defRoom`, new enemies with `U.Enemy`, new songs with `U.Audio.define`.
- Debug: `?debug&room=frost_town` jumps into a room with a test file; `?battle=catty` starts a battle; `&noenc` disables random encounters.

## Global Dominion

A 3D grand strategy game inspired by Hearts of Iron IV, played on a rotating globe (Three.js + plain JavaScript modules, no build step). Pick any country in 1914, 1936, 1939 or 2026, or build your own world, and run its economy, politics, diplomacy and armed forces while every other nation is run by its own AI.

- Play: [`/global-dominion/`](./global-dominion/) (needs a web server because it uses ES modules, so it won't run from `file://`; locally: `python3 -m http.server` in the repo root, then open `http://localhost:8000/global-dominion/`)
- Globe: 2,741 provinces and 88 sea zones built from Natural Earth data, satellite terrain with relief, rivers, day/night lighting with city lights, curved country names that re-fit as borders change, ink-spread animation when provinces change hands, 3D city blocks that grow with population and technology, railways, ports, airports and factories when zoomed in
- Scenarios: 1914 (the eve of the Great War), 1936, 1939, 2026, plus a custom scenario built in the world editor. Every country has its own population, GDP, industry, resources, government, leader, army and starting relations
- Economy: GDP and GDP per capita, treasury, debt and interest, taxes and spending, inflation, employment, civilian and military factories, farms and mines, food plus six strategic resources (oil, coal, steel, aluminium, rubber, rare earths) and a world market with trade deals, blockades and sanctions. Build in individual provinces (factories, railways, roads, ports, airports, power plants, labs, forts)
- Military: divisions from customizable battalion templates, equipment production lines, manpower, supply, organisation and experience, generals with traits, province-by-province battles with terrain, forts, width and encirclement, fleets in sea zones with naval battles and blockades, air wings (superiority, close air support, strategic bombing), naval invasions, capitulation and peace conferences
- Politics: democracy, monarchy, communism, fascism, authoritarianism and non-aligned governments, parties and ideology drift, elections, approval and stability, protests, laws and reforms, coups, revolutions, civil wars and independence movements
- National focus trees: unique trees for the major powers (with alternative-history branches) and a generic tree for everyone else; 136 technologies in 11 categories (industry, transport, computing, energy, agriculture, medicine, communications, land, naval and air warfare, space) whose effects show on the globe as cities light up and grow
- Diplomacy: opinion with a full breakdown, factions and international organisations, non-aggression pacts, guarantees, trade agreements, sanctions, territory exchanges, puppets, war justification, calls to arms and separate peace. AI countries pursue their own goals and explain why they accept or refuse
- History: Territorial History Gallery (yearly snapshots, timeline slider that never touches the running game, timelapse, gains and losses with dates, side-by-side comparison, PNG export of the globe or map), World History Archive (auto-written encyclopedia with a chronicle for every country), statistics and rankings with interactive graphs
- Map modes: political, terrain, population, economy, diplomacy, alliances, infrastructure, resources, languages, culture, historical borders, ideology, industry and unrest, each with a legend
- Sandbox editor: paint borders, create, merge, split and rename countries, upload flags, change governments, edit population and resources, force wars, peace and alliances, switch country or spectate
- Saves: multiple IndexedDB slots, rotating autosave, export/import of `.gdsave` files
- Controls: drag to rotate, wheel or pinch to zoom, click a province to inspect it, click your unit counters (Shift adds) then right-click to move or attack, `Space` pause, `1`–`5` speed, `Shift`+`0`–`9` map modes, `O P E B I R F M D U` panels, `H` gallery, `A` archive, `S` statistics, `X` editor (sandbox), `F5` quick save, `Esc` closes windows
- Code: `global-dominion/js/` (`main.js` app and menus, `world.js` province geometry, `render/` globe and labels, `game/` simulation: `economy.js`, `military.js`, `war.js`, `politics.js`, `diplomacy.js`, `research.js`, `focus.js`, `events.js`, `ai.js`, `population.js`, `history.js`, `sim.js`; `ui/` panels, dialogs, gallery, archive, stats, editor; `data/` scenarios, countries, techs, focus trees, events, rules; `save.js`, `audio.js` for the original procedural orchestral score). Game state is kept apart from the visuals, so `node` can import and run the simulation headless.
- Map data: `global-dominion/tools/build_world.mjs` builds `data/world.json` (provinces, shared border arcs, adjacency, sea zones, cities, owners in each scenario) from the Natural Earth 10m admin-0, admin-1 and populated places GeoJSON files plus the Blue Marble and topography textures: `NODE_PATH=<dir with jpeg-js and pngjs> node --max-old-space-size=8000 global-dominion/tools/build_world.mjs <naturalEarthDir> <textureDir>`. `tools/build_rivers.mjs <naturalEarthDir>` builds `data/rivers.json`. Historical borders for each scenario are rules in `tools/borders.mjs`, sea zones in `tools/seazones.mjs`.
- Credits: map data from [Natural Earth](https://www.naturalearthdata.com/) (public domain); Earth, night-lights, topography and water-mask textures from NASA Blue Marble / Black Marble imagery (public domain, as packaged in the three-globe examples); [three.js](https://threejs.org/) (MIT), [earcut](https://github.com/mapbox/earcut) (ISC) and [flag-icons](https://github.com/lipis/flag-icons) (MIT), licenses in `global-dominion/lib/` and `global-dominion/img/flags/`. All game text, leaders' traits, events and music are original; generals are fictional.

## New Carlington 2

An open-world, top-down crime action game: a 3D city with 2D pixel characters and 3D cars, plus full-3D cutscenes. Two gangs fight over New Carlington, the Leones (Eastside) and the Brass Knuckles (Westside), and your old friend Dre'Shawn pulls you in.

- Play: [`/new-carlington-2/`](./new-carlington-2/) (plain JavaScript + Three.js r128 from cdnjs, no build step; serve it over HTTP)
- Story: 10 chapters with dialogue choices, betrayals, cutscenes and an ending, plus Leones and Brass Knuckles side jobs, street races, a fight club, gym training, hidden tapes and properties
- Systems: character creator (skin, hair, clothes, accessories), six districts with turf that changes hands, gang reputation, Dre's friendship meter, day/night with rain, hilly districts on terraced ground with sloped streets, four-lane two-way avenues with rounded corners and breakable lamps, traffic lights, trees, hydrants and street furniture, fist fighting (combos, kicks, block, dodge, stamina), sedans, sports and muscle cars, SUVs, lowriders, vans, pickups, taxis, trucks, limos, motorcycles and police cars, with garages, tuning, neon and repairs, 5-star wanted level, radio and music, autosave plus 3 save slots
- Controls: WASD move, Shift run, C sneak, Space/J punch, F/K kick, Q block, R/L dodge, E enter/talk, V camera, M map, Esc pause. In a car: WASD drive, Space handbrake, H horn, N radio. On-screen touch controls on phones and tablets
- Code: `new-carlington-2/js/` (`main.js` game loop, `world.js` city, `characters.js` fighters and AI, `vehicles.js`, `traffic.js`, `breakables.js`, `police.js`, `interiors.js`, `missions.js` mission framework, `story.js` chapters, `side.js` side jobs, `dre.js` Dre'Shawn and the cast, `cinematic.js` 3D cutscenes, `audio.js` music and voices, `ui.js` HUD and menus, `touch.js`, `save.js`)
