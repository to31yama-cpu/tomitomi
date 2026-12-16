/** 仕様書 v0.4「写真撮影ガイド」：撮っておくと伝わりやすい場所。写真が足りなくても掲載できる。 */
export const PHOTO_GUIDE: { label: string; hint: string; building?: boolean }[] = [
  { label: "外観", hint: "建物や土地の全体。1枚目にすると一覧で目立ちます" },
  { label: "玄関", hint: "", building: true },
  { label: "リビング", hint: "", building: true },
  { label: "キッチン", hint: "", building: true },
  { label: "浴室・洗面所", hint: "", building: true },
  { label: "トイレ", hint: "", building: true },
  { label: "各部屋", hint: "", building: true },
  { label: "庭", hint: "" },
  { label: "駐車場", hint: "" },
  { label: "屋根・外壁", hint: "", building: true },
  { label: "傷んでいる所", hint: "正直に載せると、あとのトラブルを防げます" },
  { label: "間取り図", hint: "手書きの写真でも大丈夫です", building: true },
  { label: "周辺の様子", hint: "道路・周りの家・景色など" },
];
export const PHOTO_LABELS = [...PHOTO_GUIDE.map((item) => item.label), "資料（図面・書類）", "その他"];
/** 以前の撮影場所の名前（読み替え用） */
export const LEGACY_PHOTO_LABELS: Record<string, string> = { 浴室: "浴室・洗面所" };
