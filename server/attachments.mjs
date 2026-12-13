// トークの添付ファイル：拡張子と中身（先頭のバイト列）の両方が一致する形式だけを受け付ける。
const TYPES = [
  { ext: ["jpg", "jpeg"], mime: "image/jpeg", image: true, extension: "jpg", test: (d) => d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff },
  { ext: ["png"], mime: "image/png", image: true, extension: "png", test: (d) => d.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { ext: ["webp"], mime: "image/webp", image: true, extension: "webp", test: (d) => d.toString("ascii", 0, 4) === "RIFF" && d.toString("ascii", 8, 12) === "WEBP" },
  { ext: ["pdf"], mime: "application/pdf", test: (d) => d.toString("ascii", 0, 5) === "%PDF-" },
  // Office の新しい形式（zip）。中身に [Content_Types].xml を含むことまで確認する
  { ext: ["xlsx"], mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", test: (d) => isOfficeZip(d, "xl/") },
  { ext: ["docx"], mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", test: (d) => isOfficeZip(d, "word/") },
  // Office の古い形式（OLE）
  { ext: ["xls"], mime: "application/vnd.ms-excel", test: isOle },
  { ext: ["doc"], mime: "application/msword", test: isOle },
];

function isOfficeZip(data, folder) {
  if (data.length < 4 || data.readUInt32LE(0) !== 0x04034b50) return false;
  const head = data.subarray(0, Math.min(data.length, 2 * 1024 * 1024)).toString("latin1");
  return head.includes("[Content_Types].xml") && head.includes(folder);
}
function isOle(data) { return data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])); }

/** 受け付ける形式なら { mime, image, extension }、そうでなければ null。 */
export function attachmentType(fileName, data) {
  const ext = String(fileName).toLowerCase().split(".").pop();
  const type = TYPES.find((entry) => entry.ext.includes(ext));
  return type && type.test(data) ? { mime: type.mime, image: Boolean(type.image), extension: type.extension || ext } : null;
}

/**
 * ウイルススキャン。この試作では外部のスキャンサービスにつないでいないため、マクロ付き Office の古い形式のうち
 * 明らかに怪しいもの（VBA プロジェクトを含む）だけを拒否する。本番では ClamAV やクラウドのスキャンを必ずつなぐ。
 */
export async function scanAttachment(data, type) {
  const sample = data.subarray(0, Math.min(data.length, 4 * 1024 * 1024)).toString("latin1");
  if (/vbaProject\.bin|_VBA_PROJECT/.test(sample)) return false;
  if (type.mime === "application/pdf" && /\/JavaScript|\/JS\s|\/Launch/.test(sample)) return false;
  return true;
}
