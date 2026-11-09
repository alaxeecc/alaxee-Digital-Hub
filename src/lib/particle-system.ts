/**
 * Lightweight particle system using pure Canvas 2D API
 * No external dependencies. Target: <2KB gzipped
 */

type Vector2 = { x: number; y: number };

interface Particle {
  pos: Vector2;
  vel: Vector2;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  decay?: number;
}

interface ParticleSystemOptions {
  particleCount?: number;
  backgroundColor?: string;
  particleColors?: string[];
  gravity?: number;
  friction?: number;
}

export class ParticleSystem {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private animationFrameId: number | null = null;
  private width: number = 0;
  private height: number = 0;

  private readonly options: Required<ParticleSystemOptions>;

  constructor(canvas: HTMLCanvasElement, options: ParticleSystemOptions = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.options = {
      particleCount: 100,
      backgroundColor: 'transparent',
      particleColors: ['#FFD700', '#FFA500', '#FF6347', '#40E0D0', '#00BFFF'],
      gravity: 0,
      friction: 0.98,
      ...options,
    };

    this.resize(canvas.width, canvas.height);
    this.initParticles();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
  }

  initParticles(): void {
    this.particles = [];
    const { particleCount, particleColors } = this.options;

    for (let i = 0; i < particleCount; i++) {
      this.particles.push(this.createParticle());
    }
  }

  createParticle(p?: Partial<Particle>): Particle {
    const { particleColors, gravity } = this.options;
    const x = Math.random() * this.width;
    const y = Math.random() * this.height;
    const size = Math.random() * 3 + 1;
    const speed = Math.random() * 1 + 0.5;
    const angle = Math.random() * Math.PI * 2;
    const vel = {
      x: Math.cos(angle) * speed,
      y: Math.sin(angle) * speed + gravity,
    };
    const maxLife = Math.random() * 100 + 50;
    const color = particleColors[Math.floor(Math.random() * particleColors.length)];

    return {
      pos: { x, y },
      vel: p?.vel || vel,
      size: p?.size || size,
      life: maxLife,
      maxLife,
      color: p?.color || color,
      decay: Math.random() * 0.5 + 0.5,
      ...p,
    };
  }

  spawnParticle(x: number, y: number, extra: Partial<Particle> = {}): void {
    const particle = this.createParticle({
      pos: { x, y },
      ...extra,
    });
    this.particles.push(particle);
  }

  update(): void {
    const { friction, gravity } = this.options;

    // Update existing particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];

      p.life -= p.decay || 1;
      p.vel.x *= friction;
      p.vel.y += gravity;
      p.pos.x += p.vel.x;
      p.pos.y += p.vel.y;

      // Reset if out of bounds or dead
      if (p.life <= 0 || p.pos.x < 0 || p.pos.x > this.width || p.pos.y < 0 || p.pos.y > this.height) {
        this.particles.splice(i, 1);
        this.particles.push(this.createParticle());
      }
    }

    // Maintain particle count (in case of high decay)
    while (this.particles.length < this.options.particleCount) {
      this.particles.push(this.createParticle());
    }
  }

  draw(): void {
    const ctx = this.ctx;
    const { backgroundColor, particleColors } = this.options;

    // Clear canvas
    ctx.clearRect(0, 0, this.width, this.height);

    if (backgroundColor !== 'transparent') {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Draw particles
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;

      // Draw particle with glow effect
      ctx.shadowBlur = p.size * 2;
      ctx.shadowColor = p.color;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  render(): void {
    this.update();
    this.draw();
    this.animationFrameId = requestAnimationFrame(() => this.render());
  }

  start(): void {
    if (this.animationFrameId === null) {
      this.render();
    }
  }

  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  // Pointer interaction: ripple effect
  ripple(x: number, y: number, radius: number = 50, count: number = 20): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = Math.random() * 3 + 1;
      this.spawnParticle(x, y, {
        vel: {
          x: Math.cos(angle) * speed,
          y: Math.sin(angle) * speed,
        },
        size: Math.random() * 4 + 2,
        life: 40,
        decay: 0.8,
      });
    }
  }

  // Cleanup
  destroy(): void {
    this.stop();
    this.particles = [];
  }
}
