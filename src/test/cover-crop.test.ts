import { expect, it } from "vitest";
import { centered, coverCrop, frame } from "@/lib/cover-crop";
it("starts centered and preserves a banner already matching the profile", () => {
  expect(coverCrop(frame, centered)).toMatchObject({ ...frame, left: 0, top: 0 });
  expect(coverCrop({ width: 900, height: 900 }, centered)).toMatchObject({ left: 0, top: -390 });
});
it("keeps every edge covered at extreme drag positions and zoom levels", () => {
  for (const image of [frame, { width: 4000, height: 400 }, { width: 300, height: 1200 }]) {
    for (const zoom of [0, 1, 2.5, 5])
      for (const offset of [-90000, 90000]) {
        const c = coverCrop(image, { zoom, x: offset, y: offset });
        expect(c.left).toBeLessThanOrEqual(0);
        expect(c.top).toBeLessThanOrEqual(0);
        expect(c.left + c.width).toBeGreaterThanOrEqual(frame.width);
        expect(c.top + c.height).toBeGreaterThanOrEqual(frame.height);
        expect(c.width / c.height).toBeCloseTo(image.width / image.height);
        expect(c.zoom).toBe(Math.min(4, Math.max(1, zoom)));
      }
  }
});
