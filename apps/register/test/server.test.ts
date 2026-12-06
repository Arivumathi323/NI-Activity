import { test } from "node:test";
import assert from "node:assert/strict";
import { containsExif, isJpeg, stripJpegMetadata } from "../lib/server/jpeg.ts";
import { _resetRateLimit, rateLimit } from "../lib/server/rateLimit.ts";

const enc = (s: string) => Array.from(new TextEncoder().encode(s));
function segment(marker: number, payload: number[]) {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...payload];
}

// A minimal JPEG-shaped buffer: SOI, APP0 JFIF, APP1 Exif with GPS, COM, DQT, SOS+data, EOI.
const withExif = new Uint8Array([
  0xff, 0xd8,
  ...segment(0xe0, [...enc("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
  ...segment(0xe1, [...enc("Exif"), 0, 0, ...enc("GPSLatitude 13.0827 GPSLongitude 80.2707")]),
  ...segment(0xfe, enc("camera comment")),
  ...segment(0xdb, new Array(65).fill(1)),
  ...segment(0xda, [1, 1, 0, 0, 63, 0]),
  0x12, 0x34, 0xff, 0x00, 0x56,
  0xff, 0xd9,
]);

test("strips EXIF/GPS and comments, keeps image data", () => {
  assert.ok(isJpeg(withExif));
  assert.ok(containsExif(withExif));
  const out = stripJpegMetadata(withExif);
  const text = new TextDecoder("latin1").decode(out);
  assert.ok(!containsExif(out));
  assert.ok(!text.includes("GPS"));
  assert.ok(!text.includes("Exif"));
  assert.ok(!text.includes("camera comment"));
  assert.ok(text.includes("JFIF"));
  assert.deepEqual(Array.from(out.slice(-7)), [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
});

test("rejects non-JPEG and malformed input", () => {
  assert.ok(!isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47])));
  assert.throws(() => stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0])));
  assert.throws(() => stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff])));
});

test("rate limit: 5 per IP per 10 minutes", () => {
  _resetRateLimit();
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) assert.ok(rateLimit("1.2.3.4", 5, t0 + i).ok);
  assert.equal(rateLimit("1.2.3.4", 5, t0 + 10).ok, false);
  assert.ok(rateLimit("5.6.7.8", 5, t0 + 10).ok, "other IPs unaffected");
  assert.ok(rateLimit("1.2.3.4", 5, t0 + 10 * 60 * 1000 + 1).ok, "window slides");
});
