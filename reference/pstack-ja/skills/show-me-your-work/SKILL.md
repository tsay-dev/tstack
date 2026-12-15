---
name: show-me-your-work
description: "長時間にわたる作業や無人で進む作業について、レビュー可能な判断の記録を残す: 判断ごとに1行（何を、なぜ、証拠、結果）の TSV ログ。既定ではローカルに置く。レビュアーが結果を信頼するためにその記録を必要とするときはコミットする。/show-me-your-work、自律的な実行や複数フェーズの実行、人間が席を外したあとでレビューする作業に使う。"
disable-model-invocation: true
---

# Show me your work

正本となるログを1つだけ持つ。

## 形式

単一の TSV ファイルで、判断ごとに1行とする。セルは1行に収める。証拠は散文ではなく、指し示す先である。

まっさらなログを始めるには `references/decision-log-template.tsv`（ヘッダー行）をコピーする。列:

- **ts.** ISO8601 のタイムスタンプ。
- **phase.** フェーズまたは作業の流れ。
- **decision.** 何を選んだか、または何をしたかを1行で。
- **why.** 理由を平易な言葉で。principle が判断を導いたなら、専門用語のタグとしてではなく、平易に述べる。
- **evidence.** それを証明するリンクまたはパス: コミット SHA、PR 番号、`file:line`、あるいは成果物、トレース、スクリーンショットのパス。段落は決して書かない。
- **result.** 結果または述語の状態: `tests green`、`reverted`、`pixel-diff 0`、`INCONCLUSIVE`、`open`。

レビュアーがひと目で読めるよう、平易な言葉で書いた例。

```
ts	phase	decision	why	evidence	result
2026-05-24T09:02:00Z	frame	counted the work first, about 100 components and roughly 75 hours	wanted to know the size before starting a long run	commit 3a9f1c2	found 5 things to sort out before starting
2026-05-24T09:40:00Z	harness	took screenshots of the old version before changing anything	so we can compare old against new and catch any visual change	scripts/snapshot.sh, baseline/	saved 120 reference screenshots
2026-05-24T11:15:00Z	widget	moved the widget styles over without changing how it looks	keep the change small and the result identical	commit 7c21e0a, pixel-diff 0	looks identical, tests pass
2026-05-24T12:30:00Z	widget	threw out a helper's work because its screenshots were blank	checked the real files instead of trusting its summary	worktree reset	reverted, tightened the instructions for next time
```

## 行を記録する

各エントリは、自分がしたことをチームメイトに伝えるときのように書く。平易な言葉、具体的な行動を使い、AI 口調や抽象的な専門用語は使わない（**unslop** skill はログの文章にも適用される）。

ヘルパー `scripts/log.sh <logfile> <phase> <decision> <why> <evidence> <result>` を使う。これは `ts` を打刻し、初回使用時にヘッダーを書き、紛れ込んだタブと改行を取り除き、`=`、`+`、`-`、`@` で始まるセルの先頭に単一引用符を付ける。素の `printf` で行を追記してもよいが、セルが生成されたテキストやユーザー提供のテキストに由来する場合は、同じバイトに注意する。

記録するのは判断点とチェックポイントであり、すべての行動ではない: 選んだ分岐、検証結果を伴って完了した単位、きっかけを伴う方針転換や差し戻し、表面化したブロッカー、修正したゲート。ループ実行では、反復ごとに1行とする。些細なことと自明なことは省く。

1回の run とは、1つのエージェントの会話であり、その後のターンと、その会話の要約を含む。引き継ぎ、交代したエージェント、新しいチャットは、新しい run を始める。すでに行があるログに run が追記するとき、その最初の行は phase を `start` とする。別の run の `start` 行のあとに書く最初の行も同様とする。したがって、後のターンでログに戻ってきた run は、まずログの末尾の行を読み、その間に別の run が書き込んだかどうかを確かめる。`start` 行は、それより前にあってこの run が書いていない行の `ts` の範囲を示し、その evidence は、エージェント ID など、この run を特定するものを示す。phase `start` はそれ以外の用途に使わない。

## 置き場所

既定では、ログは作業用の成果物であり、コミットしない。作業ディレクトリの `decisions.tsv` に置くか、複数の取り組みが同時に走るときは `.audit/<task-slug>.tsv` に置き、git には入れない。

コミットするのは、作業が十分に野心的で、レビュアーが結果を信頼するためにその記録を必要とするときだけである。

## 規則

- 追記のみ。誤った判断には、それを置き換える新しい行を足す。履歴は決して編集も削除もしない。
- 手作りの一回限りのものより、コミットされたスクリプトが生み出した証拠を優先する（**encode-lessons-in-structure** principle skill）。

## ログを transcript と照合して監査する

run の終わりに、引き渡す前に、ログが真実を語っているか確かめる。アクティブなワークスペースの `agent-transcripts/` ディレクトリ（パスは system prompt に記されている）の下にある、この run の transcript を読む。`~/.cursor/projects/*/` をまたいで glob しない。それをすると、無関係な非公開のチャットを読んでしまう。この run の行を、実際に起きたことと突き合わせてたどる。それらの行の各区間は、この run の `start` 行のいずれか、またはこの run がログを作成した場合は最初の行から始まり、別の run の次の `start` 行で終わる:

- すべての行が、実際の判断または行動に対応していることを確かめる。
- 各行の evidence が解決でき、その行が主張することを示していることを確かめる。
- 作業を形づくったのに記録されていない分岐、方針転換、放棄したアプローチは、欠落である。追加する。

直すのは物語ではなくログである。監査は決して行を編集も削除もしない。捏造された行であってもそうである。行が実際の判断も実際の行動も記録していないとき、またはその主張や evidence が誤っているときは、実際に起きたことと、解決できる指し示し先を持つ、それを置き換える行を追加する。この監査は、この run の区間の外にある行は確認しない。この run 自身の作業によってそのうちの1行が誤りだと分かったなら、他の誤った判断と同じように置き換える。

## 記録のクロスモデルレビュー

引き渡す前に、作業を行ったモデルとは別のベンダーのモデルで subagent を起動する。自己レビューは代わりにならない。その subagent は監査記録と run の transcript を読み、ユーザーが注意を払うべき点を指摘する。作業のやり直しではなく、最適でないものや危険なものを探す走査である。各 subagent の推論レベルは、**poteto-mode** skill の Subagents セクションに従って、その仕事に合わせて選ぶ。

- 証拠が弱い、または欠けたまま記録された判断。
- 省略された検証ステップ、または transcript に証明がないまま主張された検証ステップ。
- 後から振り返ると危険に見える選択（時期尚早、スコープの肥大、症状の取り繕い）。
- ざっと流し読みしただけではユーザーが見落としてしまう欠落。

記録を生み出した run についての返信はすべて、「Attention」セクションで終わる。冒頭にレビュアーのモデルを単独の行で書き（`reviewed by <model>`）、続いて各指摘を、具体的な行または瞬間を指し示しながら列挙する。"No flags" は有効な値である。モデル名はそうではない。

## 記録をレビューする

上から下へ読み、evidence の指し示し先をたどり、抜き取りで確認する。GitHub はコミットされた TSV を表として表示する。`column -s$'\t' -t decisions.tsv` はターミナルでそれを表示する。

## この skill を組み合わせる

他の skill は、独自の監査記録を考案する代わりに、監査記録をここへ流す。この skill を名前で参照し、形式はこの skill に任せる。列を言い直さない。
