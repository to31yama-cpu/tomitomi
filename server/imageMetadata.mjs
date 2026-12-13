// アップロード写真から撮影場所（GPS）・撮影機器・コメントなどのメタデータを取り除く。
// スマートフォンの写真には自宅の位置情報が入っていることがあるため、保存前に必ず通します。
// 画像そのもの（画素データ）は変更しません。JPEG の向き情報（Orientation）だけは表示が崩れないよう残します。

// ---- JPEG ----
const APP0 = 0xe0, APP1 = 0xe1, APP2 = 0xe2, APP14 = 0xee, COM = 0xfe, SOS = 0xda;

/** EXIF(APP1) から Orientation の値（1〜8）を読む。無ければ 0。 */
function readOrientation(segment) {
  // segment: "Exif\0\0" + TIFF
  if (segment.length < 14 || segment.toString("ascii", 0, 6) !== "Exif\0\0") return 0;
  const tiff = segment.subarray(6);
  const little = tiff.toString("ascii", 0, 2) === "II";
  if (!little && tiff.toString("ascii", 0, 2) !== "MM") return 0;
  const u16 = (offset) => little ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset);
  const u32 = (offset) => little ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset);
  try {
    const ifd = u32(4);
    const count = u16(ifd);
    for (let i = 0; i < count; i += 1) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) { const value = u16(entry + 8); return value >= 1 && value <= 8 ? value : 0; }
    }
  } catch { /* malformed EXIF: treat as no orientation */ }
  return 0;
}

/** Orientation だけを持つ最小の EXIF(APP1) セグメントを作る。 */
function orientationSegment(orientation) {
  const body = Buffer.alloc(6 + 8 + 2 + 12 + 4);
  body.write("Exif\0\0", 0, "ascii");
  body.write("MM", 6, "ascii"); body.writeUInt16BE(42, 8); body.writeUInt32BE(8, 10);
  body.writeUInt16BE(1, 14);
  body.writeUInt16BE(0x0112, 16); body.writeUInt16BE(3, 18); body.writeUInt32BE(1, 20); body.writeUInt16BE(orientation, 24);
  body.writeUInt32BE(0, 28);
  const header = Buffer.from([0xff, APP1, 0, 0]); header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
}

function stripJpeg(data) {
  const out = [data.subarray(0, 2)]; // SOI
  let offset = 2;
  let orientation = 0;
  let insertAt = 1;
  while (offset + 4 <= data.length) {
    if (data[offset] !== 0xff) throw new Error("bad marker");
    const marker = data[offset + 1];
    if (marker === 0xff) { offset += 1; continue; } // fill byte
    if (marker === SOS) { out.push(data.subarray(offset)); break; } // 以降は画素データ
    if (marker >= 0xd0 && marker <= 0xd7) { out.push(data.subarray(offset, offset + 2)); offset += 2; continue; }
    const length = data.readUInt16BE(offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > data.length) throw new Error("bad segment length");
    const segment = data.subarray(offset, end);
    const isAppOrComment = (marker >= APP0 && marker <= 0xef) || marker === COM;
    // 残す：APP0(JFIF)・APP2(色プロファイル)・APP14(Adobe色変換)。捨てる：EXIF/XMP(APP1)・その他APP・コメント。
    if (marker === APP1 && !orientation) orientation = readOrientation(segment.subarray(4));
    if (!isAppOrComment || marker === APP0 || marker === APP2 || marker === APP14) {
      out.push(segment);
      if (marker === APP0) insertAt = out.length;
    }
    offset = end;
  }
  if (orientation > 1) out.splice(insertAt, 0, orientationSegment(orientation));
  return Buffer.concat(out);
}

// ---- PNG ----
const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(data) {
  const out = [data.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("ascii", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (end > data.length) throw new Error("bad chunk length");
    if (!PNG_DROP.has(type)) out.push(data.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(out);
}

// ---- WebP ----
function stripWebp(data) {
  const chunks = [];
  let offset = 12;
  while (offset + 8 <= data.length) {
    const type = data.toString("ascii", offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const end = offset + 8 + size + (size % 2);
    if (offset + 8 + size > data.length) throw new Error("bad chunk length");
    if (type !== "EXIF" && type !== "XMP ") chunks.push(Buffer.from(data.subarray(offset, Math.min(end, data.length))));
    offset = end;
  }
  for (const chunk of chunks) {
    // VP8X の「EXIFあり」「XMPあり」フラグを下ろす
    if (chunk.toString("ascii", 0, 4) === "VP8X") chunk[8] &= ~(0x08 | 0x04);
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii"); header.writeUInt32LE(body.length + 4, 4); header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}

/** 画像形式（拡張子）に応じてメタデータを除去する。壊れた画像は受け付けない。 */
export function stripImageMetadata(data, extension) {
  if (extension === "jpg") return stripJpeg(data);
  if (extension === "png") return stripPng(data);
  if (extension === "webp") return stripWebp(data);
  return data;
}
