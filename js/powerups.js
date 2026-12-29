const COLORS = {
  weapon: '#c084fc',
  shield: '#34d399',
  life: '#fb923c',
};

class PowerUpManager {
  constructor() {
    this.list = [];
  }

  spawn(x, y, type) {
    this.list.push({
      x,
      y,
      type: type || 'weapon',
      radius: 16,
      active: true,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  update(dt, drift) {
    for (const p of this.list) {
      if (!p.active) continue;
      p.y += drift * dt;
      p.wobble += dt * 4;
      p.x += Math.sin(p.wobble) * 20 * dt;
    }
  }

  prune() {
    this.list = this.list.filter((p) => p.active);
  }

  draw(ctx) {
    for (const p of this.list) {
      if (!p.active) continue;
      const color = COLORS[p.type] || '#fff';
      const r = p.radius;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.lineJoin = 'round';

      // pulsing glow
      const pulse = 0.5 + Math.sin(p.wobble * 2) * 0.5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14 + pulse * 10;

      // rounded gem badge (rotated square)
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      const s = r * 0.95;
      const c = r * 0.3;
      ctx.beginPath();
      ctx.moveTo(-s + c, -s);
      ctx.arcTo(s, -s, s, s, c);
      ctx.arcTo(s, s, -s, s, c);
      ctx.arcTo(-s, s, -s, -s, c);
      ctx.arcTo(-s, -s, s, -s, c);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-Math.PI / 4);
      ctx.shadowBlur = 0;

      // upward chevrons — universal "upgrade" cue
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i += 1) {
        const oy = -r * 0.05 + i * r * 0.42;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, oy + r * 0.18);
        ctx.lineTo(0, oy - r * 0.18);
        ctx.lineTo(r * 0.42, oy + r * 0.18);
        ctx.stroke();
      }

      // small type icon below the chevrons
      ctx.fillStyle = color;
      ctx.font = 'bold 9px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = p.type === 'weapon' ? 'PWR' : p.type === 'shield' ? 'DEF' : 'HP';
      ctx.fillText(label, 0, r * 0.62);
      ctx.restore();
    }
  }
}
