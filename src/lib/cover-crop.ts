export const avatarFrame = { width: 160, height: 160 };
export const coverFrame = { width: 1360, height: 200 };
export const coverRatio = coverFrame.width / coverFrame.height;
export const centered = { x: 0, y: 0, zoom: 1 };

// Offsets use output pixels, independent of the CSS width of the preview.
export function pictureCrop(
  image: { width: number; height: number },
  position: typeof centered,
  frame = coverFrame,
) {
  const zoom = Math.min(4, Math.max(1, position.zoom));
  const scale = Math.max(frame.width / image.width, frame.height / image.height) * zoom;
  const width = image.width * scale,
    height = image.height * scale;
  const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n));
  const x = limit(position.x, Math.max(0, (width - frame.width) / 2));
  const y = limit(position.y, Math.max(0, (height - frame.height) / 2));
  return {
    x,
    y,
    zoom,
    width,
    height,
    left: (frame.width - width) / 2 + x,
    top: (frame.height - height) / 2 + y,
  };
}
