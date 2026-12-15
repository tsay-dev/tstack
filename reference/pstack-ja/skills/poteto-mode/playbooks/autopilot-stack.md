### Autopilot-stack

Autopilot-full playbook を実行するが、merge はしない。

1. **ステップ 5 の代わりに、検証済みで止まる。** 各 PR が現在の head で検証済みかつ green になったら止まり、PR を operator に引き渡す。引き渡しの後は、operator の go なしに誰も push しない。loop の tick のプロンプトは毎回このファイルを名指しするので、各 tick は no-merge の規則を目にする。
2. **PR を stack するのは、それが別の PR の上に構築される場合だけである。** これはステップ 3 の唯一の例外である。`playbooks/opening-a-pr.md` に従い、trunk の代わりにもう一方の PR のブランチを PR の base にする。ステップ 2 の trunk への rebase の代わりに、各 PR は親 PR のブランチに rebase し、stack の root は trunk に rebase する。下位の PR に新しい head ができると、その上の PR は restack され、restack しても `git patch-id` が変わらない PR は判定を維持する。

**Reply:** merge されたものの代わりに、各 PR をその判定とともに列挙する。
