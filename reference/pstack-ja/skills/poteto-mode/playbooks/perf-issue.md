### Perf issue

**測定の筋書きはあなたが所有する。計画し、レビューし、数値を検証する。** すべての修正を測定に結び付け、測定する代わりにソースを読むことはしない。

1. 対応する control skill で baseline の trace を取得する。baseline と以降の各数値を **benchmark-checklist** skill で精査する。
2. 仮説の根拠とするためにコードを trace する。まず実行せずに性能の上限を主張しない。
   性能のマントラを、最も安価なものから順に試す:
   1. やらない。結果を何も使っていない作業は、安くするのではなくやめる。
   2. やるが、二度はやらない。
   3. やる量を減らす。
   4. 後でやる。
   5. 見られていないときにやる。
   6. 並行してやる。
   7. より安くやる。

   先のマントラで目標値に達したら、止まる。
3. trace から修正を計画する。関数の境界を越えるなら、まず `architect` を行う。実装は、設定済みの perf-issue モデル（既定は `claude-opus-5-5-xhigh-fast`）を使う subagent に delegate する。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。diff をレビューする。修正後の trace を取得する。
   **sequence-verifiable-units** principle skill を適用し、次を試す前に各試行を検証する。
4. 成果物を解析して比較する（JSON を sqlite へ、diff）。「Inconclusive」や誤った surface は pass ではない。それを指摘する。
5. PR で測定を引用する。
6. **Opening a PR** を実行する。

一度きりの修正ではなく、指標に対する持続的な改善には、Hillclimb playbook（`playbooks/hillclimb.md`）を使う。

**Reply:** baseline の数値、修正後の数値、差分、成果物のパス。
