# Revising a Video

1. 配信用の字幕、発話、配信先だけを変える場合は [多言語の音声と字幕](../references/delivery.md) に従って検査と配信用の書き出しだけを行い、手順 6 に進む。映像も変える場合は手順 5 の後に配信用の書き出しをやり直す。直す動画の制作場所と `storyboard.json` を確認し、指摘ごとに直す対象（シーン ID、`theme`、`audio`）を特定する。「テンポが悪い」のように複数の直し方がある指摘は、該当する場面と直し方の案を示して確かめる。新しい事実が加わるなら、制作前に根拠を確かめる。
2. 一つのシーンの中で済む、文言、位置、色などの小さな修正は直接直す。文言は `storyboard.json` を先に直す。[制作の契約](../references/contract.md) に従って該当ファイルを直し、`render.mjs <project> --draft --scene <id>` の静止画で確かめて、手順 5 へ進む。それ以外は手順 3 へ進む。
3. 構成、秒数、画面の内容が変わるなら、`<skill>/workflows/plan.js` を起動して絵コンテを直す。変更点をユーザーに示し、確認を得る。見た目や音の作り方だけが変わるなら手順 4 へ進む。

   ```json
   {"skill": "<skill>", "project": "<project>", "screen": "2d", "request": "<直す内容、確かめた事実>"}
   ```

   2D と 3D を切り替えるなら、元の動画を残すため、先に `storyboard.json`、`theme.css`、`assets/` と、チャンネルの動画なら `channel.json` と `history/` を新しい制作場所に複製し、新しい `screen` で起動する。確認後は [Making a Video](making-a-video.md) の手順 6 から進める。
4. `<skill>/workflows/build.js` を起動する。`targets` には作り直す対象だけを渡し、`request` に直す内容を書く。秒数や順番を変えたら、つなぎが変わる前後のシーンと `audio` も含める。

   ```json
   {"skill": "<skill>", "project": "<project>", "screen": "2d", "scenes": ["intro", "demo"], "targets": ["demo", "audio"], "request": "<直す内容>"}
   ```

   `targets` にない対象への指摘は、直さずに `unresolved` で返る。直す必要があればユーザーに確かめる。それ以外の結果は [Making a Video](making-a-video.md) の手順 7 に従って扱う。
5. [Making a Video](making-a-video.md) の手順 8 のコマンドで全体を書き出して検査し、静止画を確かめる。直していない箇所に意図しない変化がないことも確かめる。
6. チャンネルの動画なら、受けた指示を取得元で、この動画の記録の `feedback` に加える。
7. 指摘ごとの対応、動画のパス、検査結果、未確認の点を返す。
