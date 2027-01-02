/** 写真のカテゴリ（充実度の仕様 v2）。アップロードした写真ごとに選ぶ。写真が足りなくても掲載できる。 */
export const PHOTO_GUIDE: { label: string; hint: string; building?: boolean; target: number }[] = [
  { label: "外観", hint: "建物や土地の全体。1枚目にすると一覧で目立ちます", target: 2 },
  { label: "リビング・居室", hint: "", building: true, target: 2 },
  { label: "キッチン", hint: "", building: true, target: 1 },
  { label: "浴室", hint: "", building: true, target: 1 },
  { label: "洗面所", hint: "", building: true, target: 1 },
  { label: "トイレ", hint: "", building: true, target: 1 },
  { label: "その他の室内", hint: "玄関・廊下・収納など", building: true, target: 2 },
  { label: "損傷・劣化箇所", hint: "正直に載せると、あとのトラブルを防げます", building: true, target: 1 },
  { label: "庭・駐車場・外構", hint: "", target: 1 },
  { label: "間取り図", hint: "手書きの写真でも大丈夫です", building: true, target: 1 },
];
export const PHOTO_LABELS = [...PHOTO_GUIDE.map((item) => item.label), "周辺の様子", "その他"];
/** 以前の撮影場所の名前を、今のカテゴリに読み替える。 */
export const LEGACY_PHOTO_LABELS: Record<string, string> = {
  玄関: "その他の室内", リビング: "リビング・居室", 各部屋: "リビング・居室", 浴室・洗面所: "浴室", 庭: "庭・駐車場・外構", 駐車場: "庭・駐車場・外構",
  "屋根・外壁": "外観", 傷んでいる所: "損傷・劣化箇所", "資料（図面・書類）": "その他",
};
export const photoLabelOf = (label: string) => LEGACY_PHOTO_LABELS[label] || label;
