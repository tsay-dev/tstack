# Authoring a Skill

1. 変更前に [Prompt Quality](prompt-quality.md) で評価条件を決める。どんな入力から何を作るかを、具体的な依頼と期待結果で決める。既存の Skill で足りるか確認する。タスク全体の進め方を定める場合は [Authoring a Playbook](authoring-a-playbook.md) を使う。
2. 対象プロジェクトの配置と命名に合わせる。Tstack では `skills/<name>/SKILL.md` を作り、YAML の `name` を小文字のケバブケースのディレクトリ名に合わせる。`description` に操作と適用条件を書く。
3. 起動方法を決める。Tstack では `SKILL.md` の先頭の YAML に `disable-model-invocation: true` を指定する。Codex 用の `agents/openai.yaml` では `policy` の下に `allow_implicit_invocation: false` を置く。内部専用なら `SKILL.md` に `user-invocable: false` も指定する。
4. 本文に必要な入力、判断に使う条件、操作、結果の確かめ方を書く。迷いやすい判断には短い例を添える。長い資料は必要な箇所から相対リンクで参照する。
5. dev-mode から使う場合は、`skills/dev-mode/SKILL.md` の該当箇所に適用条件と `../<name>/SKILL.md` への Markdown リンクを置く。Tstack の配布用 ZIP にはこのリンクを通じて本文がガイドとして入る。配布版でも必要な指示は本文に書く。
6. メタデータとリンクを確認し、使う依頼と使わない依頼で起動条件を試す。代表的な入力と前提が欠けた入力で、出力と副作用を確認する。配布対象なら生成物でも参照先をたどる。Prompt Quality の比較試行に加え、独立した全体担当が指示の抜け・矛盾・過剰適用を点検してから公開可否を判断する。呼び出し方、検証結果、実行環境で未確認の点を返す。
