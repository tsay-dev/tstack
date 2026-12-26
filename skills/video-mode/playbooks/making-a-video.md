# Making a Video

1. 目的、視聴者、伝える内容、媒体、尺、縦横比を会話と対象リポジトリから把握する。欠けていて絵コンテで直せるものは仮定を置く。指定がなければ 1920×1080、30 fps、30 秒とし、縦型の指定なら 1080×1920 とする。制作場所は指定がなければ `videos/<name>/` とする。チャンネルの動画なら、[チャンネル](../references/channel.md) に従い、取得元のファイルを制作場所に複製する。`history/` に過去の動画があるのに `theme.css` がなければ、見た目を作り直す前にユーザーに確かめる。
2. 動画で述べる事実を挙げ、根拠を確かめる。確かめた事実と出典だけを次の工程に渡す。中心となる事実を確かめられなければ、企画に進まずユーザーに伝える。
3. 画面を一つ選ぶ。ユーザーの指定（`/video-mode 3d ...` など）を優先する。指定がなければ、文字、UI の操作、図解、グラフが主役なら `2d`、立体の構造、空間の移動、製品の外観が主役なら `3d` とし、どちらでもよければ `2d` にする。
4. 多言語音声や字幕の依頼なら [多言語の音声と字幕](../references/delivery.md) を読み、共通のカットと発話の前後に確保する間を brief に含める。`<skill>/workflows/plan.js` を `scriptPath` に指定して Workflow を起動する。

   ```json
   {"skill": "<skill>", "project": "<project>", "screen": "2d", "brief": "<依頼、確かめた事実、制約、仮定>"}
   ```

5. 音声や字幕があれば絵コンテの確認前に `deliver.mjs <project> --validate` でも同期を確かめる。`render.mjs <project> --validate` が通ることを確かめる。`storyboard.json` を読み、依頼と確かめた事実に照らす。シーンごとの秒数、画面、文言と、画面を選んだ理由、置いた仮定、チャンネルの過去の動画との違いをユーザーに示し、確認を得る。構成案や絵コンテだけの依頼なら、ここで終了する。
6. 3D なら `node <skill>/scripts/add-three.mjs <project>` を実行する。`<skill>/workflows/build.js` を起動し、`screen` と `scenes` には `storyboard.json` の値を並び順どおりに渡す。

   ```json
   {"skill": "<skill>", "project": "<project>", "screen": "2d", "scenes": ["intro", "demo"]}
   ```

7. 結果に `blocked` か `unresolved` があれば原因を解消し、残った `target` だけを `targets` に、問題の内容を `request` に渡して `build.js` を新しく起動する。前回の `targets` になかった対象への指摘は、直す前にユーザーに確かめる。`targets` を省くと全てを作り直し、空の配列ならレビューだけをやり直す。解消できないものは、残る問題として報告に含める。
8. 本番を書き出して検査する。検査が全て通ることを確かめ、`out/stills/` の静止画を自分で開いて、文字切れ、重なり、誤字、絵コンテとの違いを見る。問題があれば [Revising a Video](revising-a-video.md) の手順 2 に従って直し、書き出しからやり直す。

   ```bash
   node <skill>/scripts/render.mjs <project> && node <skill>/scripts/check.mjs <project>
   ```

9. 配信用の設定があれば [多言語の音声と字幕](../references/delivery.md) に従って書き出し、一覧のパスも返す。チャンネルの動画なら、取得元の `history/` にこの動画を記録する。取得元に `theme.css` がなければ、共通の見た目として保存してよいかを視聴の依頼と一緒に尋ね、認められたら `theme.css`、`assets/` の共通の素材を複製する。
10. 動画のパス、尺、解像度、検査結果、使った事実の出典、未確認の点を返す。
