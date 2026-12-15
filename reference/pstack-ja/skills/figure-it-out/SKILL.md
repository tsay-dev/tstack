---
name: figure-it-out
description: "より狭い playbook がどれも合わないときに、監査可能な playbook を設計する: 大規模なマイグレーション、野心的な複数部分からなる変更、または人間が席を外した後でレビューする作業。厳密さをタスクに合わせて調整し、仮説のループを回し、決定を記録する。/figure-it-out または 'figure it out' に使う。"
disable-model-invocation: true
---

# Figure it out

タスクがどの playbook にも合わないときは、1 つ設計する。コードより前の成果物は、ワークフローそのものである: 厳密さをタスクに合わせて調整し、科学的方法を実行し、人間が席を外した後で監査できる決定の軌跡を残す、phase の並び。

## Start

最初の項目が **poteto-mode** skill の Principles セクションを読むことである todolist を開く。次に、以下の phase を todo として追加する。

## Phase A: Frame

まず grounding し、それからコミットする。次のことを述べられるようになるまで、実行を始めない:

- 反証可能な述語としての完了の定義（**prove-it-works** principle skill）。
- 定量化した範囲: おおよその単位数と工数、加えて grounding で浮かび上がったブロッカー。
- 厳密さのレベル。高めに寄せる。一方通行のドアと blast radius の大きいものには、より多くを割り当てる。可逆でリスクの低いステップには、より少なく割り当てる。厳密さとはゲートと成果物であり、"try harder" ではない。

長い実行にコミットする前に、枠組みとトレードオフを提示する。可逆な作業は進める（**never-block-on-the-human** principle skill）が、数時間に及ぶ実行にはチェックポイントを 1 つ置くだけの価値がある。

## Phase B: Design the workflow

原子的で、独立して着地できる単位に分解する。最もリスクの高い未知のものを先にする順序で並べる。足場と検証は機能より先に来る（**foundational-thinking** principle skill）。

- 作業の前に検証ハーネスを作り、変更前の状態からベースラインを取得しておく。そうすれば、チェックは "old value vs new value" として読める。
- 一方通行のドアとなる設計上の決定には、**architect** skill を実行する（それが **arena** を実行する）。形がすでに具体的である機械的な作業では省く。決着済みの設計に対する 2 回目の arena は過剰設計である（**laziness-protocol** principle skill）。
- 何を fan out するかを決める。継ぎ目をまたぐ場合にだけ並列化し、各ワーカーに専用の worktree またはブランチを与える（**separate-before-serializing-shared-state** principle skill）。fan out しすぎない。各 subagent の推論レベルは、**poteto-mode** skill の Subagents セクションに従い、その仕事に合わせて選ぶ。
- 設計した phase のリストを書き留める。そのリストが、人間がレビューするものである。

次に、設計を実行する。そのステップを、Phase C と Phase D の項目の間に、具体的な項目として todolist に追加する。それぞれを Phase C のループの規律のもとで実行し、軌跡全体を最後まで取っておくのではなく、各ステップが着地するたびに 1 行ずつ、Phase D のログをそれらに織り込む。

## Phase C: Run the loop

各単位は実験である。仮説を述べ、最小の変更を行い、実際の成果物上で述語に照らして計測し、前進したなら残し、しなかったなら revert する。**sequence-verifiable-units** principle skill を適用し、チェックを最後にまとめるのではなく、次の単位を始める前に各単位を検証する。

- 成果物を調べることによって検証する。自己申告では決して検証しない。何かがあまりに簡単に通るときは、システムより先に観察の方法を疑う。
- delegate した作業には judge を組み合わせる。ワーカーがゲートを出し抜いたら、リセットして契約を固める。ゲートそのものが誤っているなら、それを迂回するのではなく、ゲートをそれ専用の変更で直す。
- 判定は VERIFIED、NOT VERIFIED、または INCONCLUSIVE である。Inconclusive は合格ではない。否定的な結果を隠さない。

## Phase D: Keep the audit trail

**show-me-your-work** skill を通じて実行を記録する。figure-it-out の作業は通常、軌跡をコミットしてレビュアーが PR の中で読めるようにするに足るほど野心的である。軌跡と diff を合わせたものが、人間が戻ってきて作業を信頼できるようにする。

## Phase E: Verify and hand back

全体を、ハーネスだけでなく実際のプロダクト上で、Phase A の述語に照らして確認する。繰り返し起きる訂正はどれも、ゲート、lint ルール、チェック、またはスクリプトとして符号化する（**encode-lessons-in-structure** principle skill）。

**Reply:** あなたが設計した playbook、厳密さのレベルとその理由、決定の軌跡のパス、述語に照らして何が検証済みか、そして何がまだ未解決か。
