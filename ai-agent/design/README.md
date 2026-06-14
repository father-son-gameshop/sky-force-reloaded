# Agent design outputs

Feature design reports and planned analysis scripts for the **`game-log-design`** skill.

## Skill location

Full spec and instructions:

```
/Users/haimengzhou/apps/ai-console/.claude/skills/game-log-design/
├── SKILL.md
├── DESIGN.md
└── references/
```

Invoke with phrases like: “review agent logs and design features”, “game log design”, “feature report from agent sessions”.

## Generated reports

Reports land here:

```
ai-agent/design/YYYY-MM-DD-feature-report.md
```

## Planned scripts (not yet implemented)

| Script | Purpose | Invoked by |
|--------|---------|------------|
| `trend-report.js --last N` | Multi-run table from `logs/` + `metrics-history.jsonl` | game-log-design Phase 1 |
| `trajectory.js --log PATH` | Tick time series + flat/stall flags | game-log-design Phase 1 |

### trend-report.js (spec)

**Input:** `--last N` (default 5), optional `--stage-id 2`  
**Output:** Markdown table + JSON to stdout

Columns: `log`, `date`, `turns`, `score`, `runStars`, `sectionsReached`, `bossTicks`, `bossHpAtEnd`, `weaponLevelEnd`, `hostagesRescued`, `stageCleared`, `issueTags`

**Regression flags:**

- `stageCleared` false for N consecutive runs
- `bossHpAtEnd` > 80% when `bossTicks` ≥ 15
- `weaponLevelEnd` = 1 for N consecutive runs

### trajectory.js (spec)

**Input:** `--log PATH`  
**Output:** Markdown sections per metric

Extract from ticks: `score`, `runStars`, `section`, `weaponLevel`, `bossHpPct`, `hostagesRescued`, `enemyBullets`

**Flags:**

- `flat(metric, minTicks)` — max − min ≤ threshold
- `neverIncreased(metric)` — max equals first non-null
- `firstNonZero(metric)` — turn index

## Workflow with sibling skills

```
web-game-agent-analyze  →  run agent, fix bugs, update memory
game-log-design         →  this folder’s feature reports (web search: auto, curated sources)
ticket-planning         →  SKY-XXX tickets from approved FPs
```

## Related files

| File | Role |
|------|------|
| `../analyze-report.js` | Single-run tagged analysis |
| `../memory/metrics-history.jsonl` | Compressed per-run metrics |
| `../backlog.md` | UX/FUN/FEATURE proposals |
| `../research/sky-force-reloaded.md` | Reference brief |
