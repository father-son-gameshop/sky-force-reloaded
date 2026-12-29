const TYPES = {
  scout: {
    hp: 12,
    radius: 10,
    speed: 90,
    points: 100,
    color: '#fb923c',
    accent: '#fde047',
    dropChance: 0.12,
    dropType: 'weapon',
    fireRate: 0,
    label: 'SCOUT',
  },
  fighter: {
    hp: 28,
    radius: 15,
    speed: 70,
    points: 250,
    color: '#a855f7',
    accent: '#22d3ee',
    dropChance: 0.18,
    dropType: 'shield',
    fireRate: 0,
    label: 'FIGHTER',
  },
  tank: {
    hp: 55,
    radius: 22,
    speed: 28,
    points: 500,
    color: '#ef4444',
    accent: '#78716c',
    dropChance: 0.25,
    dropType: 'weapon',
    fireRate: 0,
    label: 'TANK',
    grounded: true,
  },
  diver: {
    hp: 16,
    radius: 11,
    speed: 115,
    points: 180,
    color: '#06b6d4',
    accent: '#a5f3fc',
    dropChance: 0.22,
    dropType: 'weapon',
    fireRate: 0,
    label: 'DIVER',
  },
  turret: {
    hp: 40,
    radius: 18,
    speed: 20,
    points: 320,
    color: '#64748b',
    accent: '#94a3b8',
    dropChance: 0.2,
    dropType: 'shield',
    fireRate: 0,
    label: 'TURRET',
    grounded: true,
  },
};

function isGroundUnit(enemy) {
  const t = TYPES[enemy.type];
  return !!(t?.grounded || enemy.type === 'turret' || enemy.type === 'tank');
}

function makeEnemy(typeKey, x, y, wave, opts = {}) {
  const t = TYPES[typeKey];
  const bal = window.ENEMY_BALANCE || {};
  if (!t) return null;
  let fireRate = t.fireRate;
  if (typeKey === 'fighter') fireRate = bal.fighterFireRate ?? 2.65;
  if (typeKey === 'tank') fireRate = bal.tankFireRate ?? 3.35;
  if (typeKey === 'turret') fireRate = bal.turretFireRate ?? 3.1;
  const enemy = {
    type: typeKey,
    x,
    y,
    hp: t.hp + wave * 4,
    maxHp: t.hp + wave * 4,
    radius: t.radius,
    speed: t.speed + wave * 3,
    points: t.points,
    color: t.color,
    accent: t.accent,
    label: t.label,
    dropChance: t.dropChance,
    dropType: t.dropType,
    fireRate,
    grounded: !!t.grounded,
    fireTimer: Math.random() * 2,
    sway: Math.random() * Math.PI * 2,
    vx: opts.vx || 0,
    alive: true,
    takeDamage(amount) {
      this.hp -= amount;
      if (this.hp <= 0) {
        this.alive = false;
        return true;
      }
      return false;
    },
  };
  if (opts.elite) {
    enemy.elite = true;
    enemy.hp = Math.round(enemy.hp * 1.85);
    enemy.maxHp = enemy.hp;
    enemy.points = Math.round(enemy.points * 1.6);
    enemy.dropChance = 1;
    enemy.color = '#fbbf24';
    enemy.accent = '#fef08a';
    enemy.label = `ELITE ${enemy.label}`;
  }
  return enemy;
}

// Draws an aircraft silhouette flying nose-down (+y = forward, toward the player).
// cfg: { wingSpan, wingSweep, noseLen, tailSpan, lineWidth, cockpit }
function drawPlane(ctx, e, cfg) {
  const r = e.radius;
  ctx.lineJoin = 'round';
  ctx.lineWidth = cfg.lineWidth || 1.5;

  // main wings — swept back from the body
  ctx.fillStyle = e.color;
  ctx.strokeStyle = e.accent;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.4);
  ctx.lineTo(r * cfg.wingSpan, r * cfg.wingSweep);
  ctx.lineTo(r * 0.22, -r * 0.2);
  ctx.lineTo(-r * 0.22, -r * 0.2);
  ctx.lineTo(-r * cfg.wingSpan, r * cfg.wingSweep);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // fuselage — long body from nose to tail
  ctx.beginPath();
  ctx.moveTo(0, r * cfg.noseLen);
  ctx.lineTo(r * 0.28, r * 0.1);
  ctx.lineTo(r * 0.22, -r * 0.95);
  ctx.lineTo(-r * 0.22, -r * 0.95);
  ctx.lineTo(-r * 0.28, r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // horizontal tailplane at the rear
  ctx.fillStyle = e.accent;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.5);
  ctx.lineTo(r * cfg.tailSpan, -r * 0.95);
  ctx.lineTo(-r * cfg.tailSpan, -r * 0.95);
  ctx.closePath();
  ctx.fill();

  // canopy / cockpit near the nose
  ctx.fillStyle = cfg.cockpit || '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.42, r * 0.18, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawScout(ctx, e) {
  drawPlane(ctx, e, { wingSpan: 1.2, wingSweep: -0.4, noseLen: 1.25, tailSpan: 0.5 });
}

