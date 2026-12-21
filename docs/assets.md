# ビジュアル素材と画面キャプチャ

初代の黄色いライダーのイラスト（step1・step3・step4）を操作ガイドに引き継いでいます。ロゴマーク、ヘルメット、地図のピンのアイコンはSVGです。

## 今回のデモ用の愛車画像

画像生成ツールでバイクのある風景を4場面作り、分割してWebPに変換しました。施設の紹介写真や実際のチェックイン記録としては使用しません。車種や年式、細部の仕様とは異なる場合があります。

| 画像 | 使い方 |
| --- | --- |
| [sample.webp](../assets/sample.webp) | 投稿を手元の写真なしで試せるサンプル |
| [aya.webp](../assets/aya.webp) | AYAの投稿 |
| [yuma.webp](../assets/yuma.webp) | YUMAの投稿 |
| [ren.webp](../assets/ren.webp) | RENの投稿 |
| [cafe.webp](../assets/cafe.webp)・[shonan.webp](../assets/shonan.webp) | 旧版の生成素材をSORA・KAI の投稿に再利用 |

[画面キャプチャ](screenshots/) は [撮影スクリプト](../scripts/screenshots.cjs) がローカルのアプリを新しいブラウザコンテキストで操作して作成します。PC幅1,440px、スマートフォン幅390px、開始時刻10時30分（日本時間）です。写真・人物・時刻・人数はデモ用です。現在の地図には [地理データ](map.md) を用いています。

## 旧版の生成素材の記録

旧版で使用した [イラスト地図](../assets/kanagawa.webp) は現在のマップでは読み込みません。

<details>
<summary>使用したプロンプト</summary>

Create a single textless beautifully designed Japanese illustrated road map, landscape aspect ratio 1.32:1 edge to edge. This will be the full background of an interactive map, keep soft muted light colors for dark text added later, fine crisp lines, a clean modern graphic vector travel editorial style. Stylised top-down map of Kanagawa in Japan, Shonan coast, north up. No horizon or sky. IMPORTANT geography: the bottom right 35% is light clear aqua blue ocean Sagami Bay, with a few tiny white wave dashes and two small sailboats, subtle bands of turquoise water at coast. Coast runs diagonally from bottom left up to the right before curving back down to a short peninsula on far right. Tiny offshore island with a white observation tower connected with a bridge at right. Near left edge rising out of forest is a prominent, memorable simplified blue snow-capped Mount Fuji vignette with white clouds, summit at 15% from left, 26% from top. Surrounding land in upper and left half is lush soft sage and mint green rolling mountain forests, with scattered clusters of tiny graphic pine trees. There is a small irregular blue alpine lake in upper middle, and a second tiny lake with a tiny vermilion torii in lower left. On the plains across the right and center, ivory colored lowland metropolis, intricate thin white winding street networks, tiny cream blocks, parks, small clusters of buildings, thin meandering blue rivers ending at sea. Several graceful thin double-lined gold highway roads and occasional bigger white roads thread all across the image connecting city, mountain and coast, scenic road along shore. A few tiny white clouds on the mountains. Thoughtful balance of cartographic detail and open space. Attractive refined Japanese tourism illustration made with flat layered shapes and subtle screenprint grain, sunny airy atmosphere. No place names, absolutely NO letters, NO text, NO numbers, NO labels, NO pins, NO UI, NO compass, NO border, NO logos, NO dotted lines, no people, no vehicles on land.

</details>

### 旧版の風景画像

4つのシーンを分割し、[湘南](../assets/shonan.webp)、[宮ヶ瀬](../assets/miyagase.webp)、[箱根](../assets/hakone.webp)、[カフェ](../assets/cafe.webp) のWebPとして保存しました。

<details>
<summary>使用したプロンプト</summary>

One square photo contact sheet, 2 by 2 perfectly equal square tiles edge to edge. Exactly FOUR different beautiful editorial color photographs for a Japanese motorcycling magazine, contemporary Japanese vintage motorcycle culture. No gutters, no borders, no text or type or graphics anywhere. All four vibrant photos in warm clear natural weekend morning sunlight, analog fine film grain, vivid greens blue sky. Each is a different scene. Top left: a prominent black and chrome retro naked road motorcycle with one round headlight parked on the side of the coastal road, seen slightly from front side, sparkling blue sea, distant small Enoshima island and observation tower and palm tree, Shonan Japan. Top right: panoramic overlooking the beautiful turquoise Miyagase mountain lake with long gently curving red bridge in the center of frame crossing the water from shore to shore, lush deep green mountains, bright sky and fluffy clouds. No bikes. Bottom left: winding smooth asphalt mountain pass sweeping through green highland grass in Hakone Japan, distant snowcapped Mount Fuji silhouetted against a pale blue sky and clouds, guardrail, no bikes. Bottom right: a parked warm orange fuel tank black vintage Japanese motorcycle with chrome round headlight in front of an inviting rustic Japanese timber roadside coffee stand with orange canopy. No writing or brands, no people, no readable license plates. Four real photographs, not illustrations.

</details>
