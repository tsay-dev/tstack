# Revising a Video

1. 直す動画の制作場所と `storyboard.json` を確認し、指摘を文言、秒数、見た目、音、構成に分ける。「テンポが悪い」のように複数の直し方がある指摘は、該当する場面と直し方の案を示して確かめる。新しい事実が加わるなら、制作前に根拠を確かめる。
2. 変更の大きさで進め方を選ぶ。
   - **小さな修正**（一つのシーンの文言、位置、色など）: `storyboard.json` を先に直し、[制作の契約](../references/contract.md) に従って該当ファイルを直接直す。`render.mjs <project> --draft --scene <id>` で書き出し、静止画で確かめる。手順 4 へ進む。
   - **複数の箇所に及ぶ修正**（構成、秒数、共通の見た目、音の作り直しなど）: `storyboard.json` だけを直し、変更点を示して確認を得てから手順 3 へ進む。
   - **2D と 3D の切り替え**: 元の動画を残すため、`storyboard.json` と `assets/` を新しい制作場所に複製する。シーンの構成、文言、秒数を保ったまま、`screen`、`style`、`visual` を書き直し、確認を得る。[Making a Video](making-a-video.md) の手順 6 から進める。
3. `<skill>/workflows/build.js` を起動する。`targets` には作り直す対象だけを `theme`、`audio`、シーン ID で渡し、`request` に直す内容を書く。秒数を変えたら、そのシーンに加え、`audio` と、つなぎが変わる前後のシーンも含める。順番だけを替える場合も、つなぎが変わるシーンと `audio` を含める。

   ```json
   {"skill": "<skill>", "project": "<project>", "screen": "2d", "scenes": ["intro", "demo"], "targets": ["demo", "audio"], "request": "<直す内容>"}
   ```

   結果は [Making a Video](making-a-video.md) の手順 7 に従って扱う。
4. [Making a Video](making-a-video.md) の手順 8 で全体を書き出して検査する。直した箇所と、直していない箇所に意図しない変化がないことを確かめる。
5. 指摘ごとの対応、動画のパス、検査結果、未確認の点を返す。
