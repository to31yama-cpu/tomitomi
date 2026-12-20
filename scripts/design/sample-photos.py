"""
架空サンプル物件の「イメージ画像（AI生成）」を、サイト用に整える。
使い方（Pillow が必要）：python3 scripts/design/sample-photos.py <画像パックを展開したフォルダ>
  → public/samples/photos/<名前>.webp（最大1200×900）と <名前>-480.webp（480×360）
すべて 4:3 にそろえる。正方形の画像は上下を切る（建物は屋根を残すよう、上を少なめに切る）。
割り当ては src/domain/sampleImages.ts。詳しくは docs/design/sample-images.md。
"""
import os, sys
from PIL import Image

SOURCES = {
    "house-1": "properties/mixed_set_01_01.jpg", "house-2": "properties/mixed_set_02_01.jpg", "house-3": "properties/mixed_set_03_01.jpg",
    "house-4": "properties/property_exterior_01.png", "house-5": "properties/property_exterior_02.png",
    "kominka-1": "properties/mixed_set_01_02.jpg", "kominka-2": "properties/mixed_set_02_02.jpg", "kominka-3": "properties/mixed_set_03_02.jpg",
    "kominka-4": "properties/traditional_house_01.png",
    "living-1": "interiors/living_room_01.png", "living-2": "interiors/mixed_set_01_03.jpg", "living-3": "interiors/mixed_set_02_03.jpg",
    "living-4": "interiors/mixed_set_03_03.jpg",
    "land-1": "lands/mixed_set_01_04.jpg", "land-2": "lands/mixed_set_02_04.jpg", "land-3": "lands/mixed_set_03_04.jpg", "land-4": "lands/vacant_land_01.png",
}

def main(pack: str) -> None:
    out = os.path.join(os.path.dirname(__file__), "..", "..", "public", "samples", "photos")
    os.makedirs(out, exist_ok=True)
    for key, rel in SOURCES.items():
        im = Image.open(os.path.join(pack, rel)).convert("RGB")
        w, h = im.size
        tw, th = (w, round(w * 3 / 4)) if w / h < 4 / 3 else (round(h * 4 / 3), h)
        left = (w - tw) // 2
        top = round((h - th) * (0.35 if key.startswith(("house", "kominka")) else 0.5))
        im = im.crop((left, top, left + tw, top + th))
        large = im.copy(); large.thumbnail((1200, 900), Image.LANCZOS)
        small = im.copy(); small.thumbnail((480, 360), Image.LANCZOS)
        large.save(os.path.join(out, key + ".webp"), "WEBP", quality=80, method=6)
        small.save(os.path.join(out, key + "-480.webp"), "WEBP", quality=76, method=6)
        print(key, large.size)

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "ouchi-sample-images")