function drawFighter(ctx, e) {
  drawPlane(ctx, e, { wingSpan: 1.35, wingSweep: -0.55, noseLen: 1.3, tailSpan: 0.6, lineWidth: 2, cockpit: '#22d3ee' });
  const r = e.radius;
  // glowing wingtip lights
  ctx.fillStyle = '#f0abfc';
  ctx.beginPath();
  ctx.arc(-r * 1.3, -r * 0.5, 2.5, 0, Math.PI * 2);
  ctx.arc(r * 1.3, -r * 0.5, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawDiver(ctx, e) {
  // sleek interceptor: tight, heavily-swept delta wings
  drawPlane(ctx, e, { wingSpan: 0.95, wingSweep: -0.7, noseLen: 1.35, tailSpan: 0.42, lineWidth: 2, cockpit: '#a5f3fc' });
}

function drawTank(ctx, e) {
  const w = e.radius * 1.1;
  const h = e.radius * 0.65;
  ctx.fillStyle = e.accent;
  ctx.fillRect(-w, -h * 0.2, w * 2, h * 1.4);
  ctx.fillStyle = e.color;
  ctx.fillRect(-w * 0.85, -h, w * 1.7, h * 1.2);
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w * 0.85, -h, w * 1.7, h * 1.2);
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(0, -h * 0.55, h * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-3, -h * 1.2, 6, h * 0.5);
}

function drawTurret(ctx, e) {
  const w = e.radius * 1.15;
  const h = e.radius * 0.55;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-w, -h * 0.15, w * 2, h * 1.1);
  ctx.fillStyle = e.color;
  ctx.fillRect(-w * 0.75, -h * 0.85, w * 1.5, h * 0.95);
  ctx.strokeStyle = e.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(-w * 0.75, -h * 0.85, w * 1.5, h * 0.95);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-4, -h * 1.35, 8, h * 0.55);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(0, -h * 1.15, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-w * 0.9, h * 0.35, w * 0.35, h * 0.35);
  ctx.fillRect(w * 0.55, h * 0.35, w * 0.35, h * 0.35);
}

