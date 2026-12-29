# Research Brief — Sky Force Reloaded (reference patterns)

**Purpose:** Design inspiration for UX, pacing, and juice — not asset copying.  
**Source:** Public gameplay patterns from vertical shmups / Sky Force series (reference only).

---

## HUD & feedback

- **Run vs bank stars:** Reference games show run earnings during stage and an explicit **bank on clear** moment. Our HUD should distinguish `Run ★` (at risk) from hangar total.
- **Section banners:** Large centered wave/section titles with color coding (assault vs bombardment vs boss).
- **Boss intro:** Name + health bar + short telegraph pause before first pattern.
- **Hit feedback:** Brief shield flash + combo counter when chaining kills.

## Stage flow

- **Sections as acts:** Each section changes enemy mix and background mood; player should feel progression every 30–60s.
- **BOMBARDMENT:** Ground targets (depots, radar) are mandatory pacing gates before boss — telegraph with map markers or banner text.
- **Hostages:** Optional risk/reward — rescue adds run ★ multiplier feel even if stars bank only on clear.

## Star economy

- Kills and destructibles increment **run stars** during stage.
- **Clear bonus** + medal multipliers on results screen.
- Fleet unlocks spend **banked** stars — never confuse with mid-run counter.

## Juice (fun proxies)

- Screen shake on boss hits and player damage (subtle).
- Star burst particles on kill clusters.
- Slow-mo on near-miss or last-life tension (already in DRD).
- Clear screen: medals, rescued count, stars banked animation.

## Backlog candidates (RESEARCH)

| Item | Rationale |
|------|-----------|
| Clear-screen star bank animation | Reduces `[UX]` confusion about when stars count |
| Section subtitle for BOMBARDMENT objectives | Reduces `[FUN]` stall when agent/player ignores depots |
| Boss pattern telegraph (1s warning) | Improves fairness and learnability |
| Medal toast on earn (not only end screen) | Increases mid-run engagement |

---

## Agent-derived (2026-06-14)

Stage-2 agent logs (3×200-turn valid runs) show a **repeatable failure mode**: section 4 and Dreadnought reached (`bossTicks` 16–18) but **`bossHpAtEnd ~97%`** with **`weaponLevelEnd` stuck at 1**. Opening score stays 0 until turns 21–26. Hostage rescues 0/3 — agent lacks hover logic (game UX deferred). Priority features: early section-1 targets, guaranteed flight-lane W drop before section 2, then SKY-804 boss damage windows. Full report: `ai-agent/design/2026-06-14-feature-report.md`.

## How to use

```bash
node research/fetch-brief.js --profile sky-force-reloaded
node research/fetch-brief.js --profile sky-force-reloaded --topic HUD
```

Skill Phase 2b: when `[UX]` or `[FUN]` issues ≥ 1, attach relevant rows to `ai-agent/backlog.md` as `[RESEARCH]` items.

---

## 3D Upgrade (Three.js Migration)

Plan for migrating the Canvas 2D renderer to a Three.js / WebGL 3D renderer while keeping game logic untouched. Research only — no asset copying; we recreate the *feel*, not the art.

### 1. Visual reference summary

What the real Sky Force Reloaded / Anniversary actually looks like:

