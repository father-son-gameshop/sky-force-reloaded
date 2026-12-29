# Feature Design Report — Sky Force Reloaded

**Date:** 2026-06-14  
**Profile:** sky-force-reloaded  
**Reference:** Sky Force Reloaded (2016)  
**Runs analyzed:** run-2026-06-13T16-37-05.jsonl, run-2026-06-13T16-19-03.jsonl, run-2026-06-13T16-16-25.jsonl  
**Excluded runs:** run-2026-06-13T16-55-04.jsonl (5 turns — smoke test)  
**Trend window:** last 3 valid runs + metrics-history (2 prior stage-2 entries)

---

## Data quality

| Log | Valid? | Reason if excluded |
|-----|--------|-------------------|
| run-2026-06-13T16-37-05.jsonl | yes | — |
| run-2026-06-13T16-19-03.jsonl | yes | — |
| run-2026-06-13T16-16-25.jsonl | yes | — (page_error logged; run completed) |
| run-2026-06-13T16-55-04.jsonl | no | turns=5 (<50 minimum) |

Multi-run trend analysis uses **3 valid runs** (≥2 required).

---

## Confound assessment

| Signal | Playbook / heuristic | Action dist | Multi-run | Verdict |
|--------|---------------------|-------------|-----------|---------|
| weaponLevel flat @ 1 | Seeks W if `weaponLevel < weaponSeekLevel` (4); blocked when bullets > 12 or boss active | Latest run 98% L/R; others 50–54% vertical | 3/3 runs flat | **Mixed** → game pickup access + agent bullet-window seek |
| hostagesRescued 0/3 | Playbook: "rescue when safe" | No hostage logic in `heuristic.js`; hover 2.5s required | 3/3 runs | **Agent-only** → playbook/heuristic first |
| bossHpAtEnd ~97% | Boss dodge mode; ignores W during boss | 16–18 boss ticks; engages boss lane | 3/3 runs stall | **Mixed** → Lv1 DPS (progression) + boss windows (design) |
| Section 1 score 0 × 25 ticks | Forward-pressure after turn 30 only | Horizontal weave default | 3/3 runs; firstScore turn 21–26 | **Game** → pacing/opening |
| runStars flat turns 8–17 | Pre-first-kill economy | Normal early combat | 3/3 runs | **Expected** — not an FP |

---

## Executive summary

1. **Core loop reaches the boss but cannot finish it** — all three valid runs hit section 4 and the Dreadnought (~16 boss ticks) yet leave **~97% boss HP** with **weaponLevel stuck at 1** (`run-2026-06-13T16-37-05.jsonl`: `bossHpAtEnd=96.9`, `weaponLevelEnd=1`).
2. **Opening is too empty** — score stays 0 for turns 1–25 in every run; first kill lands at turns 21–26, failing the profile benchmark (first score ≤ turn 10).
3. **Recommended next sprint:** Ship **FP-01 (opening engagement)** and **FP-02 (guaranteed weapon ramp)** first; parallel **agent-only** hostage hover logic; defer hostage UX FP until agent can hold rescue radius.

---

## Runs analyzed

| Log | Turns | Score | Run ★ | Sections | Boss ticks | Cleared | Key issue tags | Valid |
|-----|-------|-------|-------|----------|------------|---------|----------------|-------|
| run-2026-06-13T16-37-05.jsonl | 200 | 6023 | 80 | 4 | 16 | no | ECON, FUN, BALANCE | yes |
| run-2026-06-13T16-19-03.jsonl | 200 | 2024 | 19 | 4 | 16 | no | ECON, FUN | yes |
| run-2026-06-13T16-16-25.jsonl | 200 | 4055 | 39 | 4 | 18 | no | BUG, ECON, FUN | yes |

### Trend (metrics-history + derived)

