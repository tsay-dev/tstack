---
name: principle-separate-before-serializing-shared-state
description: 並行する処理が同じ更新先を共有するときに、分離と排他制御を選ぶ。
disable-model-invocation: true
user-invocable: false
---

# Separate Before Serializing Shared State

複数の処理が同じファイル、キー、レコードを更新する場合、共有する必要のある事実を特定する。

独立した結果なら、書き込み先を処理ごとに分け、読み取り時に集約する。同じファイルの別フィールドに書くだけでは、読み取り後の上書きで他の更新を失い得る。

一つの整合した状態が必要なら、単一の書き手、条件付き更新、トランザクション、ロックなどで更新を制御する。並行したときに更新の欠落や二重適用を防げることを確認する。
