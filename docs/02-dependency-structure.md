# 層の依存関係と、この構成になっている理由

`01-routing-and-one-path.md` の続き。「mode skill > playbook > skill > principle」という層のイメージを、pstack の実ファイルの相互参照を抽出して検証した。2026-12-15 時点の `cursor/plugins` main。

## 1. 各層が答える問い

| 層 | 答える問い | 変わる理由 | クリーンアーキテクチャでの対応 |
|---|---|---|---|
| mode skill | これはどの種類の仕事か。常に守ることは何か | タスク種別が増えたとき | コントローラー / ディスパッチャー |
| playbook | どの順番でやり、何をもって完了か | その仕事の進め方が変わったとき | ユースケース |
| skill | この操作はどうやるか | 技法が変わったとき | 再利用されるサービス |
| principle | 手順に書いていない場面でどちらを選ぶか | ほぼ変わらない | ドメインルール（最内周） |

分ける理由は 4 つ。
1. **文脈の節約。** 必要になったものだけ読む。mode skillは索引だけ持つ。
2. **再利用。** `unslop` は 5 つのskillから、`arena` は 4 つから、Opening a PR は 10 のplaybookから使われる。
3. **変更理由の分離。** 手順（予見できること）と判断基準（予見できないこと）は別の速さで変わる。
4. **検証可能性。** 小さな単位なら、変更の効果を単独で比較できる（eval playbook）。

## 2. 実際の依存グラフ

```mermaid
flowchart TD
    R[mode skill<br/>poteto-mode]
    PB[playbook ×22<br/>bug-fix / feature ...]
    PR0[Opening a PR<br/>共通の出口]
    SC[skill（他の skill を呼ぶもの）<br/>figure-it-out / interrogate / architect]
    SP[skill（呼ばれるもの）<br/>unslop / arena / why / tdd]
    P[principle ×24]

    R -->|タスク単位で 1 つ選ぶ| PB
    R -->|イベントで直接呼ぶ| SC
    R -->|イベントで直接呼ぶ| SP
    R -->|索引を持つ| P
    PB --> PR0
    PB --> SC
    PB --> SP
    PB -->|直接引用| P
    SC --> SP
    SC --> P
    SP --> P
    SC -.->|Subagents 節を参照<br/>10 skill| R
    P -.->|2 件だけ| SP
```

実線は下向き（外から内）の依存、点線は逆向きの依存。

## 3. イメージとの照合

**合っている点**
- 依存はほぼ下向き。24 のprincipleのうち 22 は他の何も参照しない完全な葉。
- playbookはユースケースに当たる。どのplaybookもmode skillの存在を知らない。
- 重複が少ない。共通の出口や `unslop` は 1 か所にある。

**違っている点**
- **鎖ではなく同心円。** principleはskillの下ではなく中心にあり、mode skillもplaybookもskillを経由せず直接参照する（refactoring playbookはprincipleを 8 つ直接引用する）。
- **skill層の中に上下がある。** `interrogate` → `arena`、`figure-it-out` → `architect` → `arena` のように、skill（他の skill を呼ぶもの）がskill（呼ばれるもの）を使う。
- **上向きの依存が残っている。** 10 のskillが `poteto-mode` の「Subagents」節（モデルの選び方）を参照する。mode skillが共有設定の置き場を兼ねているため。principleからskillへの参照も 2 件ある（`explain-the-number` → `benchmark-checklist`、`type-system-discipline` → `typescript-best-practices`）。

## 4. tstack への示唆

- 上向きの依存は避けられる。モデル選択のような共有設定は、mode skillではなく独立したファイルに置き、skillはそれを読む。
- principleは完全な葉に保つ。具体的なやり方への案内はskill側に書く。
- 「mode skill 1、playbook 1、skill 2〜3、principle 3〜4」は pstack の規定ではなく、バグ修正の経路 1 本が実際に触る範囲から導いた最小の縦切り。playbookが 1 つの間、mode skillの振り分け機能は使われない。その段階での役割は「常に守るルールの置き場」と「2 本目を足すときの差し込み口」。
