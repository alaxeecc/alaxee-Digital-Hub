/**
 * Pointer Spotlight升级版：光路径 + 粒子拂动
 * 兼容原有CSS Pointer Spotlight，新增JS层交互特效
 */

import type { PathGenerator } from './path-generator';
import type { ParticleSystem } from './particle-system';

interface PointerTrailOptions {
  enabled?: boolean;
  trailColor?: string;
  trailWidth?: number;
  particleCount?: number;
  rippleRadius?: number;
}

export class PointerTrail {
  private container: HTMLElement;
  private svg: SVGElement | null = null;
  private pathGenerator: PathGenerator | null = null;
  private particleSystem: ParticleSystem | null = null;
  private animationFrameId: number | null = null;
  private lastX = 0;
  private lastY = 0;

  private readonly options: Required<PointerTrailOptions>;

  constructor(container: HTMLElement, options: PointerTrailOptions = {}) {
    this.container = container;
    this.options = {
      enabled: true,
      trailColor: 'rgba(255, 215, 0, 0.8)',
      trailWidth: 2,
      particleCount: 30,
      rippleRadius: 50,
      ...options,
    };

    this.init();
  }

  private init(): void {
    if (!this.options.enabled) return;

    // Create SVG path for trail
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'pointer-trail');
    this.svg.setAttribute('pointer-events', 'none');
    this.svg.setAttribute('style', 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; overflow: visible; z-index: 9999;');
    
    this.svg.innerHTML = `
      <defs>
        <filter id="pointer-trail-glow">
          <feGaussianBlur stdDeviation="2.5" result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      <path class="pointer-trail__path" d="" 
        stroke="${this.options.trailColor}" 
        stroke-width="${this.options.trailWidth}" 
        fill="none" 
        filter="url(#pointer-trail-glow)"/>
    `;

    document.body.appendChild(this.svg);

    // Initialize PathGenerator
    this.pathGenerator = new PathGenerator({
      maxPoints: 6,
      smoothing: 0.3,
      trailColor: this.options.trailColor,
      trailWidth: this.options.trailWidth,
    });

    // Initialize ParticleSystem (temporary, will be updated per pointer position)
    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '9998';
    document.body.appendChild(canvas);

    this.particleSystem = new ParticleSystem(canvas, {
      particleCount: this.options.particleCount,
      backgroundColor: 'transparent',
      particleColors: this.options.trailColor.split(',').map(c => c.trim().replace(/[rgba()]/g, '')),
      gravity: 0,
      friction: 0.95,
    });

    // Resize canvas
    this.resize();

    // Bind events
    window.addEventListener('resize', () => this.resize());
    this.container.addEventListener('pointerenter', (e) => this.handlePointerEnter(e));
    this.container.addEventListener('pointerleave', () => this.handlePointerLeave());
    this.container.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.container.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.container.addEventListener('pointerup', (e) => this.handlePointerUp(e));

    // Start animation
    this.particleSystem.start();
  }

  private resize(): void {
    if (this.particleSystem) {
      this.particleSystem.resize(window.innerWidth, window.innerHeight);
    }
  }

  private handlePointerEnter(e: PointerEvent): void {
    if (!this.options.enabled) return;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.options.enabled) return;

    const x = e.clientX;
    const y = e.clientY;

    // Update PathGenerator
    if (this.pathGenerator) {
      this.pathGenerator.addPoint(x, y);
      const path = this.pathGenerator.getSmoothPath();
      const pathElement = this.svg?.querySelector('.pointer-trail__path');
      if (pathElement && path) {
        pathElement.setAttribute('d', path);
      }
    }

    // Spawn particles on movement
    if (this.particleSystem) {
      const velocity = Math.abs(x - this.lastX) + Math.abs(y - this.lastY);
      if (velocity > 2) {
        this.particleSystem.spawnParticle(x, y, {
          size: Math.random() * 3 + 1,
          life: 30,
          decay: 0.8,
        });
      }
    }

    this.lastX = x;
    this.lastY = y;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.options.enabled) return;

    // Ripple effect on click
    if (this.particleSystem) {
      this.particleSystem.ripple(e.clientX, e.clientY, this.options.rippleRadius, 20);
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    // Optional: extra particle burst on release
  }

  private handlePointerLeave(): void {
    if (this.pathGenerator) {
      this.pathGenerator.clear();
    }
    const pathElement = this.svg?.querySelector('.pointer-trail__path');
    if (pathElement) {
      pathElement.setAttribute('d', '');
    }
  }

  destroy(): void {
    if (this.animationFrameId !== null) {
      window.cancelAnimationFrame(this.animationFrameId);
    }
    if (this.particleSystem) {
      this.particleSystem.stop();
      this.particleSystem.destroy();
    }
    if (this.svg) {
      document.body.removeChild(this.svg);
    }
    window.removeEventListener('resize', () => this.resize());
  }
}
