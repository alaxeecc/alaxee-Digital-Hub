/**
 * Smooth pointer trail generator using quadratic Bezier interpolation
 * No external dependencies. Lightweight: <1KB gzipped
 */

interface Point {
  x: number;
  y: number;
  timestamp: number;
  velocity?: number;
}

interface PathOptions {
  maxPoints?: number;
  smoothing?: number; // 0-1: lower = smoother, higher = more responsive
  trailColor?: string;
  trailWidth?: number;
}

export type PathGeneratorOptions = PathOptions;

export class PathGenerator {
  private points: Point[] = [];
  private options: Required<PathOptions>;

  constructor(options: PathOptions = {}) {
    this.options = {
      maxPoints: 6,
      smoothing: 0.3,
      trailColor: 'rgba(255, 215, 0, 0.8)',
      trailWidth: 2,
      ...options,
    };
  }

  addPoint(x: number, y: number): void {
    const now = Date.now();
    const lastPoint = this.points[this.points.length - 1];

    let velocity = 0;
    if (lastPoint) {
      const dx = x - lastPoint.x;
      const dy = y - lastPoint.y;
      const dt = now - lastPoint.timestamp;
      velocity = dt > 0 ? Math.sqrt(dx * dx + dy * dy) / dt : 0;
    }

    this.points.push({ x, y, timestamp: now, velocity });

    // Keep only the last N points
    if (this.points.length > this.options.maxPoints) {
      this.points.shift();
    }
  }

  getSmoothPath(): string {
    if (this.points.length < 2) {
      return '';
    }

    const pathPoints = this.interpolatePoints();
    return this.pointsToSvgPath(pathPoints);
  }

  // Interpolate points using quadratic Bezier curves
  private interpolatePoints(): Point[] {
    const { points, options } = this;
    if (points.length < 3) return points;
    const smoothing = options.smoothing;

    const result: Point[] = [];
    let current = points[0];
    result.push(current);

    for (let i = 0; i < points.length - 2; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const p2 = points[i + 2];

      // Quadratic Bezier control point
      const mid1 = this.midPoint(p0, p1);
      const mid2 = this.midPoint(p1, p2);
      const cp = this.lerp(mid1, mid2, smoothing);

      // Add intermediate points along the curve
      const segments = Math.max(2, Math.floor(this.distance(p0, p2) / 5));
      for (let j = 1; j < segments; j++) {
        const t = j / segments;
        const interpolated = this.quadraticBezier(t, p0, cp, p2);
        result.push(interpolated);
      }

      result.push(p1);
      current = p1;
    }

    // Add the last point
    result.push(points[points.length - 1]);

    return result;
  }

  // Convert points to SVG path string
  private pointsToSvgPath(points: Point[]): string {
    if (points.length < 2) return '';

    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}`;
    }

    return d;
  }

  // Calculate quadratic Bezier point
  private quadraticBezier(t: number, p0: Point, p1: Point, p2: Point): Point {
    const oneMinusT = 1 - t;
    const x =
      oneMinusT * oneMinusT * p0.x +
      2 * oneMinusT * t * p1.x +
      t * t * p2.x;
    const y =
      oneMinusT * oneMinusT * p0.y +
      2 * oneMinusT * t * p1.y +
      t * t * p2.y;

    return { x, y, timestamp: Date.now() };
  }

  // Calculate mid-point between two points
  private midPoint(p1: Point, p2: Point): Point {
    return {
      x: (p1.x + p2.x) / 2,
      y: (p1.y + p2.y) / 2,
      timestamp: (p1.timestamp + p2.timestamp) / 2,
    };
  }

  // Linear interpolation between two points
  private lerp(p1: Point, p2: Point, t: number): Point {
    return {
      x: p1.x + (p2.x - p1.x) * t,
      y: p1.y + (p2.y - p1.y) * t,
      timestamp: p1.timestamp + (p2.timestamp - p1.timestamp) * t,
    };
  }

  // Euclidean distance between two points
  private distance(p1: Point, p2: Point): number {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Clear all points
  clear(): void {
    this.points = [];
  }
}
