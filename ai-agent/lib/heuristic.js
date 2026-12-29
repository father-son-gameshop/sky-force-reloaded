const VALID_ACTIONS = new Set([
  'move_left', 'move_right', 'move_up', 'move_down', 'wait', 'hold_slowmo',
]);

export { VALID_ACTIONS };

function laneAnchors(state, cfg) {
  const lane = state.flightLane;
  if (lane) {
    return {
      anchorX: state.canvasW ? state.canvasW / 2 : cfg.safeAnchorX,
      anchorY: lane.center,
      yMin: lane.top + 8,
      yMax: lane.bottom - 8,
    };
  }
  return {
    anchorX: cfg.safeAnchorX,
    anchorY: cfg.safeAnchorY,
    yMin: cfg.safeZoneYMin ?? cfg.safeAnchorY - 60,
    yMax: cfg.safeZoneYMax,
  };
}

function nearestPickup(state, type) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.powerups || []) {
    if (type && p.type !== type) continue;
    const d = Math.hypot(p.x - state.playerX, p.y - state.playerY);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function findNearest(items, px, py, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const item of items) {
    const d = Math.hypot(item.x - px, item.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

function isUnderThreat(state, px, py, radius) {
  for (const b of state.enemyBullets || []) {
    if (Math.hypot(b.x - px, b.y - py) < radius) return true;
  }
  return false;
}

function moveToward(px, py, tx, ty) {
  const dx = tx - px;
  const dy = ty - py;
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? 'move_right' : 'move_left';
  }
  return dy > 0 ? 'move_down' : 'move_up';
}

function weightedBulletDodge(state, cfg) {
  const scores = { left: 0, right: 0, up: 0, down: 0 };
  const yBottom = cfg.threatAheadYBottom ?? 220;
  const yTop = cfg.threatAheadYTop ?? 80;
  for (const b of state.enemyBullets || []) {
    if (Math.abs(b.vx) < 20 && Math.abs(b.vy) < 20) continue;
    const dx = b.x - state.playerX;
    const dy = b.y - state.playerY;
    if (Math.abs(dx) > cfg.threatNearX + 30) continue;
    if (dy > yBottom || dy < -yTop) continue;

    const toward = b.vx * dx + b.vy * dy;
    if (toward > 0) continue;

    const w = 1 / (Math.abs(dx) + Math.abs(dy) * 0.25 + 10);
    if (dx <= 0) scores.right += w;
    else scores.left += w;
    if (b.vy > 30) scores.down += w * 0.65;
    else if (b.vy < -30) scores.up += w * 0.65;
    else if (dy > 0) scores.up += w * 0.45;
    else scores.down += w * 0.45;
  }
  let best = null;
  let bestScore = 0.08;
  for (const [dir, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  if (!best) return null;
  return `move_${best}`;
}

function nearestEnemyThreat(state) {
  let worst = null;
  let worstGap = Infinity;
  const targets = [...(state.enemies || [])];
  if (state.boss) targets.push({ ...state.boss, type: 'boss' });
  for (const e of targets) {
    const dx = e.x - state.playerX;
    const dy = e.y - state.playerY;
    const margin = e.type === 'boss' ? 70 : e.type === 'tank' || e.type === 'turret' ? 120 : 90;
    if (dy < -margin || dy > margin) continue;
    const gap = Math.hypot(dx, dy) - (e.radius || 14);
    if (gap < worstGap) {
      worstGap = gap;
      worst = { dx, gap };
    }
  }
  const threshold = state.boss ? 65 : 50;
  return worst && worst.gap < threshold ? worst : null;
}

function avoidRepeat(action, lastAction, streak, turn) {
  if (streak < 3 || action !== lastAction) return action;
  const cycle = ['move_left', 'move_right', 'move_up', 'move_down'];
  const alts = cycle.filter((a) => a !== lastAction);
  return alts[turn % alts.length];
}

function pickHostageMove(state, px, py, cfg, lastAction, sameActionStreak, turn) {
  const activeHostages = (state.hostages || []).filter((h) => (h.progress ?? 0) < 1);
  if (
    activeHostages.length === 0
    || state.bossActive
    || (state.hostagesTotal ?? 0) <= (state.hostagesRescued ?? 0)
  ) {
    return null;
  }

  const inProgress = activeHostages.find((h) => (h.progress ?? 0) > 0.05);
  const target = inProgress || findNearest(activeHostages, px, py, 360);
  if (!target) return null;

  const dist = Math.hypot(target.x - px, target.y - py);
  const hoverRadius = (target.radius || 26) + 16;
  const bullets = state.enemyBullets || [];
  const rescueMode = inProgress || dist < 200;
  const threatRadius = dist <= hoverRadius ? 38 : rescueMode ? 55 : 80;

  if (isUnderThreat(state, px, py, threatRadius) && !inProgress) return null;
  if (!rescueMode && bullets.length > cfg.bulletHellThreshold + 6) return null;

  if (dist <= hoverRadius) {
    if (dist > 6) {
      return avoidRepeat(moveToward(px, py, target.x, target.y), lastAction, sameActionStreak, turn);
    }
    return avoidRepeat('wait', lastAction, sameActionStreak, turn);
  }

  if (dist < 320) {
    return avoidRepeat(moveToward(px, py, target.x, target.y), lastAction, sameActionStreak, turn);
  }
  return null;
}

export function pickHeuristicMove(state, turn, cfg, context = {}) {
  const { lastAction = null, sameActionStreak = 0, stageHints = null } = context;
  if (!state?.running) return 'wait';
  if (state.timeScale < 1) return 'hold_slowmo';

  const lane = laneAnchors(state, cfg);
  const bullets = state.enemyBullets || [];
  const section = state.section ?? state.wave;
  const weaponRange = section >= 2
    ? cfg.weaponPickupRange + 40
    : cfg.weaponPickupRange;

  const sectionHint = stageHints?.sectionHints?.[String(section)];
  const preferCenter = sectionHint || (stageHints?.tips?.some((t) => /fuel depot|bombardment/i.test(t)) && section >= 3);

  const px = state.playerX;
  const py = state.playerY;

  const hostageMove = pickHostageMove(state, px, py, cfg, lastAction, sameActionStreak, turn);
  if (hostageMove) return hostageMove;

  // Weapon pickup in flight lane — prioritize over bullet-weave when close and safe
  if (!state.bossActive && state.weaponLevel < cfg.weaponSeekLevel) {
    const weapon = nearestPickup(state, 'weapon');
    if (weapon) {
      const wDist = Math.hypot(weapon.x - px, weapon.y - py);
      const seekRange = weaponRange + (weapon.y <= py + 30 ? 80 : 0);
      if (wDist < seekRange && !isUnderThreat(state, px, py, 50)) {
        return avoidRepeat(
          moveToward(px, py, weapon.x, weapon.y),
          lastAction,
          sameActionStreak,
          turn,
        );
      }
    }
  }

  if (bullets.length > cfg.bulletHellThreshold || state.boss) {
    let action;
    // Hard X-wall enforcement always first
    if (state.playerX > cfg.safeZoneXMax) {
      action = 'move_left';
    } else if (state.playerX < cfg.safeZoneXMin) {
      action = 'move_right';
    } else {
      // Boss engagement Y: sit at ~35% canvas height so auto-aim reaches the boss.
      // Non-boss bullet-hell: return to lane anchor Y.
      const engageY = state.boss && state.canvasH
        ? state.canvasH * 0.35
        : lane.anchorY;

      const tooFarSouth = state.playerY > engageY + 25;
      const tooFarNorth = state.playerY < engageY - 25;
      const dodge = weightedBulletDodge(state, cfg);

      if (tooFarSouth && dodge !== 'move_down') {
        // Must move north toward engagement zone; only yield if dodge explicitly says south
        action = 'move_up';
      } else if (tooFarNorth && dodge !== 'move_up') {
        action = 'move_down';
      } else if (dodge) {
        action = dodge;
      } else if (state.bossDamageWindow || state.boss?.damageWindow) {
        action = moveToward(state.playerX, state.playerY, state.boss?.x ?? lane.anchorX, engageY);
      } else if (preferCenter) {
        action = moveToward(state.playerX, state.playerY, lane.anchorX, engageY);
      } else {
        // Lateral weave at engagement depth
        action = turn % 2 === 0 ? 'move_left' : 'move_right';
      }
    }
    return avoidRepeat(action, lastAction, sameActionStreak, turn);
  }

  const enemyThreat = nearestEnemyThreat(state);
  if (enemyThreat) {
    const action = enemyThreat.dx > 0 ? 'move_left' : 'move_right';
    return avoidRepeat(action, lastAction, sameActionStreak, turn);
  }

  if (preferCenter && !state.boss && bullets.length < cfg.bulletHellThreshold / 2) {
    const action = moveToward(state.playerX, state.playerY, lane.anchorX, lane.anchorY);
    return avoidRepeat(action, lastAction, sameActionStreak, turn);
  }

  const dodge = weightedBulletDodge(state, cfg);
  if (dodge) {
    return avoidRepeat(dodge, lastAction, sameActionStreak, turn);
  }

  // Star collection: only chase stars that are very close AND strictly above the player
  // (stars below cause oscillation with the forward-pressure rule)
  const nearStar = findNearest(
    (state.stars || []).filter(s => s.y < py + 20),  // only stars ahead or lateral
    px, py, 55
  );
  if (nearStar && !isUnderThreat(state, px, py, 60)) {
    return moveToward(px, py, nearStar.x, nearStar.y);
  }

  // Forward pressure: only kick in after turn 30 to avoid early oscillation
  const currentSection = state.sectionsReached ?? state.section ?? state.wave ?? 1;
  const enemyCount = (state.enemies || []).length;
  if (currentSection < 2 && turn > 30 && enemyCount < 3 && !state.bossActive && bullets.length < cfg.bulletHellThreshold / 2) {
    const forwardTarget = py - (state.canvasH ? state.canvasH * 0.10 : 40);
    const clampedTarget = Math.max(lane.yMin, forwardTarget);
    if (py > clampedTarget + 8) {
      return avoidRepeat('move_up', lastAction, sameActionStreak, turn);
    }
  }

  if (state.shieldPct < cfg.shieldSeekPct) {
    const shield = nearestPickup(state, 'shield');
    if (shield && Math.hypot(shield.x - state.playerX, shield.y - state.playerY) < cfg.shieldPickupRange) {
      return moveToward(state.playerX, state.playerY, shield.x, shield.y);
    }
  }

  if (state.weaponLevel < cfg.weaponSeekLevel) {
    const weapon = nearestPickup(state, 'weapon');
    if (weapon && Math.hypot(weapon.x - state.playerX, weapon.y - state.playerY) < weaponRange) {
      return moveToward(state.playerX, state.playerY, weapon.x, weapon.y);
    }
  }

  if (state.shieldPct < cfg.panicShieldPct) {
    const action = turn % 2 === 0 ? 'move_left' : 'move_right';
    return avoidRepeat(action, lastAction, sameActionStreak, turn);
  }

  // Default: seek upper-middle of screen where enemies spawn.
  // Bias toward anchorY rather than random cycling — keeps the player in kill lanes.
  const huntY = lane.anchorY - (state.canvasH ? state.canvasH * 0.08 : 30);
  if (Math.abs(py - huntY) > 15) {
    return avoidRepeat(py > huntY ? 'move_up' : 'move_down', lastAction, sameActionStreak, turn);
  }
  // At hunt depth — gentle lateral sweep to cover enemy spawn columns
  const action = turn % 4 < 2 ? 'move_left' : 'move_right';
  return avoidRepeat(action, lastAction, sameActionStreak, turn);
}
