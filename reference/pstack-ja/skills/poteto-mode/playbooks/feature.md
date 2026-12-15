### Feature

**設計はあなたが所有する。計画し、レビューし、検証する。** 実装は delegate する。主導権を保つ。

1. 影響を受けるサブシステムを trace する。
2. 形を決めるために `architect` を行う。
3. throughput checkpoint を 4 つの todo 項目として書く。本当に当てはまらない次元（単一ファイル、展開なし）は、項目を落とさず `n/a: <reason>` を付けて残す:
   - **ブロックする最初のステップ。** ゲートは展開の前に走る。
   - **独立した作業の流れ。** 互いに素なファイル、サービス、レイヤーは並列化する。共有される書き込みは直列化する。
   - **共有される可変状態。** 既定では対象を分割する（**separate-before-serializing-shared-state** principle skill）。直列化するのは本物の不変条件のためだけにする。
   - **最小の安全な分解。** worker 1 人が最善なら、その理由を挙げる。
4. コードを書く作業は、設定済みの feature モデル（既定は `claude-opus-5-5-xhigh-fast`）を使う subagent に、具体的な範囲（ファイルパス、名前を付けたデータの形と **principle-model-the-domain** に従ったその組織構造、散在する boolean ではなく state machine、分岐ではなく table/registry、繰り返される形の仮定ではなく型付きモデルを、delegate 先がロジックを書く前に選んだもの、および成功基準）を付けて delegate する。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。実装に複数の妥当な形（エラー処理、抽象化レイヤー、テスト構造）がありうるときは、代わりに **arena** skill を通じて delegate し、runner が代替案を表に出し、cross-judge が選択を守るようにする。必須: 理由を付けて省くという逃げ道はなく、Laziness Protocol もこれを上書きしない（得られるのはレビューの分離であり、節約される行数ではない）。起動を禁じられた subagent は、同じレビューの分離を保って diff を直接所有することでこれを満たす。入れ子の agent を待つ「standing by」の返信はしない。外科的な編集を行い、上流由来のファイルはソースに照らして再確認する。共有プリミティブの改善はすべての利用側に移植し、それぞれを検証する。惜しまず commit する。
5. 対応する surface で検証する。「Inconclusive」や誤った surface は pass ではない。それを指摘する。
6. 小さく順序付けられた commit に rebase する。フォローアップは stack する。
   **sequence-verifiable-units** principle skill を使い、小さな単位ごとに、次の前にビルドし、検証し、commit する。
7. 設計に異論があるなら、出荷の前に `interrogate` を行う。
8. **Opening a PR** を実行する。

コードが結合した作業（1 つの feature、1 つの migration）は、checkpoint をインラインで持たせた 1 人の owner に渡す。その owner は、ブロックするフェーズの後に内部で展開する。親レベルの展開は、独立した成果物を生む切り分け（監査、サブシステム横断の調査、競合する実験）のためのものである。フェーズの境界で checkpoint を書き直す。割り込みを連鎖させるのではなく、新しい owner を起動する。

**Reply:** 何を作ったか、何を選びなぜそうしたか、throughput checkpoint、未決の判断。設計の代替案は表にする。
