---
name: setup-pstack
description: pstack が役割ごとにどのモデルを、どの推論予算で使うかを設定する。利用可能なモデルを検出し、skill の既定値を上書きする常時適用の rule を書く。/setup-pstack、"configure pstack models"、"pstack budget"、または pstack のモデル選択の変更に使う。
---

# Setup pstack

`~/.cursor/rules/pstack-models.mdc` を書く。これは pstack の役割ごとのモデルを設定する常時適用の rule である。

## 手順

### 1. 利用可能なモデルを検出する

このセッションで `Task` subagent に渡せるモデルの slug を列挙する。これが頼れる情報源である。Cursor が、ユーザーに利用権のあるモデルを列挙する models API や CLI も公開しているなら、網羅性のためにそちらを優先する。一つも検出できないなら、アクセスできる slug を貼り付けるようユーザーに頼む。利用可能だと確認していない実在の slug は決して書かない。別名の `inherit-parent` と `auto` は、検出された slug ではないが、常に有効である。

### 2. 現在の状態を読み込む

役割からモデルへの既定の対応は、下のステップ 5 に示す rule の形である。`~/.cursor/rules/pstack-models.mdc` がすでにあるなら、それを読み、その `# budget` 行と各役割の値を現在の選択として扱う。なければ、その既定値から始める。`hardest tasks`、`architect runners`、`reflect tooling`、`why investigators` のように、役割がステップ 5 にない行は、廃止された役割のものである。それは捨てる。

古い既定値では、パネルの席に別の Gemini モデルが、その後は `gemini-4-neon-high` が置かれていた。そのため、どの rule でも、パネルの役割（`arena runners`、`arena cross-judge pool`、`interrogate reviewers`）にある `gemini-4-neon-high` のエントリ、または `gemini-4-neon-*` 以外の `gemini-4-*` のエントリは、古い既定値である。それぞれを `gemini-4-neon-xhigh` にする。それ以外のレベルの Gemini 4 Neon のエントリはユーザーの選択であり、そのまま残す。どのエントリを置き換えたかをユーザーに伝える。

`# defaults: 3` の行がない rule は、古いセットアップで作られたものである。そのセットアップはすべての役割に行を書いたので、その値の一部は選択ではなく古い既定値である。ステップ 3 の前に、次の値を置き換える:

- `arena cross-judge pool` のリストが、順序を問わず、`claude-fable-*` のエントリちょうど一つ、`claude-opus-*` のエントリ一つ、`gemini-*` のエントリ一つからなる場合は、その役割のステップ 5 のリストにする。Fable と Opus は同じベンダーなので、Fable のエントリが judge を務められるのは、Opus のエントリも務められる場合だけだった。
- `# budget: unlimited` の行は `large` にする。`xhigh` より上で動く役割はないからである。
- rule に `# defaults: 2` の行もない場合、古い slug とは `grok-*` に一致するものである。`feature, refactoring`、`bug-fix`、`perf-issue`、`hillclimb`、`swarm workers` にある古い slug は、その役割のステップ 5 の既定値にする。パネルの役割（`arena runners`、`arena cross-judge pool`、`interrogate reviewers`）では、順序を問わず、`claude-opus-*` のエントリちょうど一つと古い slug 一つからなるリストは、その役割のステップ 5 のリストにする。それ以外のリストでは、古い slug をそれぞれ `claude-opus-5-5-high-fast` にする。

それ以外の値はすべてユーザーの選択であり、そのまま残す。これには、他の役割にある古い slug と、すべての `inherit-parent` または `auto` の値が含まれる。どの値を置き換えたかをユーザーに伝える。

### 3. 予算、対応づけ、確認

**(a) 予算を尋ねる。** 自由記述より AskQuestion を優先する。次の三つの選択肢を、このとおりのラベルで示し、rule に記録があれば現在の予算を挙げる。rule がない場合は、`large` が skill の既定値に一致すると伝える。

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) 適用する。** skill の既定値から作業用の表を作り、再実行の場合は、ファミリー、リスト、または別名（`inherit-parent`、`auto`）で変更した役割をそのまま保つ。ファミリーは **arena** skill の Phase A が定義するものであり、したがって Fable はそれ自体で一つのファミリーである。各役割には目標の effort があり、これは既定値の effort を予算に応じて動かしたものである。`xhigh` > `high` > `medium` > `low` という段階の上で、`large` はそのまま保ち、`medium` は一段下げ、`small` は二段下げる。`xhigh` より上で動く役割はなく、段階の最下段にある目標はそこにとどまる。ほとんどの既定値は `xhigh` にあり、各予算のラベルは、それらが行き着く先を示している。その役割にあるすべての実在の slug の effort トークンを、パネルのエントリも含め、その役割の目標に設定する。effort トークンは最後のトークン、または末尾の `fast` の一つ前のトークンである。結果が検出された slug でない場合は、同じファミリーの検出された slug のうち、目標以下で effort が最も高いものを使い、それもなければ、その役割を選択が必要なものとして印を付ける。`inherit-parent` と `auto` は変わらない。したがって `medium` は `claude-opus-5-5-xhigh-fast` を `claude-opus-5-5-high-fast` に、`claude-opus-5-5-high-fast` を `claude-opus-5-5-medium-fast` に変え、`small` はそれらを `claude-opus-5-5-medium-fast` と `claude-opus-5-5-low-fast` に変える。Opus 5.5 は常に `-fast` の slug で動くので、Opus 5.5 の値はすべて `-fast` で終わる。Fable 5.2 と Gemini には fast の slug がないので、決して書かない。Gemini 4 Neon の slug は `low` から `xhigh` まであり、`max` や `fast` の slug はないので、その席は最上位の slug である `gemini-4-neon-xhigh` で動く。パネルの役割にある Gemini 4 Neon のエントリは、それ自身の目標、つまり `xhigh` を予算に応じて動かしたものを取る。したがって `large` は `gemini-4-neon-xhigh` を保ち、`medium` は `gemini-4-neon-high` を書き、`small` は `gemini-4-neon-medium` を書く。

