// Server-side defence in depth for uploaded photos. The browser already re-encodes the
// photo through a canvas (which drops EXIF/GPS); here we verify it is a JPEG and strip
// every metadata segment again (APP1..APP15 = EXIF, XMP, ICC, IPTC..., and COM).

export function isJpeg(buf: Uint8Array): boolean {
  return buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

/** Returns a copy of the JPEG without APP1–APP15 and COM segments. Throws if malformed. */
export function stripJpegMetadata(buf: Uint8Array): Uint8Array {
  if (!isJpeg(buf)) throw new Error("not a jpeg");
  const out: Uint8Array[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error("bad marker");
    // skip fill bytes
    while (buf[i + 1] === 0xff) i++;
    const marker = buf[i + 1]!;
    if (marker === 0xd9) {
      out.push(buf.subarray(i, i + 2));
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      out.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 3 >= buf.length) throw new Error("truncated");
    const len = (buf[i + 2]! << 8) | buf[i + 3]!;
    if (len < 2 || i + 2 + len > buf.length) throw new Error("bad segment length");
    const end = i + 2 + len;
    const isMeta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (marker === 0xda) {
      // start of scan: copy the rest (entropy-coded data up to EOI) unchanged
      out.push(buf.subarray(i));
      break;
    }
    if (!isMeta) out.push(buf.subarray(i, end));
    i = end;
  }
  const total = out.reduce((n, b) => n + b.length, 0);
  const result = new Uint8Array(total);
  let o = 0;
  for (const b of out) {
    result.set(b, o);
    o += b.length;
  }
  return result;
}

export function containsExif(buf: Uint8Array): boolean {
  for (let i = 2; i + 9 < buf.length; i++) {
    if (buf[i] === 0xff && buf[i + 1] === 0xe1 && buf[i + 4] === 0x45 && buf[i + 5] === 0x78 && buf[i + 6] === 0x69 && buf[i + 7] === 0x66) {
      return true; // FF E1 len "Exif"
    }
    if (buf[i] === 0xff && buf[i + 1] === 0xda) return false; // metadata never follows SOS
  }
  return false;
}
