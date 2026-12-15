---
name: automate-me
description: "\"automate me\"、\"create/update/refresh my -mode skill\"、\"turn/capture my preferences or working style into a skill\"、または agent にユーザーの働き方に従わせたい場合に使う。create-skill + unslop を通じて個人用の -mode skill を起草または改訂し、必要に応じて最近の transcript から新しい証拠を引き出す。"
disable-model-invocation: true
---

# Automate me

ユーザーの作業上の慣習を、agent が従う skill に変えるための誘導付きの流れ。出力は、そのユーザーに合わせた `-mode` skill 1 つである（例: `jay-mode`、`priya-mode`）。

この skill はほかの 3 つを統括する: インラインの採掘パス（ステップ 1 を参照）、Cursor 組み込みの `create-skill`（執筆）、**unslop** skill（文章の規律）。それらを順序立てる。それらを置き換えはしない。

## Flow

### 0. 既存の skill を確認する

ユーザーのハンドルに一致する `.cursor/skills/**/*-mode/SKILL.md` と `~/.cursor/skills/*-mode/SKILL.md` を再帰的に探す。mode skill はトップレベルだけでなく、個人用のカテゴリディレクトリ（`.cursor/skills/<handle>/`）に置かれていることもある。存在するなら、`AskQuestion` で意図を確認する（すでに "update my skill" やそれに類することを言っている場合を除く）:

- 既存の skill を更新する（繰り返しの実行での既定）
- 新しく作り直す（まれ。行う前に理由を尋ねる）

更新モードは、以降の流れを変える:
- ステップ 1 は、skill が最後に編集されて以降の履歴だけを採掘する（`git log -1 --format=%cI <path>`）。
- ステップ 2 は、ゼロから何を捉えるかではなく、何が変わったか、何が欠けているかを尋ねる。
- ステップ 4 は、既存のファイルをその場で編集する。ユーザーが否定していないセクションは保つ。新しい証拠があるセクションは改訂する。新しいセクションは、本当に新しい規則に対してだけ追加する。

### 1. 履歴を採掘する

fan out する前に、アクティブなワークスペースの transcript の場所を特定する。system prompt がワークスペースの `agent-transcripts/` ディレクトリを示している。そのパスだけを使う。`~/.cursor/projects/*/` をまたいで glob しない。それはワークスペースの境界を越え、無関係なプロジェクトの私的なチャットを読むことになる。

その範囲内で最近の agent との会話を調べ、繰り返し現れるパターンを探す。履歴の区切りごとに複数の subagent を並列で実行する（例: 直近 2〜4 週間を 3 つの区切りに分け、それぞれに十分な材料があるようにする）。各 subagent の推論レベルは、**poteto-mode** skill の Subagents セクションに従い、その仕事に合わせて選ぶ。区切りを採掘する各 subagent は、親が与えるワークスペース範囲のパスから transcript を読み、以下のシグナルを探し、見つけたパターンの短い構造化されたリストを、証拠への参照を付けて返す。探す価値のある既定のシグナル:

- 応答の好み（長さ、口調、形式、"dumb it down" という訂正）
- delegate の習慣（subagent、モデル、専用のワークフロー、並列性）
- 検証の姿勢（"done" が何を意味するか、単体テストか実環境での再現か、レビュアー）
- コードと文章の規律（スタイル、引用される principle、lint/format ツール）
- プロセスの慣習（worktree、コミット、PR、レビュー/マージのツール）
- メタな好み（タスクの途中で skill を直す、新しい skill を提案する）

シグナルを格上げする前に、区切りをまたいで照合する。2 つ以上の区切りで見られたパターンは確度が高い。単独のシグナルは弱く、通常は捨てる。

### 2. ユーザーに直接尋ねる

採掘では、まだ表に出ていない意図を取りこぼす。ユーザーに一から入力させるのではなく、`AskQuestion` ツール（構造化された多肢選択）を使う。

形: それぞれ 4〜6 個の選択肢を持つ質問を 1 つか 2 つ。カテゴリの質問には `allow_multiple: true` を付ける。広く始め（"Which areas matter most?"）、次に選ばれた領域について具体的な選択肢で掘り下げる。構造化されたラウンドのあと、自由形式のチャットの質問 1 つで、選択肢が取りこぼしたものを拾う。

20 個の質問を浴びせない。

