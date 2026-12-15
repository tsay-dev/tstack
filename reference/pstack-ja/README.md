# pstack 日本語訳（参照用）

poteto（Lauren Tan）の pstack を、構成と粒度を確認するために日本語訳したもの。tstack の一部ではなく、設計の参考資料として置く。

- 原典: <https://github.com/cursor/plugins/tree/main/pstack>
- 版: pstack 0.15.51、コミット `7ec19946f5c1ff5b82155f0b52f60f3c57781abe`（2026-12-14）
- ライセンス: MIT（[LICENSE](./LICENSE)、Copyright (c) 2026 Lauren Tan）
- 訳の方針: 全文を忠実に訳す。skill 名、playbook 名、principle 名、コマンド、パス、モデル名は原文のまま。frontmatter は `description` だけ訳す。
- 訳していないもの: `README.md`、`docs/guide/`、`docs/harness/`、`automations/benny/`、各 skill の `references/`（`poteto-mode/references/bugbot-triage.md` を除く）、`scripts/`（コード）。

機械翻訳に近い作り方をしているので、正確な文言が必要なときは原典を読む。

`skills/poteto-mode/SKILL.md` だけは、読みやすさを優先して訳し直した版である。原文の圧縮された表現を平易な文に開き、見出しと principle の分類に日本語の説明を括弧で添え、長い段落を 1 か所で 2 つに分けている。内容の追加や削除はしていない。逐語に近い訳は git の履歴にある。

## 1. 全体の構成

```text
pstack/
  plugin.json                       プラグインの定義（名前、版）
  agents/
    poteto-agent.md                 delegate 用の subagent 定義
    comment-sicko.md                コメントをレビューする読み取り専用の subagent 定義
  skills/
    poteto-mode/                    mode skill（入口）
      SKILL.md                      Non-negotiables / Principles / Autonomy / Subagents / Writing the reply / Playbooks
      worker.md                     すべての subagent が最初に読む共通ルール
      playbooks/<title>.md          playbook ×22
      references/bugbot-triage.md
      scripts/                      PR 監視や worktree 監査のスクリプト
    principle-<title>/SKILL.md      principle skill ×24
    <name>/SKILL.md                 その他の skill ×35
  automations/benny/                Cursor 専用の自動化パック（未訳）
  docs/                             ガイドとハーネス対応表（未訳）
```

## 2. 粒度（原文のバイト数）

| 種類 | 数 | 最小 | 中央値あたり | 最大 |
|---|---|---|---|---|
| mode skill | 1 | — | 11.2KB | — |
| playbook | 22 | 0.8KB（authoring-a-skill） | 約1.8KB | 6.8KB（autopilot-full） |
| principle skill | 24 | 0.4KB（exhaust-the-design-space） | 約0.9KB | 1.4KB（test-behavior-not-implementation） |
| その他の skill | 35 | 0.3KB（bro） | 約4KB | 16.0KB（poteto-help） |
| subagent 定義 | 2 | 1.4KB | — | 2.2KB |

playbook の番号付き手順は 4〜8 個が大半。`babysit` と `opening-a-pr` は番号なしの散文。

## 3. frontmatter

62 ファイル（skill 60 + subagent 2）で使われているキー。

| キー | 件数 | 用途 |
|---|---|---|
| `name` | 62 | 識別子 |
| `description` | 62 | いつ使うかの説明 |
| `disable-model-invocation: true` | 59 | エージェントが自動で読み込まない。`/name` か、他のファイルからの名指しでだけ読まれる |
| `paths` | 1 | `typescript-best-practices` だけ。`.ts` / `.tsx` に結びつける |
| `icon` / `color` | 各1 | `poteto-mode` だけ。Cursor の表示用 |
| `model` | 1 | `poteto-agent` だけ |

`SKILL.md` と `name` / `description` の frontmatter は、Claude Code、Codex、Cursor に共通する skill の形式。それ以外のキーと subagent 定義の書式はハーネスごとに差がある。pstack は Cursor の名前で書かれ、Claude Code 向けには対応表（原典の `docs/harness/claude-code.md`）と生成された複製で対応している。

