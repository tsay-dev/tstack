---
name: arena
description: "同じタスクに N 個の候補を並列で起動し、ベースを選び、負けた候補の最も強い部分をそこへ接ぎ木する。/arena、'arena this'、'throw it in the arena'、または自明でない成果物を 1 回の試行で作ると誤った形が固定されてしまう場合に使う。"
disable-model-invocation: true
---

# Arena

何かを起動する前に、phase ごとに 1 項目（Frame、Fan out、Cross-judge、Pick、Graft、Verify）の todolist を開く。

## Phase A: Frame

すべての候補が同じプロンプトを受け取るので、プロンプトが契約になる。

1. 各候補が作る成果物を明記する。
2. ルーブリックを導く。*この*タスクで成功がどう見えるかについての、具体的で採点可能な基準を 3〜6 個とする。これは Phase D で選定者が使う道具である。候補が見るのはタスクだけである。
3. `~/.cursor/rules/pstack-models.mdc` の `arena runners` 行から runner を選ぶ。既定は `claude-fable-5-2-high`、`claude-opus-5-5-high-fast`、`gemini-4-neon-xhigh` である。`auto` または `inherit-parent` のエントリは親モデルを指すので、`model` を省略して `generalPurpose` を起動する。Task ツールが slug を拒否したら、同じファミリーの最も近い有効な slug を使うか、その席を外し、runner を少なくとも 2 つ保ち、その旨を述べる。ファミリーは接頭辞で決まり、最長一致が勝つ: 先頭の `cursor-` を落としたうえで、`claude-fable-*`、`claude-*`、`gemini-*`。それ以外の slug のファミリーは、最初のハイフンより前の文字列である。設計の方向性が複数あるなら、より多く起動する。作業が判断に左右されるものではなく生成量に縛られるものなら、1 つのモデルを繰り返し使う。各 subagent の推論レベルは、**poteto-mode** skill の Subagents セクションに従って選ぶ。
4. **separate-before-serializing-shared-state** principle skill に従い、各候補に専用の出力場所を与える（可能なら git worktree、そうでなければ `/tmp/arena-<slug>/candidate-<n>/`）。

## Phase B: Fan out

N 個の subagent すべてを、`run_in_background: true` を付けて 1 つのメッセージで起動する。それぞれに、タスク、共有の grounding へのパス、専用の出力パス、そして成果物と、検討した代替案および却下したものを挙げる短い根拠を作るようにという指示を渡す。

候補が出力を出さなかったら、N-1 で進め、脱落を記録する。

## Phase C: Cross-judge

Phase B の候補がすべて完了したら、`~/.cursor/rules/pstack-models.mdc` の `arena cross-judge pool` 行から readonly の judge を 1 つ起動する。既定は `claude-opus-5-5-high-fast`、`gemini-4-neon-xhigh` である。judge は決して親と同じベンダーのものにしない。この確認では Fable は Claude として数えるので、別のベンダーの最初のエントリを使う。`auto` または `inherit-parent` のエントリは親モデルを指す。親のモデルが分からないなら、最初の実在する slug を使い、ベンダーの確認が行われなかったことを述べる。Task ツールが slug を拒否したら、同じファミリーの最も近い有効な slug を使い、次にそのような次のエントリを使い、あるいは judge を省略し、その旨を述べる。あなたが Phase D で読んでいる間に、judge は各候補を、パスのラベルで、ルーブリックの各基準について採点し、ベースを推薦する。

## Phase D: Pick a base

選ぶ前に、すべての候補を最初から最後まで読む。全体的な印象ではなく、ルーブリックに照らして基準ごとに各候補を採点し、Phase C で cross-judge を実行したならその結果と比べる。ベースについて一致すれば、その選択は裏付けられる。不一致は、どちらかに偏りがあるか、ルーブリックが曖昧だったことを意味する。決める前に両方の根拠を読む。

将来の保守者が不変条件を壊さずに最も容易に拡張できるベースを選ぶ。2 つが互角に感じられるときは、Laziness Protocol に従い、境界がより明快な方、または API がより小さい方を選ぶ。

## Phase E: Graft

負けた各候補をもう一度たどり、ベースに移植する価値のあるものを探す。通常は候補ごとに 1 つか 2 つであり、その大半ではない。**redesign-from-first-principles** principle skill に従い、各接ぎ木を手で織り込み、結果が 1 つのメンタルモデルのもとで一貫性を保つようにする。機械的に貼り付けない。

候補が 1 つの形に収束するなら、それは強い一致である。それを記録し、合意された形を出荷する。接ぎ木は不要である。大きく発散するなら、Phase A の指定が不足していた。発散を平均するのではなく、枠組みを作り直して再実行する。

## Phase F: Verify

**prove-it-works** principle skill に従い、統合した成果物をほかの出力と同じように検証する。検証で arena が見逃した問題が見つかったら、Phase A が誤っていた（枠組みを作り直して再実行する）か、ある候補がそれを捉えていたのにあなたが接ぎ木を見落とした（Phase E に戻る）かのどちらかである。取り繕わない。

## Outputs

統合した成果物 1 つ。それに短い統合メモを添え、ベースとその理由、cross-judge の判定または Phase C で judge を省略したこと、各接ぎ木とその出所の候補、何を却下しなぜ却下したか、収束や脱落があればそれ、そして検証結果を記す。