| Metric | 2026-06-07 run | Run 1 (16-16) | Run 2 (16-19) | Run 3 (16-37) | Trend | Source |
|--------|------------------|---------------|---------------|---------------|-------|--------|
| stageCleared | no | no | no | no | flat fail | session_end |
| finalScore | 8141 | 4055 | 2024 | 6023 | volatile | session_end |
| finalRunStars | 136 | 39 | 19 | 80 | volatile | session_end |
| bossHpAtEnd | — | 97.1% | 96.9% | 96.9% | flat ~97% | last boss tick |
| weaponLevelEnd | — | 1 | 1 | 1 | flat | last tick |
| hostagesRescued | — | 0 | 0 | 0 | flat | last tick |
| bossTicks | 16 | 18 | 16 | 16 | stable reach | session_end |

**Regression note:** Compared to `run-2026-06-07T19-03-56.jsonl` (score 8141, runStars 136), latest runs still fail `stageCleared` with **worse boss damage efficiency** despite similar section reach — consistent with flat weapon level, not a new regression.

---

## Telemetry findings

### Trajectories

- **weaponLevelEnd:** flat at 1 all 200 ticks in all valid runs (`weaponLevel` min = max = 1).
- **bossHpAtEnd:** 96.9–97.1% from last tick with `bossActive === true` — boss engaged but barely damaged.
- **hostagesRescued:** 0/3 — spawns at turns 46, 91, 135 (`hostagesTotal` progression in `run-2026-06-13T16-37-05.jsonl`); none rescued.
- **Section pacing:** Section 1 occupies turns 1–51 with score 0 until turn 26; sections 2–4 progress normally (51 → 118 → 173 → 200).
- **slowMoTicks:** 0 all runs — Focus Time unused (agent never triggers `hold_slowmo`).
- **playerY range:** 166–257 px — lane movement present but insufficient for 2.5s hostage hover without dedicated logic.

### Diagnosis summary

| Signal | Hypothesis | Class | Confound verdict |
|--------|------------|-------|------------------|
| Score 0 turns 1–25 | Late first engagement / empty opening | Pacing | Game |
| weaponLevel 1 entire run | No in-run power curve | Progression | Mixed |
| bossHpAtEnd ~97% | Boss too tanky at Lv1 DPS; no damage windows | Boss design | Mixed |
| hostagesRescued 0/3 | Agent never hovers; 2.5s hold required | Objectives | Agent-only (UX FP deferred) |
| THREE.EffectComposer error | 3D post-process init failure | Bug | Bug |

---

## Feature proposals

### FP-01 — Early opening targets (first score by turn 10)

**Priority:** P0 | **Effort:** S | **Maps to:** new ticket (companion to SKY-701)

**Problem (evidence)**  
- All 3 valid runs: `[FUN] Section 1 stalled for 25 ticks` — turns 1–25, score=0.  
- `firstScoreTurn`: 24, 21, 26 across runs (`run-2026-06-13T16-16-25` … `16-37-05`).  
- Confound: **Game** — agent reaches section 2 by turn 51; stall is spawn/timing not agent paralysis.

