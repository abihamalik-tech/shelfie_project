import type { BoundingBox, CountingLine, Point2D } from '../types/shopwatch';

export function pointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cross(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: Point2D, b: Point2D, p: Point2D): boolean {
  return (
    Math.min(a.x, b.x) - 1e-6 <= p.x &&
    p.x <= Math.max(a.x, b.x) + 1e-6 &&
    Math.min(a.y, b.y) - 1e-6 <= p.y &&
    p.y <= Math.max(a.y, b.y) + 1e-6
  );
}

export function segmentsIntersect(p1: Point2D, p2: Point2D, q1: Point2D, q2: Point2D): boolean {
  const d1 = cross(q1, q2, p1);
  const d2 = cross(q1, q2, p2);
  const d3 = cross(p1, p2, q1);
  const d4 = cross(p1, p2, q2);

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (Math.abs(d1) < 1e-6 && onSegment(q1, q2, p1)) return true;
  if (Math.abs(d2) < 1e-6 && onSegment(q1, q2, p2)) return true;
  if (Math.abs(d3) < 1e-6 && onSegment(p1, p2, q1)) return true;
  if (Math.abs(d4) < 1e-6 && onSegment(p1, p2, q2)) return true;
  return false;
}

/**
 * Determines if movement from prev -> curr crossed the configured counting line,
 * returning 'entry', 'exit', or null.
 */
export function detectLineCrossing(
  prev: Point2D,
  curr: Point2D,
  line: CountingLine
): 'entry' | 'exit' | null {
  const dx = curr.x - prev.x;
  const dy = curr.y - prev.y;
  if (dx * dx + dy * dy < 1e-7) return null;
  if (!segmentsIntersect(prev, curr, line.start, line.end)) return null;

  const sidePrev = cross(line.start, line.end, prev);
  const sideCurr = cross(line.start, line.end, curr);
  if (Math.abs(sideCurr - sidePrev) < 1e-6) return null;

  const movedPositive = sideCurr > sidePrev;
  if (line.entryDirection === 'positive') {
    return movedPositive ? 'entry' : 'exit';
  }
  return movedPositive ? 'exit' : 'entry';
}

export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);

  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const unionArea = a.w * a.h + b.w * b.h - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

export function distanceSq(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}
