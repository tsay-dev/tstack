# 用語（pstack の実際の呼び方）

このリポジトリの文書と会話では、pstack が自分で使っている用語をそのまま使う。

| 用語 | 意味 | pstack での出どころ |
|---|---|---|
| mode skill | `/poteto-mode` のこと。入口であり、playbook と skill へ route する | README「the mode skill」「default entry point」、ガイド「the front door」 |
| Non-negotiables | mode skill 内の節。trigger（状況）→ 行き先の一覧 | `poteto-mode/SKILL.md` |
| Principles（index） | mode skill 内の節。各 principle の名前と適用条件 1 行 | 同上「inline Principles index」 |
| Autonomy / Subagents / Writing the reply / Playbooks | mode skill の残りの節 | 同上 |
| playbook | タスク種別ごとの手順。`playbooks/<title>.md` | README「twenty-two playbooks」 |
| `Reply` | 各 playbook 末尾の、返答に含める内容の指定 | 各 playbook の `**Reply:**` |
| skill | `skills/<name>/SKILL.md`。`/name` で呼ぶ | README |
| routed workflow skill | mode skill が route する先の skill（`interrogate`、`swarm` など） | `poteto-mode/SKILL.md` Subagents 節 |
| principle skill | 1 principle = 1 skill。`principle-<title>` | README「twenty-four short skills, one principle each」 |
| leaf | principle skill の本体ファイル。index に対する語 | 「Read the leaf skill in full」 |
| subagent / delegate | 委譲先のエージェント | `poteto-agent.md` |
| `poteto-agent` | delegate 用の `subagent_type` | 同上 |
| kickoff / brief | subagent に渡す最初の指示 | `worker.md`、mode skill |
| `worker.md` | すべての subagent が最初に読む共通ルール | mode skill |
| operator | 作業全体の依頼主である人間 | `worker.md` |

注: これまでの文書で使った「ルーター」「合成スキル／基本スキル」「イベント単位」は説明のための造語で、pstack の用語ではない。pstack は skill を上下に分類していない。