## 4. 呼び出しの書き方

呼び出しは仕組みではなく、文章中の名指しで行う。

| 呼び出し | 書き方の例 |
|---|---|
| mode skill → playbook | 「Match the task to a playbook and open its steps at `playbooks/<title>.md`」 |
| mode skill → skill | Non-negotiables の「Across a function boundary → **architect**」 |
| mode skill → principle | Principles 節の index。適用するときに leaf を読む |
| playbook → skill | 「`architect` first」「See the **tdd** skill」 |
| playbook → principle | 「the **sequence-verifiable-units** principle skill」 |
| playbook → playbook | 「Run **Opening a PR**」 |
| skill → skill | 「run the **arena** skill」、または相対リンク `[x](../x/SKILL.md)` |
| skill → principle | 「(the **prove-it-works** principle skill)」 |
| → subagent | `subagent_type: "poteto-agent"`。kickoff の1行目は `Read <path>/worker.md before anything else.` |

mode skill は冒頭で「同梱の skill はこのファイルから `../<name>/SKILL.md` にある」と宣言し、名前からパスを引けるようにしている。

## 5. playbook が呼ぶもの

原文の参照を機械的に抽出した表。

| playbook | 大きさ | 手順数 | 呼ぶ skill | 引用する principle |
|---|---|---|---|---|
| [investigation](./skills/poteto-mode/playbooks/investigation.md) | 0.9KB | 4 | architect, unslop, why | — |
| [bug-fix](./skills/poteto-mode/playbooks/bug-fix.md) | 2.3KB | 6 | architect, interrogate, tdd, why | sequence-verifiable-units |
| [perf-issue](./skills/poteto-mode/playbooks/perf-issue.md) | 1.5KB | 6 | architect, benchmark-checklist | sequence-verifiable-units |
| [hillclimb](./skills/poteto-mode/playbooks/hillclimb.md) | 4.5KB | 8 | benchmark-checklist, show-me-your-work | build-the-lever, guard-the-context-window, laziness-protocol, prove-it-works, separate-before-serializing-shared-state, sequence-verifiable-units |
| [runtime-forensics](./skills/poteto-mode/playbooks/runtime-forensics.md) | 1.3KB | 5 | — | guard-the-context-window |
| [trace-forensics](./skills/poteto-mode/playbooks/trace-forensics.md) | 1.8KB | 6 | — | guard-the-context-window |
| [feature](./skills/poteto-mode/playbooks/feature.md) | 2.8KB | 8 | architect, arena, interrogate | model-the-domain, separate-before-serializing-shared-state, sequence-verifiable-units |
| [refactoring](./skills/poteto-mode/playbooks/refactoring.md) | 3.2KB | 8 | architect, figure-it-out | foundational-thinking, laziness-protocol, migrate-callers-then-delete-legacy-apis, minimize-reader-load, model-the-domain, prove-it-works, redesign-from-first-principles, sequence-verifiable-units, subtract-before-you-add |
| [prototype](./skills/poteto-mode/playbooks/prototype.md) | 2.2KB | 6 | architect | exhaust-the-design-space |
| [visual-parity](./skills/poteto-mode/playbooks/visual-parity.md) | 1.2KB | 5 | — | separate-before-serializing-shared-state |
| [authoring-a-skill](./skills/poteto-mode/playbooks/authoring-a-skill.md) | 0.8KB | 4 | — | encode-lessons-in-structure |
| [eval](./skills/poteto-mode/playbooks/eval.md) | 4.2KB | 7 | arena | — |
| [babysit](./skills/poteto-mode/playbooks/babysit.md) | 1.8KB | 散文 | — | — |
| [shipping](./skills/poteto-mode/playbooks/shipping.md) | 4.4KB | 6 | — | — |
| [autonomous-run](./skills/poteto-mode/playbooks/autonomous-run.md) | 2.0KB | 6 | show-me-your-work | sequence-verifiable-units |
| [autopilot-full](./skills/poteto-mode/playbooks/autopilot-full.md) | 6.8KB | 7 | ketchup, no-comments, show-me-your-work, swarm | — |
| [autopilot-stack](./skills/poteto-mode/playbooks/autopilot-stack.md) | 0.9KB | 2 | — | — |
| [session-pickup](./skills/poteto-mode/playbooks/session-pickup.md) | 1.8KB | 5 | — | guard-the-context-window, prove-it-works |
| [pause-safely](./skills/poteto-mode/playbooks/pause-safely.md) | 1.1KB | 4 | — | — |
| [multi-phase-plan](./skills/poteto-mode/playbooks/multi-phase-plan.md) | 1.5KB | 5 | — | sequence-verifiable-units |
| [worktree-cleanup](./skills/poteto-mode/playbooks/worktree-cleanup.md) | 2.9KB | 6 | — | build-the-lever, encode-lessons-in-structure, guard-the-context-window, prove-it-works |
| [opening-a-pr](./skills/poteto-mode/playbooks/opening-a-pr.md) | 0.8KB | 散文 | — | — |

