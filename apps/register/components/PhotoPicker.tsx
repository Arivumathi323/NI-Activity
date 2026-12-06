"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Camera, ImageUp, RefreshCw, ShieldCheck } from "lucide-react";
import { useLang } from "@/lib/lang";
import { clampOffset, cropFromView, decodeImage, exportCrop } from "@/lib/image";

export type Photo = { blob: Blob; url: string };

const VIEW = 280; // crop viewport in CSS px

export function PhotoPicker({ value, onChange, error }: { value: Photo | null; onChange: (p: Photo | null) => void; error?: string }) {
  const { t } = useLang();
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setReadError(null);
    try {
      const bmp = await decodeImage(file);
      const scale = VIEW / Math.min(bmp.width, bmp.height);
      setBitmap(bmp);
      setZoom(1);
      setOffset({ x: (VIEW - bmp.width * scale) / 2, y: (VIEW - bmp.height * scale) / 2 });
      // Preview straight from the bitmap so the original file (with EXIF) is never shown/kept.
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")?.drawImage(bmp, 0, 0);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
      if (!blob) throw new Error("preview");
      setSrcUrl(URL.createObjectURL(blob));
    } catch {
      setReadError("err.photo_read");
    }
  }

  function setZoomKeepCentre(z: number) {
    if (!bitmap) return;
    const s0 = VIEW / Math.min(bitmap.width, bitmap.height);
    const cx = (VIEW / 2 - offset.x) / (s0 * zoom);
    const cy = (VIEW / 2 - offset.y) / (s0 * zoom);
    const next = { x: VIEW / 2 - cx * s0 * z, y: VIEW / 2 - cy * s0 * z };
    setZoom(z);
    setOffset(clampOffset(bitmap, VIEW, z, next));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !bitmap) return;
    const d = drag.current;
    setOffset(clampOffset(bitmap, VIEW, zoom, { x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }));
  }
  function onPointerUp() {
    drag.current = null;
  }

  async function confirm() {
    if (!bitmap) return;
    setBusy(true);
    try {
      const blob = await exportCrop(bitmap, cropFromView(bitmap, VIEW, zoom, offset));
      if (value) URL.revokeObjectURL(value.url);
      onChange({ blob, url: URL.createObjectURL(blob) });
      cancel();
    } catch {
      setReadError("err.photo_read");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    bitmap?.close();
    setBitmap(null);
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    setSrcUrl(null);
    if (galleryRef.current) galleryRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  }

  const scale = bitmap ? (VIEW / Math.min(bitmap.width, bitmap.height)) * zoom : 1;

  return (
    <div>
      <p className="font-semibold text-herb-900">{t("photo.title")}</p>
      <p className="mt-1 text-sm text-herb-800/80">{t("photo.help")}</p>

      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={cameraRef} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} />

      {bitmap && srcUrl ? (
        <div className="mt-4 rounded-2xl border border-herb-200 bg-white p-4">
          <p className="mb-3 text-sm text-herb-800">{t("photo.crop")}</p>
          <div
            className="relative mx-auto touch-none overflow-hidden rounded-xl bg-herb-900"
            style={{ width: VIEW, height: VIEW, cursor: "grab" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={srcUrl}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
              style={{ width: bitmap.width * scale, height: bitmap.height * scale, transform: `translate(${offset.x}px, ${offset.y}px)` }}
            />
            <div className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-inset ring-gold" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[55%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-white/70" />
          </div>
          <label className="mx-auto mt-4 flex max-w-[280px] items-center gap-3 text-sm text-herb-800">
            {t("photo.zoom")}
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoomKeepCentre(Number(e.target.value))}
              className="w-full accent-herb-600"
            />
          </label>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={cancel} className="h-12 flex-1 rounded-xl border border-herb-200 font-medium text-herb-800">
              {t("photo.cancel")}
            </button>
            <button type="button" onClick={confirm} disabled={busy} className="h-12 flex-[2] rounded-xl bg-herb-700 font-semibold text-white disabled:opacity-60">
              {busy ? t("photo.processing") : t("photo.use")}
            </button>
          </div>
        </div>
      ) : value ? (
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-herb-200 bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.url} alt="" className="h-28 w-28 rounded-xl object-cover ring-2 ring-gold-light" />
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="inline-flex h-12 items-center gap-2 rounded-xl border border-herb-300 px-4 font-medium text-herb-800"
          >
            <RefreshCw className="h-4 w-4" aria-hidden /> {t("photo.change")}
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-herb-300 bg-white p-3 text-center font-medium text-herb-800"
          >
            <ImageUp className="h-7 w-7 text-herb-600" aria-hidden /> {t("photo.gallery")}
          </button>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-herb-300 bg-white p-3 text-center font-medium text-herb-800"
          >
            <Camera className="h-7 w-7 text-herb-600" aria-hidden /> {t("photo.camera")}
          </button>
        </div>
      )}

      {(readError || error) && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700">
          {t(readError ?? error ?? "")}
        </p>
      )}
      <p className="mt-3 flex items-start gap-2 text-xs text-herb-800/80">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-herb-600" aria-hidden />
        {t("photo.private")}
      </p>
    </div>
  );
}
