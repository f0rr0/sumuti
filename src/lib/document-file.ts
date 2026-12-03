const hosted =
  process.env.NEXT_PUBLIC_HOSTED_DEMO === "1" ||
  Boolean(process.env.NEXT_PUBLIC_VERCEL_ENV);
export const maxPdfMb = hosted ? 4 : 24;
export const maxPhotoMb = hosted ? 4 : 12;
export const maxPdfBytes = maxPdfMb * 1024 * 1024;
const maxPhotoBytes = maxPhotoMb * 1024 * 1024;
export const scanWindow = 6;

export const photoTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];
export const photoAccept = [...photoTypes, ".heic", ".heif"].join(",");
export const documentAccept = ["application/pdf", ".pdf", photoAccept].join(
  ","
);

export function documentType(bytes: Uint8Array) {
  const ascii = (start: number, end: number) =>
    String.fromCodePoint(...bytes.subarray(start, end));
  if (ascii(0, 5) === "%PDF-") {
    return "application/pdf";
  }
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    return "image/jpeg";
  }
  if (
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (byte, index) => byte === bytes[index]
    )
  ) {
    return "image/png";
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 16 && ascii(4, 8) === "ftyp") {
    const size = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength
    ).getUint32(0);
    const brands = [ascii(8, 12)];
    for (
      let offset = 16;
      offset + 4 <= Math.min(size, bytes.length);
      offset += 4
    ) {
      brands.push(ascii(offset, offset + 4));
    }
    if (
      brands.some((brand) =>
        ["heic", "heix", "hevc", "hevx", "heif"].includes(brand)
      )
    ) {
      return "image/heic";
    }
  }
  return null;
}

export function sizeLimit(type: string) {
  return type === "application/pdf" ? maxPdfBytes : maxPhotoBytes;
}