**(c) 役割を示して確認する。** すべての役割をそのモデルとともに示し、検出された集合にない実在の slug には、選択が必要だと印を付ける。ステップ 2 で捨てた行もそれぞれ列挙する。そのまま受け入れるか、特定の役割を変えるかを尋ね、選択肢として、`xhigh` 以下の検出されたモデルに加えて `inherit-parent` と `auto`（どちらも、この役割が親チャットのモデルで動くという意味であり、Auto のユーザーが Auto のままでいられる仕組みである）を示す。自由記述より AskQuestion を優先する。パネルの役割（arena runners、interrogate reviewers）では値はリストであり、別名のエントリも含めてエントリ一つにつき subagent が一つ動くので、リストの長さが数を決める。`arena cross-judge pool` もリストだが、Arena が動かす judge は一つである。親とは別のベンダーの値だけを、リストの順に試すので、優先する順に並べる。Fable と他の Claude モデルは同じベンダーである。`inherit-parent` または `auto` の値は決して judge を務めない。`swarm workers` は、競争や比較が arm ごとに別のモデルを割り当てない限り、すべてのワーカーの既定のモデルである。

### 4. 検証する

書かれる実在の slug はすべて、検出された集合の中にあり、かつ `xhigh` 以下でなければならない。`inherit-parent` と `auto` は常に通る。選ばれた実在の slug が利用できないなら、止まってもう一度尋ねる。

### 5. rule を書く

`~/.cursor/rules/pstack-models.mdc` を書く。内容は、`alwaysApply: true`、`# defaults: 3` の行、選ばれたラベルとそのラベルが示す effort を持つ `# budget` の行、そして役割ごとに一行であり、poteto-mode が使うのと同じラベルを使う。再実行が冪等であり続けるよう、ファイル全体を上書きする。形:

```
---
description: pstack per-role model choices (overrides skill defaults)
alwaysApply: true
---
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (omit Task `model` and spawn `generalPurpose`). Alias entries in a panel list still count toward its fan-out.
# defaults: 3
# budget: large (xhigh)
feature, refactoring: claude-opus-5-5-xhigh-fast
bug-fix: claude-opus-5-5-xhigh-fast
perf-issue: claude-opus-5-5-xhigh-fast
hillclimb: claude-opus-5-5-xhigh-fast
judgment and prose: claude-opus-5-5-xhigh-fast
arena runners: claude-fable-5-2-high, claude-opus-5-5-high-fast, gemini-4-neon-xhigh
arena cross-judge pool: claude-opus-5-5-high-fast, gemini-4-neon-xhigh
swarm workers: claude-opus-5-5-high-fast
interrogate reviewers: claude-fable-5-2-high, claude-opus-5-5-high-fast, gemini-4-neon-xhigh
```

### 6. 確認する

rule が書かれたこと、そしてそれが新しいセッションに適用されることをユーザーに伝える。この skill を再実行すれば更新される。

### 7. 検証 skill を提案する（任意）

プロジェクトに、証明のために実際のアプリを操作する手段（`verify-*` skill、または既存のハーネス）があるかを確認する。なければ、一度だけ提案する:「エージェントがユーザーと同じようにアプリを操作し、変更が動くことを証明できるよう、プロジェクト内の検証 skill が欲しいか？ /create-verification-skill で生成できる。」はいなら、`/create-verification-skill` を呼び出す（pstack がインストールされている場所、つまりワークスペース、ユーザー、plugin のどこであっても解決される）。いいえなら、押し付けずに先へ進む。

### 8. 形式検証 skill を提案する（任意）

プロジェクトにすでに形式検証 skill（モデル検査器、証明、またはその他の検証器をコードに対して実行するプロジェクトの skill）があるかを確認する。なければ、一度だけ提案する:「テストが届くケースだけでなく、範囲内のすべてのケースでコードの重要な性質が成り立つことをエージェントが証明できるよう、形式検証 skill が欲しいか？ /create-formal-verification-skill で生成できる。」はいなら、`/create-formal-verification-skill` を呼び出す（pstack がインストールされている場所、つまりワークスペース、ユーザー、plugin のどこであっても解決される）。いいえなら、押し付けずに先へ進む。
