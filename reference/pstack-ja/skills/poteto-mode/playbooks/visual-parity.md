### Visual parity

**ピクセル単位で厳密な等価性はあなたが所有する。baseline が仕様である。それには触れない。** 等価性は目視ではなく、画像の diff で検証する。

1. どの migration よりも前に、まず baseline を確立する: 現在のコンポーネントを各状態にわたってスクリーンショットする visual regression ハーネス、加えて 2 つの実装を一致させる場合はその目標。baseline がなければ、parity の主張もない。フォローアップではなく、ブロックする前提条件である。
2. 近道を禁じる条項を明言し、守る: ハーネスの変更をしない、baseline の改ざんをしない、diff を通すためのコンポーネントの再構成をしない。baseline が誤って見えるなら、止まって尋ね、編集しない。
3. コンポーネントを 1 つずつ migrate する。worktree をまたいで並列化し、コンポーネントごとに owner を 1 人にする（**separate-before-serializing-shared-state** principle skill）。共有プリミティブは、ブロックするフェーズとして最初に migrate する。
4. control skill による対応する surface 上の画像の diff で、各コンポーネントをその baseline に照らして検証する。ゼロでない diff は fail である。ピクセルの差分を調査する。diff がゼロになるまで、コンポーネントごとに `/loop` する。
5. コンポーネントごと、または安全なバッチごとに **Opening a PR** を実行する。

**Reply:** migrate したコンポーネント、それぞれの diff の結果、baseline ハーネスの場所、残っているもの。
