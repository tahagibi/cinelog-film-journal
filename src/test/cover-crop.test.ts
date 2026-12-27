import { expect, it } from "vitest";
import { centered, pictureCrop, coverFrame as frame, avatarFrame } from "@/lib/cover-crop";
it("starts centered and preserves a banner already matching the profile", () => {
  expect(pictureCrop(frame, centered)).toMatchObject({ ...frame, left: 0, top: 0 });
  expect(pictureCrop({ width: 900, height: 900 }, centered)).toMatchObject({ left: 0, top: -580 });
});
it("keeps every edge covered at extreme drag positions and zoom levels", () => {
  for (const image of [frame, { width: 4000, height: 400 }, { width: 300, height: 1200 }]) {
    for (const zoom of [0, 1, 2.5, 5])
      for (const offset of [-90000, 90000]) {
        const c = pictureCrop(image, { zoom, x: offset, y: offset });
        expect(c.left).toBeLessThanOrEqual(0);
        expect(c.top).toBeLessThanOrEqual(0);
        expect(c.left + c.width).toBeGreaterThanOrEqual(frame.width);
        expect(c.top + c.height).toBeGreaterThanOrEqual(frame.height);
        expect(c.width / c.height).toBeCloseTo(image.width / image.height);
        expect(c.zoom).toBe(Math.min(4, Math.max(1, zoom)));
      }
  }
});

it("fits the avatar circle and allows moving a landscape photo to either edge", () => {
  const img = { width: 900, height: 300 };
  expect(pictureCrop(img, centered, avatarFrame)).toMatchObject({
    left: -160,
    top: 0,
    width: 480,
    height: 160,
  });
  expect(pictureCrop(img, { ...centered, x: 1000 }, avatarFrame).left).toBe(0);
  expect(pictureCrop(img, { ...centered, x: -1000 }, avatarFrame).left).toBe(-320);
  expect(pictureCrop(img, { ...centered, zoom: 2 }, avatarFrame).top).toBe(-80);
});

it("matches the compact profile and lets old covers move within it", () => {
  expect((980 * frame.height) / frame.width).toBeCloseTo(144, 0);
  const old = { width: 1080, height: 300 };
  const crop = pictureCrop(old, { ...centered, y: 500 });
  expect(crop.top).toBe(0);
  expect(crop.height).toBeGreaterThan(frame.height);
});
