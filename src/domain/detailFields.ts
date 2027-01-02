export function detailCards() {
  return [
    { key: "category", label: "物件分類" },
    { key: "listingRole", label: "掲載者区分" },
    { key: "occupancy", label: "現況" },
    { key: "handover", label: "引渡し" },
    { key: "location", label: "所在地" },
    { key: "access", label: "交通" },
    { key: "floorPlan", label: "間取り" },
    { key: "landArea", label: "土地面積" },
    { key: "buildingArea", label: "建物面積" },
    { key: "rights", label: "権利" },
    { key: "structure", label: "構造" },
    { key: "builtYear", label: "築年" },
    { key: "zoning", label: "用途地域" },
    { key: "taxAmount", label: "税額（目安）" },
    { key: "selectionPriority", label: "条件で重視すること" },
    { key: "preferredUse", label: "希望する活用方法" },
    { key: "parking", label: "駐車場" },
    { key: "utilities", label: "設備" },
    { key: "repairs", label: "修繕の目安" },
    { key: "buildingState", label: "建物の状態" },
    { key: "gas", label: "ガス" },
    { key: "boundary", label: "境界確定状況" },
    { key: "leftovers", label: "残置物" },
    { key: "roofLeak", label: "雨漏り" },
    { key: "termite", label: "シロアリ被害" },
    { key: "rebuild", label: "再建築の可否" },
    { key: "inheritanceRegistration", label: "相続登記の状況" },
    { key: "registry", label: "登記情報" },
  ] as const;
}

export function mapLink(prefecture: string, municipality: string): string {
  const q = encodeURIComponent(prefecture + municipality);
  return "https://www.google.com/maps/search/?api=1&query=" + q;
}

