# おうち掲示板のロゴ

`source/` はいただいたロゴ仕様の原画像（無加工）。サイトで使うのは、それをなぞったベクター（SVG）。

| ファイル | 用途 |
|---|---|
| `public/logo/ouchi-mark.svg` | ロゴマーク単体（透明背景・深緑）。ヘッダー（明るいテーマ） |
| `public/logo/ouchi-mark-white.svg` | 白抜きのマーク（深緑の上に置くとき） |
| `public/logo/ouchi-app-icon.svg`・`-1024.png` | アプリアイコン（深緑のタイル・白い家）。ヘッダー（暗いテーマ）・フッター |
| `public/logo/icon-192.png`・`icon-512.png` | ホーム画面に追加したときのアイコン（site.webmanifest） |
| `public/apple-touch-icon.png` | iPhone のホーム画面用（180×180） |
| `public/favicon.svg`・`favicon-32.png` | ファビコン（白いタイル・深緑の家） |

作り直すとき：`node scripts/design/logo.mjs`（SVG）→ PNG は SVG から書き出す。

## 決まりごと（ロゴ仕様より）
- 色：メイン `#0B6B43`（深緑）、アクセント `#FF8A00`（オレンジ）、背景 `#FFFFFF`。CSS では `--c-brand`・`--c-brand-spark`
- 線の太さは全体の約12〜14%。縮めたり伸ばしたりせず、縦横比を保つ
- 周囲の余白はロゴの高さの1/4以上
- 比率：単体アイコン 1:1（アプリ・SNS・ファビコン）、横型ロゴ 4:1〜5:1（サイトのヘッダー・バナー）、縦型ロゴ 1:1〜3:4（ポスター・資料・印刷物）
- 横型・縦型の文字「おうち掲示板」は、サイトでは丸ゴシック（M PLUS Rounded 1c の太字）で表示している。
  文字の正式なデータ（アウトライン）が届いたら、SVG に差し替える
