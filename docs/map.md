# 神奈川のスポットと地図

## 施設情報

2026年12月21日〜22日にウェブ上で調査した82施設を [venues.js](../src/venues.js) に収録しています。施設ごとの一次資料、観光案内、地図上の参照先は各レコードの `sources`、最終確認日は `checked` にあります。アプリでは施設詳細の末尾から開けます。

| エリア | 件数 | エリア | 件数 | エリア | 件数 |
| --- | ---: | --- | ---: | --- | ---: |
| 湘南 | 10 | 三浦半島 | 13 | 横浜 | 8 |
| 川崎 | 7 | 県央 | 11 | 相模原 | 8 |
| 丹沢 | 10 | 箱根 | 7 | 小田原・足柄 | 8 |

エリアは立ち寄り先を探すための分類です。施設は一つのエリア、一つの主カテゴリーにまとめています。`kind` は [catalog.js](../src/catalog.js) で 0 から順にライダーズカフェ、バイク用品店、販売店、カスタムショップ、ツーリング、展望・絶景、道の駅、SA・PA、神社・寺院、飲食・休憩に変換します。

- 名称、住所、施設の特徴は、[観光かながわNOW](https://www.kanagawa-kankou.or.jp/spot/)、自治体、道路管理者、施設運営者などの公開情報を用いて整理しました。掲載は提携やイベントの開催を意味しません。混雑や営業中の推定表示はしていません。
- 座標は緯度・経度の十進表記です。観光案内や運営者の地図ピン、OpenStreetMap の点や施設形状の代表点を使っています。敷地の広い施設や高速道路では実際の進入口と離れることがあります。上下線や入場条件を現地の標識・道路管理者の案内で確認してください。
- 二輪の利用を明記した駐車情報を19件、料金を9件に掲載しました。例として[道の駅 湘南ちがさきの施設案内](https://m-shonanchigasaki.com/facility/)や[首都高のPA一覧](https://www.shutoko.jp/lang/driving/pa/)を参照しています。一般車の台数や料金からの推定はしていません。「要確認」は利用可否・無料・無休のいずれも確定しない状態です。周辺駐車場の案内を含むため、注意書きも確認してください。
- `official` は公式または運営主体の案内です。確認できない場合は「要確認」です。`sources` は裏付けに使ったページの集合であり、全項目の真偽を単一のURLで確認できるとは限りません。営業時間や定休日は店舗・季節ごとに異なり、臨時休業や駐車規制の変更がありえます。
- ライダーの投稿・写真・Hi・デモ人数は [demo.js](../src/demo.js) と端末内の状態から作ります。施設データには利用者やイベントの情報を入れません。

## 背景地図の出典と提供条件

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**

[Geofabrik 関東地方](https://download.geofabrik.de/asia/japan/kanto.html) の [2026-12-20 抽出データ](https://download.geofabrik.de/asia/japan/kanto/kanto-261220.osm.pbf) を利用しました。データの基準時刻は 2026-12-20 21:21:20 UTC です。OSM由来の加工データベースを [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) で提供します。機械可読な加工データはリポジトリ内の [地物](../src/geography.js)、[施設の位置を含む台帳](../src/venues.js)、[地名ラベル](../src/map.js) から取得できます。参照先のサイトの文章・画像、個々の商標の権利は各権利者に帰属します。

- pyosmium で神奈川周辺の道路、海岸線、河川、湖沼、森林、公園を抽出。Shapely で連結・ポリゴン化、簡略化し、小規模な地物を省略しました。データの端、県外や高倍率では線の途切れ、形状や範囲の省略があります。
- 配列の要素ごとに東経139度・北緯35度を原点にし、経度、緯度の順で10万分の1度単位の差分を格納します。各符号付き値を ZigZag に変換し、下位5ビットずつ、続きがあれば32を加算し、63を加えた文字として連結しています。[basemap.js の project](../src/basemap.js) が復号とWebメルカトル投影を行います。
- 地形には [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) の Skadi（N34・N35 × E138・E139）を使用しました。[配布元の出典情報](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) に基づくクレジットを以下に記載します。[標高グリッド](../src/elevation.js) は北緯36度・東経138.6度を左上に、6×6点の平均を1/600度間隔で840列×720行、北から南の行順に格納したBase64のバイト列です。1段階10m、平均が−2m未満の値は255です。陰影表現のための加工値です。

> Global ETOPO1 terrain data courtesy of the U.S. National Oceanic and Atmospheric Administration.
> United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.

描画には [Leaflet 1.9.4](https://leafletjs.com/) を同梱しました。[BSD 2-Clause の著作権表示と条件](../vendor/leaflet-LICENSE.txt) を参照してください。地図面にはOSMと地形のクレジットを常時表示します。地図タイルを外部から取得する処理、ジオコーディングAPI、計測SDKはありません。経路確認は [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) の目的地指定リンクです。実行時の外部サイト遷移は明示操作によります。

## 更新手順

1. 運営者・自治体などの最新の案内と施設の代表地点を確認し、既存の名称・別名・住所・座標を照合します。移転・閉業が疑われる情報は確認が取れるまで掲載を見送ります。
2. `venues.js` の安定した `id` は維持します。名称・区分・住所・座標・特徴・営業時間・定休日・二輪駐車・料金・公式案内・出典URL・確認日を見直します。確認できない項目は「要確認」とします。`parkingAllowed` は確認済みの可・不可を true・false、未確認を null とし、`parking` に利用上の注意を記載します。
3. 内容・出典・リンク切れは目視確認します。`npm run revision` と `npm test` でID・名称・座標の重複、項目の欠落、配信パス、絞り込み、外部リンクへ渡す値を確認します。件数が変わる場合はテストと文書の集計も合わせて更新します。
