import { describe, expect, it } from "vitest";
import { horizontalRayDrawingSegment, parallelChannelSegments, pitchforkSegments, rayDrawingSegment, rectangleDrawingSegments, TECHNICAL_DRAWING_REGISTRY } from "./drawing-registry";

const left = { timestamp: "2025-01-01T00:00:00.000Z", price: 100 };
const right = { timestamp: "2025-01-10T00:00:00.000Z", price: 120 };

describe("Technical V2 drawing geometry", () => {
  it("registers every supported V2 drawing with a deterministic anchor count", () => {
    expect(TECHNICAL_DRAWING_REGISTRY.map(({ id, anchors }) => [id, anchors])).toEqual([
      ["horizontal", 1], ["trend", 2], ["horizontal-ray", 1], ["vertical", 1], ["rectangle", 2],
      ["fib-retracement", 2], ["fib-extension", 3], ["text", 1], ["anchored-vwap", 1],
      ["ray", 2], ["parallel-channel", 3], ["pitchfork", 3],
    ]);
  });

  it("builds all four rectangle edges for normal and reverse anchor order", () => {
    const expectedCorners = new Set([`${left.timestamp}:100`, `${right.timestamp}:100`, `${right.timestamp}:120`, `${left.timestamp}:120`]);
    for (const segments of [rectangleDrawingSegments(left, right), rectangleDrawingSegments(right, left)]) {
      expect(segments).toHaveLength(4);
      expect(segments.every((segment) => segment.length === 2)).toBe(true);
      expect(new Set(segments.flat().map((point) => `${point.timestamp}:${point.price}`))).toEqual(expectedCorners);
    }
  });

  it("extends a horizontal ray only to the right of its anchor", () => {
    const normal = horizontalRayDrawingSegment(left, right.timestamp);
    expect(normal).toEqual([left, { timestamp: right.timestamp, price: left.price }]);
    const afterDataset = horizontalRayDrawingSegment(right, left.timestamp);
    expect(Date.parse(afterDataset[1].timestamp)).toBeGreaterThan(Date.parse(right.timestamp));
    expect(afterDataset[1].price).toBe(right.price);
  });

  it("extends a ray along its slope to the latest bar", () => {
    const end = "2025-01-19T00:00:00.000Z";
    expect(rayDrawingSegment(left, right, end)).toEqual([left, { timestamp: end, price: 140 }]);
  });

  it("offsets a parallel channel by the third anchor", () => {
    const third = { timestamp: right.timestamp, price: 130 };
    expect(parallelChannelSegments(left, right, third)).toEqual([
      [left, right],
      [{ timestamp: left.timestamp, price: 110 }, { timestamp: right.timestamp, price: 130 }],
    ]);
  });

  it("builds a pitchfork median through the midpoint with parallels", () => {
    const b = { timestamp: "2025-01-11T00:00:00.000Z", price: 110 };
    const c = { timestamp: "2025-01-11T00:00:00.000Z", price: 130 };
    const segments = pitchforkSegments(left, b, c);
    expect(segments).toHaveLength(3);
    expect(segments[0]).toEqual([left, { timestamp: b.timestamp, price: 120 }]);
    expect(segments[1][1].price).toBe(110);
    expect(segments[2][1].price).toBe(130);
  });
});