**Reference pattern**  
- Reference title opens with immediate ground targets and kill feedback within seconds of scroll start ([Sky Force Reloaded Wiki — Stages](https://sky-force-reloaded-2016.fandom.com/wiki/Stages)) `(curated)`.

**Proposal**  
Pre-place 2–3 weak ground targets in section 1 before the first `spawnGroup` at `atSec: 5`: destructible crates or fighters at y≈0.72 already on screen when the banner clears. Add a one-time **"FIRST BLOOD"** star burst on kill so `runStars` and score move before turn 10.

**Scope**  
- In: `stage-02.js` timeline tweak, optional director `preSpawn` hook, juice on first kill.  
- Out: Full stage 1 rework; arcade mode.

**Acceptance criteria**  
- [ ] Agent heuristic run: `firstScoreTurn ≤ 10` in ≥2/3 valid 200-turn logs  
- [ ] Human smoke: player can score within 5s of stage start on Normal  
- [ ] `[FUN]` section-1 stall tag absent in `analyze-report.js` output

**Verification**  
```bash
node ai-agent/agent.js --heuristic --headless --stage --stage-id 2 --turns 200 --tick 350
node ai-agent/analyze-report.js --log ai-agent/logs/run-<latest>.jsonl
```

---

### FP-02 — Guaranteed weapon ramp to Lv2 by section 2

**Priority:** P0 | **Effort:** M | **Maps to:** new ticket (GDD §3 in-run upgrades)

**Problem (evidence)**  
- `weaponLevelEnd=1` all ticks, all 3 runs; pre-boss ticks=184 with no level-up.  
- Boss phase: `bossHpAtEnd≈97%` with only Lv1 DPS (`run-2026-06-13T16-37-05.jsonl`).  
- Confound: **Mixed** — W pickups spawn at ground kill sites while the player flies the cloud lane; heuristic weapon-seek is unreachable when `enemyBullets > bulletHellThreshold` (12), which covers most of section 2+ combat.

**Reference pattern**  
- Reloaded uses visible **W dispensers / elite drops** for mid-run power spikes separate from hangar stars ([Sky Force Reloaded Wiki](https://sky-force-reloaded-2016.fandom.com/wiki/Sky_Force_Reloaded)) `(curated)`; tips note in-run upgrades change early kill pace ([Level Winner](https://www.levelwinner.com/sky-force-reloaded-tips-tricks-guide-5-hints-make-flying-ace/)) `(curated)`.

**Proposal**  
1. **Scripted W drop** at end of section 1 (turn ~45–50): spawn a weapon pickup in the **flight lane** (player Y band), not ground-only.  
2. Raise elite/turret `dropChance` for first kill in section 2 OR add a glowing "W" dispenser destructible.  
3. Optional: magnet-style pull within 40px when `weaponLevel < 2` (hangar magnet upgrade can extend later).

**Scope**  
- In: Stage 2 timeline, pickup spawn Y for guaranteed lane drop, HUD flash on W collect.  
- Out: Hangar main-cannon tiers; agent heuristic changes (separate track).

**Acceptance criteria**  
- [ ] Median `weaponLevelEnd ≥ 2` across 3 agent runs @ 200 turns  
- [ ] `bossHpAtEnd ≤ 50%` in ≥1/3 runs when boss reached (with current agent)  
- [ ] Pickup visible in flight lane on minimap/HUD ping once per stage

**Verification**  
```bash
node ai-agent/improve-loop.js --headless --generations 3
# Expect weaponLevelEnd ≥ 2 in ≥2/3 runs; bossHpAtEnd trending down
```

---

### FP-03 — Boss damage windows + phase telegraph (Dreadnought)

**Priority:** P1 | **Effort:** L | **Maps to:** SKY-804

**Problem (evidence)**  
- `bossTicks`: 16–18, `bossHpAtEnd`: 96.9–97.1% — boss reached but effectively full HP at session end.  
- Score 6023 with no clear (`run-2026-06-13T16-37-05.jsonl`) — `[BALANCE] High score but stage not cleared`.  
- Confound: **Mixed** — Lv1 weapon explains low DPS; even at Lv2–3 reference bosses use **readable windows** between patterns.

**Reference pattern**  
- Boss tells need **300–500ms** wind-up before damage phases ([Charios — boss pattern tells](https://charios.com/blog/shmup-boss-pattern-tells-animation)) `(curated)`; multi-phase bosses escalate pattern difficulty ([Game Developer — meaningful SHMUPs](https://www.gamedeveloper.com/design/designing-smart-meaningful-shmups)) `(curated)`.

**Proposal**  
Implement SKY-804 MVP for Dreadnought: destroy side cannons → core vulnerable window. Between patterns, **1s flash + reduced bullet density** so Lv1–2 ships can deal meaningful HP chunk. Tune core HP or add `% damage taken` multiplier during window.

**Scope**  
- In: `boss.js` phase FSM, submodule HP pips, telegraph animation, Stage 2 boss config.  
- Out: Full 4-part modular boss; new boss types.

**Acceptance criteria**  
- [ ] Agent run: `bossHpAtEnd ≤ 20%` in ≥1/3 runs once FP-02 ships (profile benchmark)  
- [ ] Each phase has visible telegraph ≥300ms before high-density pattern  
- [ ] Submodule destruction awards star burst + HUD callout

**Verification**  
```bash
node ai-agent/agent.js --heuristic --headless --stage --stage-id 2 --turns 200
# session_end.stageCleared true in ≥30% runs after FP-02+FP-03
```

---

### FP-04 — BOMBARDMENT section objective banner + depot markers

**Priority:** P1 | **Effort:** S | **Maps to:** research brief item (new SKY-8xx)

**Problem (evidence)**  
- Section 3 (turns 119–173) is the fuel-depot bombardment act per `stage-02.js` (`atSec: 52–55` fuel spawns) but logs show only score climb — no destructible/objective telemetry in ticks.  
- Agent and humans lack explicit **mandatory gate** feedback before boss (section 4 at turn 174).  
- Confound: **Game** — pacing reaches boss regardless; objectives are optional in practice.

**Reference pattern**  
- Reloaded uses **section subtitles and ground-war markers** for bombardment acts ([local brief § Stage flow](ai-agent/research/sky-force-reloaded.md)); wiki stage pages describe destructible objectives per act `(curated tier 1)`.

**Proposal**  
When section 3 starts, show banner **"BOMBARDMENT — Destroy fuel depots"** with two ground markers (pulsing reticle). Optional: boss spawn delayed until ≥1 fuel depot destroyed (soft gate first; hard gate if agent still skips).

**Scope**  
- In: Section banner copy, HUD objective row, marker draw on fuel destructibles.  
- Out: Full escort-crate system (SKY-902).

**Acceptance criteria**  
- [ ] Section 3 banner includes objective text in agent `lastBanner` tick field  
- [ ] ≥50% agent runs destroy ≥1 fuel depot before `boss_spawn` event  
- [ ] `[FUN]` stall tags do not increase vs baseline

**Verification**  
```bash
node ai-agent/analyze-report.js --log ai-agent/logs/run-<latest>.jsonl
# Manual: confirm banner text in tick log section 3
```

---

### FP-05 — Boss intro pause + HP bar emphasis

**Priority:** P1 | **Effort:** S | **Maps to:** research brief HUD section

**Problem (evidence)**  
- Boss engaged with **~97% HP remaining after 16 ticks** — player/agent may not recognize damage intake.  
- `slowMoTicks=0` — no tension beats; boss phase reads as "more bullets" not a set-piece.  
- Confound: **Game** (UX clarity) — separate from agent dodge quality.

**Reference pattern**  
- Reference uses **boss name + HP bar + brief pause** before first pattern ([local brief § HUD & feedback](ai-agent/research/sky-force-reloaded.md)); Steam listing highlights " epic boss battles" as a selling point ([Steam](https://store.steampowered.com/app/667600/Sky_Force_Reloaded/)) `(curated)`.

**Proposal**  
On `boss_spawn`: 1.2s scroll slow, centered boss name, animated HP bar drain preview on first hit. Pair with FP-03 telegraph language.

**Scope**  
- In: Boss spawn event handler, HUD overlay, timeScale brief dip.  
- Out: Full cinematic; voice lines.

**Acceptance criteria**  
- [ ] `event` log includes `boss_intro` with `durationMs ≥ 1000`  
- [ ] First player hit on boss triggers visible HP bar delta + screen shake  
- [ ] Playtesters identify "boss phase" without reading docs (informal 3-person check)

**Verification**  
```bash
node ai-agent/agent.js --heuristic --headless --stage --stage-id 2 --turns 200
grep boss ai-agent/logs/run-*.jsonl | tail -5
```

---

### FP-06 — Mid-run medal / objective toast

**Priority:** P2 | **Effort:** S | **Maps to:** research brief backlog candidate

**Problem (evidence)**  
- Run ★ varies (19–80) but engagement metrics (`hostagesRescued`, weapon ramp) stay flat — rewards are invisible until results screen.  
- `[ECON] runStars flat turns 8–17` is expected pre-first-kill but highlights weak early feedback.  
- Confound: **Game** — UX layer; not blocked on agent.

**Reference pattern**  
- Reloaded surfaces **medals and multipliers during the run**, not only on results ([GamingTrend review](https://gamingtrend.com/reviews/the-force-awakens-sky-force-reloaded-review/)) `(curated)`.

**Proposal**  
Toast on first kill, first hostage progress ring fill, and depot destroy: icon + "+Run ★" float text near HUD chip.

**Scope**  
- In: Toast component, hook kill/rescue/destructible events.  
- Out: Full medal grid UI rework.

**Acceptance criteria**  
- [ ] ≥1 toast fires before turn 30 in agent runs  
- [ ] Toast does not block input >500ms  
- [ ] `[UX]` issue tag count decreases in analyze-report after 5 runs

**Verification**  
```bash
node ai-agent/improve-loop.js --headless --generations 2
```

---

## Bug fixes (hand off — do not implement here)

| Issue | Evidence | Delegate to |
|-------|----------|-------------|
| `THREE.EffectComposer is not a constructor` | `run-2026-06-13T16-16-25.jsonl` page_error | web-game-agent-analyze / renderer3d import fix |

---

## Agent-only (hand off — not game features)

| Issue | Evidence | Delegate to |
|-------|----------|-------------|
| No hostage hover / seek logic | 0/3 rescues despite `hostagesTotal=3`; `hostages.js` requires 2.5s in radius; zero hostage branches in `heuristic.js` | web-game-agent-analyze — add hostage anchor + hold streak |
| Weapon seek blocked in bullet hell | `bullets.length > bulletHellThreshold` returns before weapon pickup block; 98% L/R in latest run | web-game-agent-analyze — lower threshold for W seek or lane-offset pickup path |
| Focus Time unused | `slowMoTicks=0` all runs; agent never `hold_slowmo` | web-game-agent-analyze / playbook |
| Playbook boss rule suppresses pickups | "When bossActive, ignore weapon pickups" — correct for boss; ensure pre-boss collection in FP-02 verification | web-game-agent-analyze |

---

## Research appendix

| Source | Takeaway | Tier |
|--------|----------|------|
| https://sky-force-reloaded-2016.fandom.com/wiki/Sky_Force_Reloaded | In-run W/S pickups + hangar star meta are separate progression tracks | curated |
| https://sky-force-reloaded-2016.fandom.com/wiki/Stages | Acts gate difficulty; medals per stage drive replay | curated |
| https://www.levelwinner.com/sky-force-reloaded-tips-tricks-guide-5-hints-make-flying-ace/ | Weapon upgrades during levels materially change early kill speed | curated |
| https://charios.com/blog/shmup-boss-pattern-tells-animation | 300–500ms telegraph before heavy boss patterns | curated |
| https://www.gamedeveloper.com/design/designing-smart-meaningful-shmups | Boss as summary of stage lessons; phased escalation | curated |
| https://store.steampowered.com/app/667600/Sky_Force_Reloaded/ | Boss fights marketed as core set-pieces — HP clarity matters | curated |
| https://shmups.system11.org/viewtopic.php?t=44816 | Boss HP should match hitbox size and movement — tune for consistent damage | curated |

---

## Recommended next sprint

1. **FP-01** — Early opening targets (first score by turn 10)  
2. **FP-02** — Guaranteed weapon ramp to Lv2 by section 2  
3. **Parallel:** Agent hostage hover + weapon-seek during low-threat windows (`web-game-agent-analyze`)  
4. Re-run agent; target `weaponLevelEnd ≥ 2`, then schedule **FP-03** (SKY-804)

---

## Agent pipeline follow-ups

- [ ] Persist `weaponLevelEnd` / `bossHpAtEnd` in `metrics-history.jsonl` (derive from ticks until `update-from-log.js` adds them)  
- [ ] Implement `design/trend-report.js` per `design/README.md` spec  
- [ ] Add destructible / depot destroy events to JSONL for objective diagnosis  
- [ ] Log `hostages[].progress` in ticks for hover-rescue debugging
