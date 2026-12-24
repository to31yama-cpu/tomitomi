# 空き家調査ノート

空き家の位置、訪問、通った道をスマホに記録するWebアプリです。

## 使い始める

1. このフォルダの中身を、httpsで開ける場所（GitHub Pagesなど）に置く
2. スマホで開き、共有メニューから「ホーム画面に追加」する
3. ホーム画面のアイコンから開き、位置情報を許可する

ファイルを直接開いても動きません。位置情報はhttpsの場所でだけ使えます。

## 記録の置き場所

家、写真、通った道は、使っている端末の中だけに保存されます。サーバーには送りません。
地図の表示と町名の検索では、見ている場所の情報が国土地理院に送られます。

## 更新するとき

ファイルを差し替えると、次に電波のある場所で開いたときに新しくなります。

## 出典

地図・写真・町名：国土地理院（地理院タイル） / 地図の表示：Leaflet（leaflet-LICENSE.txt）

## テスト

    npm install
    npx playwright install   # 初回だけ
    npm test                 # Chromium と WebKit
    npm run test:chromium    # Chromium だけ

入っている Chrome で動かすなら `PW_CHROME=/usr/bin/google-chrome npm run test:chromium`。
外のサービスにはつながず、すべて見本の応答に差し替えます。
