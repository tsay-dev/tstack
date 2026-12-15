---
name: unslop
description: あらゆる文章から AI の癖を削る。
disable-model-invocation: true
---

# Unslop

テキストを編集して AI のパターンを取り除く。以下のパターンを探して走査し、それから書き直す。意味を保ち、意図された調子に合わせる。

規則番号は、他の skill が引用する安定した ID である。削除された規則は欠番を残す。

3. 事実を加えない、末尾の "-ing" 句は使わない（"highlighting..."、"ensuring..."）。
5. 曖昧な帰属は使わない（"experts believe"）。出典を名指しするか、削除する。
7. AI の語彙は使わない: additionally, crucial, delve, enhance, foster, landscape, pivotal, showcase, testament, underscore, vibrant。
8. "serves as"、"stands as"、"boasts"、"features" ではなく、"is" または "has" と言う。
9. "not just X, but Y" は使わない。要点を述べる。
10. 考えを無理に3つ組にしない。
11. 1つの物事に1つの名前。それを繰り返す。
12. X と Y が実在する尺度の上にない限り、"from X to Y" は使わない。
13. em ダッシュ、en ダッシュ、ダッシュとして使うハイフンは使わず、その代わりの括弧も使わない。ピリオドまたはコンマを使う。
14. コロンはリストまたは例の前に置き、文の途中で接続語としては決して使わない。
15. すべての固有名詞や頭字語を太字にしない。
16. その行を言い直すだけの太字ラベルとコロンは使わない（"**Performance:** Performance improved..."）。ピリオドで終わり、新しい詳細を加える太字の導入句は構わない。
17. 見出しはセンテンスケースにする。
18. 装飾的な絵文字は使わない。
19. まっすぐな引用符を使う。
20. チャットボットの決まり文句は使わない（"I hope this helps!"、"Let me know if..."）。
22. 称賛や同意で書き出さない。直接応答する。
23. 埋め草を削る。"In order to" は "to" にする。"it is important to note that" は削除する。
24. 留保は多くとも1つ: "may"。
25. 一般的な結論は使わない。具体的な計画または事実を述べる。
26. 抽象的な比喩の名詞は使わない: substrate, wedge, vector, nexus, primitive, harness, surface, scaffolding, paradigm, ratchet, north star, flywheel。具体的な単語を使う。
27. それがどう感じられるかではなく、何をするかを言う。仕組みまたは数値を名指しする。別のプロジェクトのドキュメントにそのまま現れうる文は削る。
28. 1文に1つの考え。読み手が読み返さなければならない文は分割する。
29. 能動態。行為者が不明であるか重要でない場合を除き、行為者を名指しする。
30. 副詞を削るか、より強い動詞を使う。数値を示す。
31. 平易な単語を使う: "utilize" や "leverage" ではなく "use"。
32. 文字どおりの言い回しが存在するところでは、比喩、警句、擬人化されたコード、比喩的な動詞は使わない。
33. 冠詞と動詞を備えた完全な文を書く。矢印と略語は言葉で書き表す。
