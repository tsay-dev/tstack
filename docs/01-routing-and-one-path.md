# poteto-mode のルーティングと、1 本の経路（バグ修正）

`00-understanding-pstack.md` の続き。ルーティングの仕組みを分解し、完結した 1 単位としてバグ修正の経路を端から端まで辿る。
出典: `cursor/plugins` の `pstack/skills/poteto-mode/`（`SKILL.md`、`worker.md`、`playbooks/`）と、経路上の各skill。2026-12-15 時点の main。

## 1. ファイルは 4 種類しかない

| 種類 | 形 | 大きさの目安 | 例 |
|---|---|---|---|
| mode skill | 常時有効なルール + principleの索引 + playbook名の一覧 | 約 11KB（1 個だけ） | `poteto-mode/SKILL.md` |
| playbook | 所有の宣言、姿勢、番号付き手順、`Reply` | 1〜4KB | `playbooks/bug-fix.md` |
| skill | 1 つの動詞（操作のやり方） | 0.5〜7KB | `why`, `architect`, `interrogate`, `tdd` |
| principle | 1 つの判断基準 | 0.4〜1.4KB | `principle-fix-root-causes` |

principleと一部のskillは驚くほど短い。`why` は本文 1 段落、`architect` は 2 段落、`laziness-protocol` は箇条書き 2 行。

## 2. ルーティングの仕組み

### 2.1 自動では何も発火しない
全skillの frontmatter に `disable-model-invocation: true` がある。エージェントが勝手にskillを読むことはなく、人間が `/poteto-mode` と打ったときだけmode skillが文脈に入る。以後の振り分けはすべてmode skillが行う。

### 2.2 ルーティングは 2 種類ある
**タスク単位（playbook選択）。** `SKILL.md` 末尾の「Playbooks」節は、段落 1 つと名前の一覧だけ。判定表はなく、マッチはモデルの判断に任せている。規約は 3 つ。
- マッチしたら `playbooks/<kebab-title>.md` を開く。
- その手順を**まず todo に逐語コピー**する。
- 大規模・横断的・無人の作業、またはどれにも合わない場合は `figure-it-out` へ（その場でplaybookを設計するskill）。

**イベント単位（Non-negotiables）。** playbookと無関係に、状況が起きたら発火する「トリガー → 行き先」の表。
- 最初のメッセージ → 目的と最小の変更を言い直す
- コードを書く → まずデータの形を名付ける。関数境界を越える → `architect`
- ファンアウト → `swarm`、比較 → `arena`、設計に異論 → `interrogate`
- 文章（返答を含む）→ `unslop`
- 測った数値 → `benchmark-checklist`
- 実験で決着がつく分岐 → 質問せずプロトタイプ

### 2.3 遅延読み込み
mode skillはprincipleの**索引**（名前 + 適用条件 1 行）だけを持つ。本体（leaf）は適用するときに読む。「このセッションで leaf を読んだprincipleだけ引用してよい」というルールが、読まずに名前だけ出すことを防ぐ。playbookもマッチしたものだけ開く。

### 2.4 ルールの伝播
skillはスラッシュコマンドでしか読み込まれないため、subagentにはルールが届かない。そこでkickoffの 1 行目を必ず `Read <path>/worker.md before anything else.` にする。`worker.md` は 9 行ほどで、「人に質問するツールを呼ばない」「kickoffの基準が基準のすべて。上乗せしない」「PR 本文は 40 行以内、見出しは固定」などを定める。

### 2.5 再ルーティング
長いチャットでは前のplaybookが続いてしまう。「new task」と言うと再マッチする。「don't change any code yet」は Investigation に固定する。

## 3. playbookの解剖（共通の形）

1. **所有の宣言。** 「You own this task. Plan, review, verify.」調査と実装は委譲するが、主導は手放さない。
2. **姿勢。** バグ修正なら「Be scientific. 出荷する全行が実行時の証拠に結びつく」。
3. **番号付き手順。** 各ステップがskillやprincipleを名指しする。
4. **Reply 契約。** 返答に何を含めるかを固定する。
5. **最後は必ず Opening a PR。** 全playbook共通の出口。

## 4. 完結した 1 単位: バグ修正の経路

| # | 手順 | 呼ばれるskill | 効いているprinciple |
|---|---|---|---|
| 0 | 目的と最小の変更を言い直す | （mode skill） | Laziness Protocol |
| 1 | **自分で**再現する。ユーザーに再現を頼まない | `control-ui` / `control-cli` | Fix Root Causes（Reproduce first）、Never Block on the Human |
| 2 | 原因を二分探索する。仮説を立て、実行時の証拠で消していく | `why`（回帰の履歴）、必要なら計測を追加 | Fix Root Causes、Attack the Premise |
| 3 | 修正を計画する。関数境界を越えるなら設計が先。実装は委譲 | `architect`、`poteto-agent` | Foundational Thinking、Guard the Context Window |
| 4 | **同じ面で**検証する。元の再現が通ること。「不確定」は合格ではない | `control-*` | Prove It Works |
| 5 | 失敗する再現 → 修正の順にコミットを積む | `tdd`（安いテスト経路があるときだけ） | Sequence Verifiable Units |
| 6 | PR を開く | Opening a PR、`/deslop`、`no-comments`、`technical-writing` | Minimize Reader Load |
| 返答 | 壊れていたもの、根本原因、修正、検証方法。失敗→成功の出力を逐語で貼る | `unslop` | Prove It Works |

この 1 本を読むと、pstack の全要素が揃う。入口、手順、skill呼び出し、principle、委譲、検証、出口、`Reply`。

## 5. 「1 つのprincipleに複数のskillが従う」という仮説について

読んだ限り、関係は 1 対多の木ではなく**多対多の網**。
- 1 つのplaybookが複数のprincipleを使う（バグ修正だけで 6 つ以上）。
- 1 つのprincipleが複数の場所から参照される（`sequence-verifiable-units` は bug-fix、feature、figure-it-out から）。
- skillはprincipleから導出されているというより、principleと並列に置かれ、playbookが両方を束ねる。

ただし仮説の芯は当たっている。全体を貫く 1 本の考えは確かにあり、それは個別のprincipleより上にある。
**「人間が後から見て信頼できる証拠を、最小の変更とともに残す」**。
- 再現してから直す（証拠が先）
- 証拠が支持する最小の変更だけ出荷する
- 失敗→成功の順にコミットする（履歴自体が証明になる）
- 返答に出力を逐語で貼る
- interrogate は実行で証明できた指摘だけ残す

24 のprincipleはこの 1 本を場面ごとに言い直したもの、と読める。

## 6. tstack への示唆

- 最初に作るべき最小単位は「mode skill 1 + playbook 1 + それが呼ぶskill 2〜3 + principle 3〜4」。バグ修正の経路がちょうどその大きさ。
- mode skillに判定表は要らない。名前の一覧と「todo に逐語コピー」「合わなければ設計する」の規約で足りる。
- playbookには必ず「`Reply`」を付ける。出力の形が固定されると、検証の有無が一目で分かる。
- Claude Code で動かすなら `pstack/docs/harness/claude-code.md` の対応表（`Task`→`Agent`、モデル名、パス）が参考になる。
