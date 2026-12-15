# pstack の設計思想を理解する

tstack を作る前に、poteto の pstack が「何を」「なぜ」そう作っているかを整理したノート。
一次情報: `cursor/plugins` リポジトリの `pstack/`（README、`docs/guide/`、`skills/poteto-mode/`、各 `principle-*` skill、`automate-me`）。2026-12-15 時点の main を読んだ。

## 1. 出発点となる主張

> if you want to go fast, go deep first.

- AI はスロップ（量だけの低品質コード）を書きがち。pstack の目的は LOC を増やすことではなく、**少なく、質の高いコードを書くこと**。
- 1 体のエージェントを深く信頼できれば、**恐れずに並列化できる**（fearless parallelism）。
- つまり因果は **品質 → 信頼 → 並列化 → 速度**。速度は目的ではなく結果。

## 2. 構造（5 つの層）

| 層 | 実体 | 役割 |
|---|---|---|
| 入口 | `/poteto-mode` | 唯一の正面玄関。タスクを判定してplaybookへ振り分ける |
| 手順 | 22 のplaybook（bug-fix, feature, refactoring…） | タスク種別ごとの手順と「完了」の定義。起動時に todo へそのまま複写する |
| 動詞 | 約 40 のskill（how, why, architect, arena, swarm, interrogate, unslop…） | 再利用可能な操作。playbookの各ステップから呼ばれる |
| 語彙 | 24 のprinciple（1 principle = 1 skill） | 判断基準。名前で参照でき、人間がエージェントを操縦する言葉になる |
| 自己改善 | reflect / correct / no-prose / automate-me / eval | 失敗の履歴からskillやリポジトリを直すループ |

加えて、委譲先が同じルールを読むための `poteto-agent` ラッパーと、役割ごとのモデル割当（`setup-pstack`）がある。

## 3. 本質だと読んだ 8 つの考え方

### A. 厳密さはプロンプトではなく構造が運ぶ
「Your words carry the intent, and the skill carries the rigor.」
人間は目的と完了条件だけを言う。手順はplaybookが持つ。だから `do it` や `continue` だけで動く。手順を todo に**逐語コピー**させるのは、手順が会話の中で崩れるのを防ぐため。

### B. 主張より証拠
- 完了は本物の成果物で確認する（Prove It Works）。「コンパイルが通った」は証拠ではない。
- バグ修正では「出荷する全行が実行時の証拠に結びつく」。「効くかも」は仮説であり出荷しない。
- 返答の各主張に measured / inferred / guess のラベルを付ける。
- 「自分で実行できるチェックを人間に渡さない」。
- interrogate は複数モデルにレビューさせ、**実行で証明された指摘だけ**残す。

### C. 引き算への偏り
Laziness Protocol、Subtract Before You Add、no-comments、no-prose、unslop。
計画skillすら持たない（「最良の仕様はコード」）。コードも文章も、少ないほうが読み手の負荷が下がる。

### D. 教訓は文章ではなく構造に埋め込む
同じ指摘を 2 回したら、それは仕組みで直す対象。強い順に:
1. アーキテクチャやデータ構造で不可能にする
2. 型・lint・CI で止める
3. テストで捕まえる
4. ドキュメントやルールに書く（スキップされても何も壊れないので最後）

「指示文は症状」。pstack 自身もこの考えを自分に適用していて、`/no-prose` は盲検アブレーションで効果のない文章を削除する。

### E. 人間は非同期の監督者
- 可逆な作業は聞かずに進め、結果を見せる（Never Block on the Human）。
- 止まるのは不可逆な操作だけ（force-push、デプロイ、データ削除、顧客への送信）。
- 「No is an acceptable answer」。迎合より率直さ。

### F. 委譲の規律
- メインのチャットがplaybook・todo・全subagentを所有する。subagentの成果も自分のものとしてレビューする。
- 大量の読み込みはsubagentへ。メインには要約だけ（Guard the Context Window）。
- 再試行は**新しい**subagentに、元の指示と前回報告を渡す。
- 役割ごとにモデルを明示。セカンドオピニオンは「同じプロンプトを別ベンダーのモデルで」。
- 委譲先は必ず同じルールファイルを最初に読む（`poteto-agent`）。ルールの伝播を仕組みで保証している。

### G. principleは「操縦用の語彙」
principleは呼び出すものではなく、名前で指すもの。「use subtract before you add」の一言が、段落の指示より正確に方向を変える。
ただし、principleを引用するときは**それで変わった判断**も書かせる。判断のない引用は「名前だけ出して適用していない」とみなす。

### H. 自分のスタイルは宣言せず、履歴から掘り出す
- `/automate-me` は過去の会話ログを分割して並列に採掘し、複数スライスで現れたパターンだけを採用して `<name>-mode` を作る。
- `/correct` は「2 回起きたら 1 クラス」として、リポジトリ側を直す。
- skill変更は実験として扱い、盲検 eval で確かめる（候補エージェントに eval だと知らせない）。
- タスクの途中でskillを直さない。別 PR にする。

## 4. tstack への示唆

1. **poteto-mode をコピーしない。** README 自身が「poteto-mode is my style」と言い、ガイドは「Start smaller than you think」と言う。pstack の価値は個々のルールより、「入口・手順・語彙・自己改善」という**骨格**にある。
2. **最小構成から始める。** 入口 1 つ + playbook 2〜3 個 + 自分が本当に繰り返しているprinciple数個。失敗が 2 回出たら追加する。
3. **ルールは自分の履歴から取る。** 書きたいルールではなく、実際に何度も言っている訂正を集める。
4. **文章より仕組み。** tstack に入れるものは、まず lint・スクリプト・テストにできないか考える。
5. **変更は検証してから入れる。** 自分のskillを変えたら、変更前後で同じタスクを比べる。

## 5. 自分に問うべき問い

- 自分がエージェントに**一番よく繰り返す訂正**は何か（上位 3 つ）。
- 自分にとっての「完了」の証拠は何か（実機確認、テスト、数値、スクショ）。
- 自分が止めてほしい「不可逆」の境界はどこか。
- 自分のタスクの大半はどの種類か（調査 / バグ / 機能 / リファクタ / 運用 / 文書）。
- どのハーネスで動かすか（Claude Code / Cursor / 両方）。
