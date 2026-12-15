### Opening a PR

他のすべての playbook の最後に呼び出される。

trunk から切った git worktree で作業し、無関係な作業をそこに入れない。小さく着地可能な commit に rebase する。commit の前に、`cursor-team-kit` の `/deslop` を diff に対して実行する。

タイトル: `type(scope): subject`。変更を担う実在のシンボルがあるときはそれを名指しする。本文: 40 行未満の 1 分間のブリーフィングとし、次の `##` 見出しをこの順で置き、空のものは落とす: `## Why`、`## What changed`、`## Scope`、`## Tradeoffs`（そうしなければレビュアーが尋ねるであろう、却下した代替案だけ）、`## Blast Radius`、`## Verification`。

フォローアップは base ブランチで stack する。PR は、実行の PR ツールを通じて `draft: false` で ready として開く。それがない場合は、`--draft` なしの `gh pr create` を使い、Origin の CLI がリポジトリを解決するときは `origin pr create --status open` を使う。PR を開いても babysit は始まらない。
