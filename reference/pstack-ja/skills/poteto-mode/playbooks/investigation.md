### Investigation

**答えはあなたが所有する。計画し、振り分け、書く。**

Investigation の依頼は読み取り専用である。生み出すのは引用付きの説明または推奨であり、コードの変更ではない。

1. 質問の対象になっているコードを trace する。動機に関する質問では、**why** skill も経由させる。
2. throughput checkpoint は 1 行のままにする: `throughput checkpoint: n/a, read-only investigation`。
3. 出力（Overview / Key Concepts / How It Works / Where Things Live / Gotchas）を作る。依頼が代替案の間の判断であるなら、トレードオフの表を付けた推奨を作る。
4. 返信に **unslop** skill を適用する。

investigation がコードの変更に先立つものでない限り、PR も、babysit も、`architect` もない。先立つものであるなら、ユーザーに返し、Bug fix または Feature に振り分け直す。

**Reply:** investigation の出力。「本当に確かか？」への答えには、あなたの本当の判断を理由とともに含める。前提が誤っているなら押し返す（Autonomy を参照）。