class EnemyManager {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.list = [];
    this.spawnTimer = 0;
    this.spawnInterval = 1.2;
    this.spawnPaused = false;
  }

  setSpawnPaused(paused) {
    this.spawnPaused = paused;
  }

  spawn(type, x, y, wave, opts = {}) {
    const enemy = makeEnemy(type, x, y, wave, opts);
    if (!enemy) return null;
    if (opts.difficultyHpMult) {
      enemy.hp = Math.round(enemy.hp * opts.difficultyHpMult);
      enemy.maxHp = enemy.hp;
    } else if (opts.hpMult && opts.hpMult !== 1) {
      enemy.hp = Math.round(enemy.hp * opts.hpMult);
      enemy.maxHp = enemy.hp;
    }
    this.list.push(enemy);
    return enemy;
  }

  update(dt, wave, drift) {
    if (!this.spawnPaused) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnWave(wave);
        this.spawnTimer = Math.max(0.45, this.spawnInterval - wave * 0.05);
      }
    }

    for (const e of this.list) {
      if (!e.alive) continue;
      if (isGroundUnit(e)) {
        e.y += (e.speed * 0.35 + drift) * dt;
        e.x += Math.sin(e.sway + e.y * 0.006) * (e.type === 'tank' ? 14 : 9) * dt;
      } else {
        e.y += e.speed * dt + drift * dt;
        if (e.type === 'diver') {
          e.x += e.vx * dt;
        } else {
          e.x += Math.sin(e.sway + e.y * 0.02) * 30 * dt;
        }
      }
      e.fireTimer -= dt;
    }

    this.list = this.list.filter((e) => e.alive && e.y < this.h + 40);
  }

  _spawnGround(type, xNorm, wave, opts = {}) {
    const x = xNorm * this.w;
    const y = this.h * (0.62 + Math.random() * 0.1);
    this.list.push(makeEnemy(type, x, y, wave, opts));
  }

  _spawnWave(wave) {
    const pattern = Math.floor(Math.random() * 4);
    if (pattern === 0) {
      this._spawnGround('turret', 0.22, wave);
      this._spawnGround('turret', 0.78, wave);
    } else if (pattern === 1) {
      this._spawnGround('tank', 0.5, wave);
      this._spawnGround('turret', 0.35, wave);
      this._spawnGround('turret', 0.65, wave);
    } else if (pattern === 2) {
      const slots = [0.18, 0.42, 0.58, 0.82];
      slots.forEach((slot, i) => {
        this._spawnGround(i % 2 === 0 ? 'tank' : 'turret', slot, wave);
      });
    } else {
      this._spawnGround('tank', 0.28, wave);
      this._spawnGround('tank', 0.72, wave);
      this._spawnGround('turret', 0.5, wave);
    }

    if (wave >= 3 && wave % 4 === 0) {
      this._spawnGround('tank', 0.5, wave, { elite: true });
    }
  }

  tryFire(bulletPool, player, dt, wave = 1, bulletMult = 1) {
    const bal = window.ENEMY_BALANCE || {};
    let shots = 0;
    const maxShots = bal.maxShootersPerTick ?? 4;
    for (const e of this.list) {
      if (shots >= maxShots) break;
      if (!e.alive || e.fireRate <= 0 || e.fireTimer > 0) continue;
      if (bal.groundShootersOnly && !isGroundUnit(e)) continue;
      if (isGroundUnit(e)) {
        if (e.y < this.h * 0.42 || e.y > this.h * 0.9) continue;
      } else if (e.y < 40 || e.y > this.h * 0.65) continue;
      if (Math.random() < (bal.fireSkipChance ?? 0)) continue;
      e.fireTimer = e.fireRate;
      shots += 1;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      const speed = Math.min(
        bal.bulletSpeedCap ?? 205,
        ((bal.bulletSpeedBase ?? 165) + wave * (bal.bulletSpeedWave ?? 1.5)) * bulletMult,
      );
      const damage = 6 + Math.max(0, wave - 2);
      bulletPool.spawnEnemyBullet(e.x, e.y + e.radius, (dx / len) * speed, (dy / len) * speed, damage);
    }
  }

  prune() {
    this.list = this.list.filter((e) => e.alive);
  }

  draw(ctx, opts = {}) {
    const horizonY = opts.horizonY;
    for (const e of this.list) {
      if (!e.alive) continue;
      if (horizonY != null && isGroundUnit(e)) {
        ctx.save();
        const drop = Math.max(0, e.y - horizonY + 10);
        ctx.translate(e.x, horizonY + 6 + drop * 0.08);
        ctx.scale(1 + drop * 0.0012, 0.4);
        ctx.fillStyle = `rgba(15, 23, 42, ${Math.max(0.1, 0.32 - drop * 0.0004)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, e.radius + 4, e.radius * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(e.x, e.y);

      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.type === 'tank' ? 10 : 6;

      if (e.type === 'scout') drawScout(ctx, e);
      else if (e.type === 'fighter') drawFighter(ctx, e);
      else if (e.type === 'diver') drawDiver(ctx, e);
      else if (e.type === 'turret') drawTurret(ctx, e);
      else drawTank(ctx, e);

      ctx.shadowBlur = 0;
      if (e.elite) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      const hpPct = e.hp / e.maxHp;
      if (hpPct <= 0.5 && hpPct > 0.25) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 4, e.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hpPct <= 0.25) {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
        for (let sp = 0; sp < 3; sp += 1) {
          ctx.fillRect(-e.radius + sp * 6, -e.radius * 0.2, 2, 4);
        }
      }

      const barW = e.type === 'tank' ? 40 : e.type === 'turret' ? 36 : e.type === 'fighter' ? 32 : 24;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-barW / 2, -e.radius - 14, barW, 4);
      ctx.fillStyle = e.type === 'tank' ? '#f87171' : e.type === 'turret' ? '#94a3b8' : e.type === 'fighter' ? '#c084fc' : '#fdba74';
      ctx.fillRect(-barW / 2, -e.radius - 14, barW * hpPct, 4);

      if (e.type !== 'scout') {
        ctx.font = 'bold 7px Rajdhani, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.textAlign = 'center';
        ctx.fillText(e.label, 0, -e.radius - 18);
      }

      ctx.restore();
    }
  }
}
