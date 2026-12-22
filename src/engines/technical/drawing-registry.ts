import type { TechnicalDrawingPoint, TechnicalDrawingType } from "@/types";

export interface TechnicalDrawingDefinition {
  id: TechnicalDrawingType;
  label: string;
  anchors: 1 | 2 | 3;
  description: string;
  supportsText: boolean;
}

export const TECHNICAL_DRAWING_REGISTRY: readonly TechnicalDrawingDefinition[] = [
  { id: "horizontal", label: "Horizontal line", anchors: 1, description: "Price level across the chart.", supportsText: false },
  { id: "trend", label: "Trend line", anchors: 2, description: "Line between two time-price anchors.", supportsText: false },
  { id: "horizontal-ray", label: "Horizontal ray", anchors: 1, description: "Price level extending right from its anchor.", supportsText: false },
  { id: "vertical", label: "Vertical line", anchors: 1, description: "Timestamp marker for an event or reference date.", supportsText: false },
  { id: "rectangle", label: "Rectangle / zone", anchors: 2, description: "Two-corner support, resistance or consolidation zone.", supportsText: false },
  { id: "fib-retracement", label: "Fibonacci retracement", anchors: 2, description: "Canonical retracement ratios between two anchors.", supportsText: false },
  { id: "fib-extension", label: "Fibonacci extension", anchors: 3, description: "Impulse A–B projected from C.", supportsText: false },
  { id: "text", label: "Text note", anchors: 1, description: "Sanitized local research annotation.", supportsText: true },
  { id: "anchored-vwap", label: "Anchored VWAP", anchors: 1, description: "Cumulative bar-based VWAP from a selected timestamp.", supportsText: false },
  { id: "ray", label: "Ray", anchors: 2, description: "Trend line extended beyond its second anchor to the latest bar.", supportsText: false },
  { id: "parallel-channel", label: "Parallel channel", anchors: 3, description: "Two parallel trend lines: anchors 1-2 set direction, anchor 3 sets width.", supportsText: false },
  { id: "pitchfork", label: "Pitchfork", anchors: 3, description: "Median line from anchor 1 through the midpoint of anchors 2-3, with parallels through both.", supportsText: false },
] as const;

export function drawingDefinition(type: TechnicalDrawingType) {
  return TECHNICAL_DRAWING_REGISTRY.find((definition) => definition.id === type) ?? null;
}

export function rectangleDrawingSegments(anchorA: TechnicalDrawingPoint, anchorB: TechnicalDrawingPoint): TechnicalDrawingPoint[][] {
  const topRight = { timestamp: anchorB.timestamp, price: anchorA.price };
  const bottomLeft = { timestamp: anchorA.timestamp, price: anchorB.price };
  return [
    [anchorA, topRight],
    [topRight, anchorB],
    [anchorB, bottomLeft],
    [bottomLeft, anchorA],
  ];
}

export function horizontalRayDrawingSegment(anchor: TechnicalDrawingPoint, datasetEndTimestamp: string): TechnicalDrawingPoint[] {
  const anchorTime = Date.parse(anchor.timestamp);
  const datasetEnd = Date.parse(datasetEndTimestamp);
  const end = Number.isFinite(datasetEnd) ? Math.max(datasetEnd, anchorTime + 1_000) : anchorTime + 1_000;
  return [anchor, { timestamp: new Date(end).toISOString(), price: anchor.price }];
}

function priceAtTime(a: TechnicalDrawingPoint, b: TechnicalDrawingPoint, timestamp: string): number {
  const span = Date.parse(b.timestamp) - Date.parse(a.timestamp);
  if (!span) return b.price;
  return a.price + (b.price - a.price) * ((Date.parse(timestamp) - Date.parse(a.timestamp)) / span);
}

export function rayDrawingSegment(a: TechnicalDrawingPoint, b: TechnicalDrawingPoint, datasetEndTimestamp: string): TechnicalDrawingPoint[] {
  const end = Math.max(Date.parse(datasetEndTimestamp), Date.parse(b.timestamp));
  const endTimestamp = new Date(end).toISOString();
  return [a, { timestamp: endTimestamp, price: priceAtTime(a, b, endTimestamp) }];
}

export function parallelChannelSegments(a: TechnicalDrawingPoint, b: TechnicalDrawingPoint, c: TechnicalDrawingPoint): TechnicalDrawingPoint[][] {
  const offset = c.price - priceAtTime(a, b, c.timestamp);
  return [[a, b], [{ timestamp: a.timestamp, price: a.price + offset }, { timestamp: b.timestamp, price: b.price + offset }]];
}

export function pitchforkSegments(a: TechnicalDrawingPoint, b: TechnicalDrawingPoint, c: TechnicalDrawingPoint): TechnicalDrawingPoint[][] {
  const midTime = new Date((Date.parse(b.timestamp) + Date.parse(c.timestamp)) / 2).toISOString();
  const mid = { timestamp: midTime, price: (b.price + c.price) / 2 };
  const span = Date.parse(mid.timestamp) - Date.parse(a.timestamp);
  const slope = span ? (mid.price - a.price) / span : 0;
  const parallel = (p: TechnicalDrawingPoint): TechnicalDrawingPoint[] => {
    const start = { timestamp: a.timestamp, price: p.price - slope * (Date.parse(p.timestamp) - Date.parse(a.timestamp)) };
    const end = { timestamp: mid.timestamp, price: p.price + slope * (Date.parse(mid.timestamp) - Date.parse(p.timestamp)) };
    return [start, end];
  };
  return [[a, mid], parallel(b), parallel(c)];
}