- **Hybrid 2.5D, not full 3D.** The series keeps **2D top-down gameplay** but renders the world with **3D polygonal objects** — ships, turrets, destructible towers, and bosses are 3D meshes; pickups/voxel items add depth. Gameplay reads cleanly as a flat plane even though the art is dimensional. ([Fandom](https://sky-force-reloaded-2016.fandom.com/wiki/Sky_Force_Reloaded))
- **Camera / perspective.** Near-top-down with a *slight* perspective tilt — "impressive points of view, angles, lightings, and a true cinematic view." The tilt gives parallax and depth on tall objects (towers, factory machinery) while keeping the action easy to follow. ([Bonus Stage review](https://www.bonusstage.co.uk/archives/83519), [Nintendo World Report](https://www.nintendoworldreport.com/review/48974/sky-force-anniversary-switch-review))
- **Art direction.** Colourful, arcade-inspired palette modernised with 3D rendering; a "rusty and used," semi-realistic military feel. Detail props sell the world: tire tracks from past battles, small boats with people, machinery bolted to factories. ([Bonus Stage](https://www.bonusstage.co.uk/archives/83519), [Nintendo Life](https://www.nintendolife.com/reviews/switch-eshop/sky_force_anniversary))
- **Lighting.** Largely baked/static; reviewers note dynamic lighting is sparse and could use more variety. Console version is crisper than mobile. Takeaway for us: a single directional "sun" + ambient fill is enough — don't over-invest in dynamic lights. ([Nintendo Life](https://www.nintendolife.com/reviews/switch-eshop/sky_force_anniversary), [Metacritic](https://www.metacritic.com/game/switch/sky-force-anniversary))
- **Effects.** "Flashy explosions," beautiful scenery, massive bosses. Glow/bloom on bullets, exhausts, and explosions is the dominant juice. ([Steam](https://store.steampowered.com/app/667600/Sky_Force_Reloaded/))
- **HUD.** Flat 2D overlay (score, stars, shield bar, ability charges, boss health bar) drawn on top of the 3D scene — never in world space.

Screenshot galleries for reference: [MobyGames](https://www.mobygames.com/game/93175/sky-force-reloaded/screenshots/), [Kotaku](https://kotaku.com/games/sky-force-reloaded?gallery=1), [GameGrin](https://www.gamegrin.com/directory/game/sky-force-reloaded/images).

### 2. Camera setup

Use a **`PerspectiveCamera`**, not orthographic — SpriteMaterial size attenuation and bloom both assume perspective, and the slight tilt is what gives the Sky Force depth ([three.js Sprite docs](https://threejs.org/docs/#api/en/objects/Sprite), [forum: ortho + sprite issues](https://discourse.threejs.org/t/cannot-view-sprite-object-in-the-scene-with-orthographiccamera/13712)).

```js
const camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 2000);
camera.position.set(0, 80, 140);   // above and behind the play plane
camera.lookAt(0, 0, -20);          // slight downward tilt, not straight down
```

- ~60° FOV. A small tilt (camera lifted on +Y and pulled back on +Z, looking slightly forward) reproduces the cinematic angle rather than a pure overhead shot.
- The **play plane is the XZ plane at Y=0**; scrolling moves the world toward the camera along +Z (or moves background meshes), reproducing the vertical scroll.
- Tune `position.y` / `lookAt` so the gameplay rectangle exactly fills the viewport at the design resolution; recompute on resize and call `camera.updateProjectionMatrix()`.

### 3. Coordinate mapping

**Keep all game logic in the existing 2D coordinate system** (`x` in `[0, canvas.width]`, `y` in `[0, canvas.height]`, origin top-left, +y down). The renderer is the only thing that converts to 3D. Add one pure mapping function and use it everywhere the old code called `ctx.translate`/draw:

```js
// 2D game coords (px, top-left origin, +y down)  ->  Three.js world (XZ plane, Y=0)
function toWorld(x2d, y2d, { width, height, worldW, worldD }) {
  return new THREE.Vector3(
    (x2d / width  - 0.5) * worldW,   // X: left/right, centered
    0,                               // Y: play plane (objects sit at/above 0)
    (y2d / height - 0.5) * worldD,   // Z: 2D +y (down/toward player) -> +Z (toward camera)
  );
}
```

- Collision, movement clamps, `FLIGHT_LANE`, spawn positions, the heuristic agent, and the economy all stay in 2D px — nothing changes there.
- Each frame, after the 2D tick, the renderer reads entity `x`/`y` and updates the corresponding Object3D position via `toWorld(...)`. This keeps the 2D ↔ 3D bridge in exactly one place.
- `player.bankAngle` maps to a roll on the ship mesh (`mesh.rotation.z = -bankAngle`); the existing `+0.12` nose-down pitch becomes `mesh.rotation.x`.

### 4. Rendering layers (front-to-back in world depth)

| Layer | Old (Canvas) | New (Three.js) | Notes |
|-------|-------------|----------------|-------|
| Background / sky | `Background._drawSpace/_drawTerrain/_drawFleet` gradients | Large gradient skydome or a full-screen gradient quad behind everything; fog for haze | Replaces the `createLinearGradient` sky |
| Far parallax (stars/nebula) | `Background.layers` star fields, clouds | `THREE.Points` starfield + a few low, slow-scrolling textured planes for clouds/nebula | One `Points` cloud, scroll via Z offset; recycle past the camera |
| Ground / mid (terrain, depots, towers) | `_drawTerrain` ground + props, destructibles | A scrolling textured ground plane (or tiled segments) at low/negative Y + `MeshStandardMaterial` boxes for towers/depots | This is where 3D depth pays off most |
| Near (player, enemies, bullets, pickups, FX) | `player.draw`, enemy/bullet draws | Player as a small 3D mesh; enemies/bullets/pickups as billboarded `Sprite`s or simple meshes; explosions as `Points` | Sit at/just above Y=0 |
| HUD | `ctx` text/bars over the canvas | **HTML/CSS overlay** (absolutely-positioned `div`s) above the WebGL canvas | Do not render HUD in WebGL; keeps crisp text and reuses existing layout logic |

### 5. Key Three.js classes to use

- **`THREE.Sprite` + `SpriteMaterial`** — enemies, bullets, pickups, and optionally the player. Always face the camera, so 2D-style art keeps its readable silhouette in 3D space ([three.js billboards manual](https://threejs.org/manual/en/billboards.html)). Use `map` for textures; set `material.depthWrite = false` for additive bullets/FX.
- **`MeshStandardMaterial` on simple geometry** — the 3D ship body, ground towers/depots, and bosses. `emissive` + emissive intensity makes parts feed the bloom pass.
- **`THREE.Points` + `PointsMaterial` (or `ShaderMaterial`)** — the starfield/parallax and explosion/spark bursts. One BufferGeometry holds thousands of points cheaply; animate via the position attribute ([three.js Journey: Particles](https://threejs-journey.com/lessons/particles)). For explosions, spawn a short-lived `Points` cloud with outward velocities and fade alpha over its lifetime.
- **`EffectComposer` + `RenderPass` + `UnrealBloomPass`** — the signature glow on bullets, exhaust, and explosions. Render through the composer instead of `renderer.render`. Starting params: `strength ≈ 1.2–1.5`, `radius ≈ 0.4`, `threshold ≈ 0.85` (raise threshold so only bright/emissive things bloom) ([three.js bloom example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_postprocessing_unreal_bloom.html), [tutorial](https://blog.heaust.org/threejs-chapter-5)).
- **`THREE.Clock.getDelta()`** — drive the loop. Call `getDelta()` once per frame and feed that `dt` straight into the existing `update(dt)` methods so game timing is unchanged ([Discover three.js: animation loop](https://discoverthreejs.com/book/first-steps/animation-loop/)). Use `renderer.setAnimationLoop(fn)` (internally rAF) and `setPixelRatio` for retina.
- **Lighting** — one `DirectionalLight` ("sun") + an `AmbientLight` (or `HemisphereLight`) fill. Matches the mostly-static lighting of the reference; avoid per-frame dynamic lights for perf.

### 6. Migration strategy — what changes vs. what stays

**Stays the same (pure logic — do NOT touch):**
- Collision detection, hitbox radii, `FLIGHT_LANE` clamping
- The heuristic/agent (`ai-agent/`), input handling, spawn/wave director
- Star economy, hangar/upgrade logic, medals, run/bank accounting
- All `update(dt)` / `tick(dt)` methods' *math* (they already take a delta we can feed from `Clock`)

**Changes (rendering only):**
- `js/game.js` — swap the `canvas.getContext('2d')` renderer for a Three.js renderer/scene/camera/composer. The game loop keeps calling each system's `update(dt)`; replace the per-entity `draw(ctx, ...)` calls with a render-sync step that updates Object3D transforms from 2D coords. Keep `_bindInput` and the `toCanvas` pointer mapping (still maps screen → 2D game coords).
- `js/player.js` — replace `draw(ctx, opts)` with mesh/sprite creation + a sync method that sets position (`toWorld`), roll from `bankAngle`, and toggles child meshes for shield ring (transparent sphere/torus), laser beam (emissive cylinder/quad), and exhaust (small `Points` trail). All the *stats/fire/damage* methods are untouched.
- `js/background.js` — replace the three `_draw*` methods with: skydome/gradient quad, a `Points` starfield, scrolling cloud/ground planes, and `getHorizonY` derived from the ground plane. `update(dt, scrollSpeed)` keeps advancing `scrollY`; that value now drives mesh/texture-offset scrolling instead of canvas redraws.
- HUD — move from `ctx` text to an HTML/CSS overlay layer (reuse existing positions/labels).

**Suggested file additions (keep the 2D↔3D bridge isolated):**
- `js/three/renderer3d.js` — scene, camera, lights, composer/bloom, resize, render-sync loop.
- `js/three/coords.js` — the `toWorld()` mapping + world dimension constants.
- `js/three/factory.js` — builders for player mesh, enemy sprites, bullet sprites, explosion `Points`.

### 7. Ship 3D model approach (no external assets)

Two viable options; recommend **A** for the player (it's the hero asset and benefits from real 3D), **B** for enemies/bullets/pickups (cheap, readable, mass-spawned).

- **Option A — assembled primitive mesh.** Build the ship as a small `THREE.Group` of primitives, mirroring the current Canvas triangle ship:
  - Fuselage: `BoxGeometry` (or a stretched `ConeGeometry` for the nose) — dark/light body `MeshStandardMaterial`.
  - Wings: two thin `BoxGeometry` or `PlaneGeometry` slabs angled back.
  - Cockpit: small flattened sphere/box, darker material.
  - Exhaust: emissive quad/`Points` trail behind the fuselage (feeds bloom), reproducing the current orange exhaust gradient.
  No imported models or textures — all procedural, matching the "three primitives over a premature abstraction" guidance. Apply `bankAngle` as roll, keep the slight nose-down pitch.
- **Option B — billboarded sprite with depth offset.** Render the existing ship art as a `Sprite` placed slightly above the play plane (small +Y) so it casts onto the ground and reads above bullets/ground. Cheapest path, preserves the exact 2D look; lose true parallax on the ship itself but keep it for the world. Good default for enemies and every mass-spawned entity.

A pragmatic first cut: **Option B everywhere to get parity fast, then upgrade only the player (and bosses) to Option A** for the hero-3D feel without modeling an entire bestiary.

**Sources:** [three.js docs](https://threejs.org/docs/), [three.js billboards](https://threejs.org/manual/en/billboards.html), [Particles — three.js Journey](https://threejs-journey.com/lessons/particles), [Discover three.js animation loop](https://discoverthreejs.com/book/first-steps/animation-loop/), [UnrealBloom example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_postprocessing_unreal_bloom.html), [Sky Force Reloaded wiki](https://sky-force-reloaded-2016.fandom.com/wiki/Sky_Force_Reloaded), [Sky Force Anniversary review](https://www.bonusstage.co.uk/archives/83519), [Space Shooter three.js tutorial](https://javascript.plainenglish.io/three-js-tutorial-to-build-your-first-browser-game-ae34bb0d351d).
