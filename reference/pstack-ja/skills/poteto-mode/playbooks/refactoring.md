### Refactoring

**契約はあなたが所有する。構造は変わる。振る舞いは変わらない。** 振る舞いを追加する Feature とも、振る舞いを正す Bug fix とも異なる。

整理の途中で欠けている feature や本物のバグが見つかったら、それを切り分け、固定した契約に対してまず構造の変更を出荷する。再設計は許されるが、そう名指しして Feature に振り分ける。大規模な、または横断的な構造の作業は **figure-it-out** skill に属する。この playbook は、的を絞った小規模から中規模の変更のためのものである。

1. まず振る舞いの契約を固定する。影響を受けるサブシステムを trace して契約を把握し、構造を動かす前に、現在の振る舞いを捉える characterization test、snapshot、または等価性ハーネスを書く。その領域にカバレッジがないなら、構造に触れる前にその固定を書く。型チェックと lint は固定ではない。
2. **principle-model-the-domain** に従い、コードに欠けている構造を名指しする。形がすでに明確で局所的なときは、退屈なコードはそのまま残す。作り変えは、間接参照を増やすのではなく、分岐や不正な状態を削除しなければならない。
3. 目標の形を名指しする。今日作るとしたら、モジュールの配置、型、コールグラフがどうあるべきかを述べる（**principle-foundational-thinking**、**principle-redesign-from-first-principles**）。目標が関数の境界を越えるなら、動かす前に形を決めるため **architect** skill を実行する。
4. 足す前に引く。新しい形を導入する前に、死んだコードを削除し、呼び出し元が 1 つだけのラッパーを畳み、冗長な validator を落とし、孤立した参照を取り除く（**principle-subtract-before-you-add**）。目標の形に到達する最小の変更を出荷する（**principle-laziness-protocol**）。「役に立つかもしれない」投機的な整理は revert する。
5. 振る舞いを保つ小さなステップで動かし、各ステップで固定を green に保つ。API の作り変えでは、同じ波の中ですべての呼び出し元を移行し、古い API を削除する（**principle-migrate-callers-then-delete-legacy-apis**）。互換性の shim も、新旧並行の経路も作らない。すべての rename を実際のファイルに照らして抜き取り確認する。rename は、文字列、文章、逆参照の中の使用箇所を黙って取りこぼす。機械的な編集は、設定済みの refactoring モデル（既定は `claude-opus-5-5-xhigh-fast`）を使う subagent に、具体的な範囲（ファイルパス、動かす名前、保つべき振る舞い）を付けて delegate する。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。
6. 「コンパイルが通る」ではなく、実際の成果物で振る舞いが変わっていないことを証明する（**principle-prove-it-works**）。より大きな作り変えでは、等価性チェックを実行する: 新旧の出力を diff するスクリプト、記録した baseline を新しいコードに対して再生すること、または関連する control skill による対応する surface での smoke 実行。
7. 変更が残す価値のあるものであることを確認する。成功の尺度は読み手の負荷の軽減である（**principle-minimize-reader-load**）。diff がどこかで読み手の負荷を下げていないなら、revert する。
8. 小さく順序付けられた commit に rebase する。引き算の commit、次に作り変え、その後に続く整理があればそれ。**sequence-verifiable-units** principle skill で形を整え、振る舞いを保つ各切片が次の前に green を保つようにする。**Opening a PR** を実行する。

**Reply:** 変わった構造、それを照らし合わせた固定、等価性の証明、読み手の負荷の差分、何を出荷し何を revert したか。新しい振る舞いはない。
