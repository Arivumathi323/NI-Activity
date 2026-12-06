// Client-side photo processing: decode -> square crop -> 600x600 -> JPEG.
// Drawing into a canvas and re-encoding keeps only pixels, so EXIF (including GPS
// location), XMP and every other metadata block is dropped. The server strips again.

import { PHOTO_SIZE_PX } from "@nis-activity/shared";

export type Crop = { sx: number; sy: number; size: number };

export async function decodeImage(file: Blob): Promise<ImageBitmap> {
  // imageOrientation "from-image" applies the EXIF rotation once, so portraits stay upright.
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

/** Viewport math shared by the cropper UI and the export. */
export function cropFromView(
  img: { width: number; height: number },
  view: number,
  zoom: number,
  offset: { x: number; y: number },
): Crop {
  const scale = (view / Math.min(img.width, img.height)) * zoom;
  return { sx: -offset.x / scale, sy: -offset.y / scale, size: view / scale };
}

export function clampOffset(img: { width: number; height: number }, view: number, zoom: number, o: { x: number; y: number }) {
  const scale = (view / Math.min(img.width, img.height)) * zoom;
  const w = img.width * scale;
  const h = img.height * scale;
  return { x: Math.min(0, Math.max(view - w, o.x)), y: Math.min(0, Math.max(view - h, o.y)) };
}

export async function exportCrop(bitmap: ImageBitmap, crop: Crop): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE_PX;
  canvas.height = PHOTO_SIZE_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, crop.sx, crop.sy, crop.size, crop.size, 0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX);

  // Target < 200 KB: step quality down if needed.
  for (const q of [0.8, 0.7, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
    if (blob && (blob.size < 200 * 1024 || q === 0.5)) return blob;
  }
  throw new Error("encode failed");
}
