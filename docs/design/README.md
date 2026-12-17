# おうち掲示板 デザインシステム

画面を作る・直すときの約束ごと。目的は「AIが作ったっぽい見た目」を避けて、
**物件の写真と条件が主役の、落ち着いた掲示板** にすること。

## 1. ファイルの場所

| 役割 | ファイル | 直し方 |
|---|---|---|
| 色（明るい・暗いテーマ） | `src/styles/00-palette.css` | **手で直さない**。`scripts/design/palette.mjs` の `SEEDS` を変えて `npm run design:palette` |
| 余白・文字・角丸・影・動き | `src/styles/00-tokens.css` | Open Props の値。段階を増やすときは理由をコメントに書く |
| 仕上げ（AIっぽさを外す上書き） | `src/styles/20-design-system.css` | 一番最後に読み込まれる |
| コントラスト表 | `docs/design/contrast-report.md` | 自動生成 |
| tweakcn 用の書き出し | `docs/design/tweakcn-theme.css` | `node scripts/design/export-tweakcn.mjs` |
| 参考サイトの抽出 | `scripts/design/extract-site.mjs` | 自分のPCで実行（Playwright が必要） |
| ロゴ | `public/logo/`・`docs/design/logo/` | `node scripts/design/logo.mjs`。色や形を画面ごとに変えない |
| 画面のコントラスト検査 | `scripts/design/contrast-audit.mjs` | サイトを起動してから `node scripts/design/contrast-audit.mjs <port>` |

## 2. 色

- 色の指定は **必ず `var(--c-…)`**。`#hex` や `rgba()` を直接書かない（暗いテーマで壊れるため）。
- 役割で選ぶ：
  - 文字：`--c-text`（本文）／`--c-text-muted`（補足）／`--c-text-subtle`（日付など）
  - 面：`--c-bg`（ページ）／`--c-surface`（カード）／`--c-surface-2`・`-3`（一段沈んだ面）
  - 線：`--c-line`／`--c-line-strong`
  - 色のある部品：`--c-{色}-solid`（塗り）＋`--c-on-{色}`（その上の文字）、`--c-{色}-soft`（薄い面）＋`--c-{色}-text`（その上の文字）、`--c-{色}-line`
  - 色の種類：`primary`（緑・サイトの色）、`accent`（赤茶・価格や「無料で投稿」）、`ok` 緑・`ng` 赤・`cond` オレンジ・`warn` 黄・`info` 青（確認状況の色）
  - 暗い面（フッター）：`--c-inverse-bg`／`--c-inverse-text`／`--c-inverse-text-muted`
- 組み合わせは palette.mjs が **WCAG AA（4.5:1）を満たすことを確認** してから書き出す。満たさないと止まる。
- 暗いテーマは端末の設定（`prefers-color-scheme`）に合わせて自動で切り替わる。

## 3. 余白・文字・角丸・影

- 余白：`--space-1`(4) `2`(8) `3`(12) `4`(16) `5`(20) `6`(24) `8`(32) `10`(40) `12`(48) `16`(64) `20`(80)
- 文字：`--text-2xs`(11) `xs`(12) `sm`(13) `md`(14) `base`(16) `lg`(18) `xl`(20) `2xl`(24) `3xl`(32) `4xl`(40) `5xl`(48)
  - 本文は 14〜16px。**10px 以下は使わない**。
- 角丸：`--radius-1`(2px) `2`(5px) `3`(16px) `4`(32px) `round`（丸）
- 影：`--shadow-1`〜`3` だけ。影を重ねるより、線（`--c-line`）で区切るのを先に考える。
- 1px・2px の線や、写真の比率などの「部品固有の寸法」はそのままでよい。

## 4. アイコン

- **Lucide だけ**（`react-icons/lu` から読み込む。例：`import { LuHeart } from "react-icons/lu"`）。
- 書き方：`<LuHeart className="icon" aria-hidden="true"/>`。大きさは文字に合わせて自動（`.icon`）。
- 絵文字・記号（✨ 🏠 ♡ ✉ ☺ ⌂ など）をアイコンとして使わない。
- ブランドのロゴ（Instagram、LINE など）は描かない。汎用の形（カメラ、吹き出しなど）を使う。

## 5. AIっぽさの自己チェック（画面を出す前に毎回）

- [ ] 紫〜青のグラデーション、背景のぼかしグラデーション、虹色の輪を使っていない
- [ ] カードの中にカードを入れていない（区切りは線か余白で）
- [ ] 全部を同じ角丸・同じ影のカードにしていない
- [ ] 絵文字をアイコン代わりにしていない
- [ ] ボタンや文字の後ろに「→」を付けていない（意味のある矢印は Lucide のアイコンで）
- [ ] 見出しの上に、色付き・字間広めの小ラベル（キッカー）を付けていない
- [ ] 見出しの一語だけ色や太さを変えていない
- [ ] 数値を勘で書いていない（余白・文字・角丸・影はトークンから）
- [ ] 色を直接書いていない（`var(--c-…)` のみ）
- [ ] 文字のコントラストが AA を満たす（`contrast-audit.mjs` で 0 件）
- [ ] 明るい・暗い両方のテーマで画面を見た
- [ ] スマホ幅（390px）で見た。写真と価格・間取りが最初に目に入る
- [ ] キーボードで操作したとき、枠が見える

## 6. 参考にする DESIGN.md（awesome-design-md）

[VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) は、有名サイトの見た目を
「雰囲気・色の役割・文字・部品・配置・奥行き・やること/やらないこと・画面幅ごとの変化」の9項目にまとめた DESIGN.md 集。
不動産サイトは収録されていないので、近いものを読む：

- **Airbnb**（写真が主役の掲載型マーケット）：色はほぼ1色に絞る、写真を大きく、影より余白、ボタンは控えめ。
  → 一覧カードと物件詳細の写真の扱いの参考。
- **Notion**（温かみのある無彩色）：線で区切る、影はほぼ使わない、文字の階層を太さと大きさで作る。
  → 掲載フォーム・管理画面の参考。

読み方：`npx getdesign@latest add airbnb` でプロジェクトに DESIGN.md を置ける（ネットにつながる環境で）。
ただし **そのまま真似しない**。このサイトの色（緑・赤茶）と文字（DM Sans＋Noto Sans JP、見出しに明朝）は変えない。

## 7. shadcn/ui・Magic UI・tweakcn について

このリポジトリは Tailwind を使っていない（手書きの CSS）。shadcn/ui と Magic UI は Tailwind と Radix が前提なので、
**今は入れていない**。入れる場合の手順：

1. `npm i -D tailwindcss @tailwindcss/vite` → `vite.config.ts` に追加
2. `npx shadcn@latest init`（色は `docs/design/tweakcn-theme.css` の変数をそのまま使える名前で書き出してある）
3. 必要な部品だけ `npx shadcn@latest add button dialog …`
4. Magic UI は必要な部品だけ（例：数字が回る `number-ticker`）。**飾りのための動きは入れない**

tweakcn（https://tweakcn.com）で色を試すとき：`docs/design/tweakcn-theme.css` を貼る → 調整 →
決めた primary の色を `palette.mjs` の `SEEDS` に戻して `npm run design:palette`（AA の確認が通るものだけ採用）。