## 6. skill が呼ぶもの

他を呼ぶ skill だけを載せる。載っていない skill（`why`、`how`、`unslop`、`tdd`、`swarm`、`bro` など）は何も呼ばない。

| skill | 呼ぶ skill | 引用する principle |
|---|---|---|
| architect | arena | — |
| arena | — | prove-it-works, redesign-from-first-principles, separate-before-serializing-shared-state |
| interrogate | arena, in-your-own-words | — |
| figure-it-out | architect, arena, show-me-your-work | encode-lessons-in-structure, foundational-thinking, laziness-protocol, never-block-on-the-human, prove-it-works, separate-before-serializing-shared-state, sequence-verifiable-units |
| blast-radius | arena, how, unslop, why | — |
| teach | how, unslop, why | — |
| no-comments | architect, why（subagent: comment-sicko） | fix-root-causes, redesign-from-first-principles |
| no-prose | （playbook: eval） | encode-lessons-in-structure |
| show-me-your-work | unslop, why | encode-lessons-in-structure |
| typescript-best-practices | — | boundary-discipline, type-system-discipline |
| ketchup | bro | — |
| ketchup-video | ketchup | — |
| recall | automate-me, unslop | — |
| automate-me | unslop | — |
| technical-writing | unslop | — |
| create-verification-skill ⇄ maintain-verification-skill | 互いを参照 | — |
| create-formal-verification-skill ⇄ maintain-formal-verification-skill | 互いを参照（create は statechart も） | — |
| poteto-help | ほぼ全 skill（案内役のため） | prove-it-works |
| setup-pstack | モデルを使う skill 8個（設定の説明のため） | — |

## 7. 読む順番

1. [skills/poteto-mode/SKILL.md](./skills/poteto-mode/SKILL.md)（mode skill）
2. [skills/poteto-mode/worker.md](./skills/poteto-mode/worker.md) と [agents/poteto-agent.md](./agents/poteto-agent.md)（subagent）
3. [bug-fix](./skills/poteto-mode/playbooks/bug-fix.md) と [feature](./skills/poteto-mode/playbooks/feature.md)（playbook の典型）
4. bug-fix が呼ぶ [why](./skills/why/SKILL.md)、[architect](./skills/architect/SKILL.md)、[tdd](./skills/tdd/SKILL.md)、[interrogate](./skills/interrogate/SKILL.md)
5. [principle-fix-root-causes](./skills/principle-fix-root-causes/SKILL.md)、[principle-prove-it-works](./skills/principle-prove-it-works/SKILL.md)、[principle-sequence-verifiable-units](./skills/principle-sequence-verifiable-units/SKILL.md)
6. [figure-it-out](./skills/figure-it-out/SKILL.md)（合う playbook がないときの設計）