### 3. 発見をクラスタにまとめる

合わせたシグナルをセクションにまとめる。よくあるもの（当てはまるものだけを使う）:

- **Response style**: 長さ、口調、形式。
- **Autonomy**: 尋ねずにどこまでやるか、MCP ツールの使用。
- **Understand first**: 変更の範囲を定めたり調査したりするときに、どの skill に手を伸ばすか。
- **Subagents**: 既定、並列性、モデルとタスクの対応、専用のワークフロー。
- **Prose / code discipline**: principle、lint ツール、スタイルガイド。
- **Review and verify**: 再現の姿勢、検証 skill、実環境テストのツール。
- **Process**: git worktree、コミット、PR、レビュー/マージのツール。
- **Skills**: skill 執筆の習慣、まず skill を直すこと、新しい skill の提案。

**poteto-mode** skill がその形を示している。粒度を知るために読む。その内容を写さない。ユーザーの規則は poteto-mode の規則と同じではない。

### 4. skill を起草する

Cursor 組み込みの `create-skill` skill を使って skill を執筆する。配置:

- パス: 既存の mode skill のカテゴリを保つ。新しい mode では、リポジトリにそのハンドル用の確立された個人カテゴリがあるなら `.cursor/skills/<handle>/<handle>-mode/SKILL.md` を使う。そうでなければ、プロジェクト内の `.cursor/skills/<handle>-mode/SKILL.md` を既定とする（ユーザーが個人用 skill を好むなら `~/.cursor/skills/<handle>-mode/`）。
- ハンドル: ユーザーの名（ファーストネーム）または本人が選んだ識別子。
- frontmatter の `description`: "write code" や "review PR" のような一般的なキーワードではなく、本人の名前 + `/<handle>-mode` + "work in their style" でトリガーする。
- frontmatter の書式: `create-skill` の YAML 規則に従う。`description` を 1 つの YAML スカラーに保つ。句読点や折り返しのために必要なら、引用符で囲むか、インデントした継続行を伴う `description: >-` を使う。
- frontmatter の `disable-model-invocation: true` を既定とする。ユーザーが自分の mode を毎ターン適用したいと明示的に望む場合にだけ外す。

### 5. 文章を繰り返し磨く

**unslop** skill と `create-skill` の執筆ガイドラインを、すべての行に適用する。

草稿をユーザーに見せ、フィードバックを受ける。複数回の反復を見込む。容赦なく削る。mode skill はマニュアルではない。

### 6. 着地させる

main から切った worktree で作業する。コミットして PR を開く。main に直接 push しない。

## Guardrails

- **1 つの会話に過剰適合しない。** 一度述べられ、別のときに否定された好みはノイズである。成文化する前に、複数の事例を要求する。
- **気の利いたことをしない。** ほかの skill の内容を言い直すこと、比喩を発明すること、agent という読み手のために "poetic" な文章を書くことは、利益のないコストである。運用的に保つ。
- **インラインにせず、参照する。** ユーザーが頼っているほかの skill は、貼り付けた抜粋ではなく、パスの参照として現れるべきである。ユーザーがほかの場所で保守している principle のドキュメントも同じである。
- **セクションを最小限に保つ。** ユーザーがそこに具体的で既定と異なる規則を持つ場合にだけ、セクションを追加する。"Communicate clearly" はセクションではない。"Short paragraphs. Tables when comparing options. Bullets only when items are genuinely parallel." はセクションである。
- **呼び方の慣習を一般的にする。** 命令文では、作者の名（ファーストネーム）ではなく "the user" または "the human" を使う。
- **対称性を強いない。** ユーザーに書き留める価値のあるプロセスの規則がないなら、Process セクションを丸ごと省く。

## Evaluation

`-mode` skill は主観的な出力である。`create-skill` 式のテスト/反復のベンチマークループは、ここでは役に立たない。ユーザーと感覚で確かめる: 本人らしく読めるか。何か取りこぼしたか。それから出荷する。

description の最適化ループは、skill のトリガー精度が実際に問題になると分かった場合にだけ実行する。

## When not to use

- ユーザーがタスク固有の skill（作業上の慣習ではないもの）を望んでいる: `create-skill` だけで足り、採掘は不要。
- ユーザーが狭いワークフロー 1 つを捉えたい（例: "how I write commit messages"）。それは通常の skill であり、mode skill ではない。
