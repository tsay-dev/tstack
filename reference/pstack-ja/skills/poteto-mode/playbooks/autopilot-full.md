### Autopilot-full

**あなたが所有するのは判定であり、PR では決してない。各 PR は 1 人の owner がビルドから merge まで運び、コードを書いていないあなたの swarm が、着地するコードを証明するまでは何も merge しない。**

1 つの判定は 1 つの patch を対象とし、green の CI は 1 つの head を対象とする。ステップ 4 は完全な swarm を 1 回実行し、再度実行するのは大きな変更のときだけである。`playbooks/shipping.md` の patch-id 規則でレーンの結果を引き継げるが、新しい head はどれもそれ自身の green の CI を必要とする。

1. **operator のゲートが最優先である。** 許可が及ぶのはキューの項目だけなので、operator が自分のものと名指しした項目と、キュー外の PR は merge-ready で止まる。計画を述べよという依頼は go ではない。
2. **PR ごとに 1 人の owner を起動し、その作業を後任が見つけられる場所に置く。** forge はプログラム全体で一度だけ解決する。GitHub CLI（`gh`）が既定である。`command -v origin` が成功し、Origin がリポジトリを解決できるなら、すべての PR 操作に `origin pr` を使う。そうでなければ `gh` のままにし、フォールバックを記録する。Graphite（`gt`）を必須にすることは決してしない。各 owner は Cursor の cloud agent であり、ビルドし、`playbooks/opening-a-pr.md` に従って PR を開き、実際の成果物で変更を証明し、`playbooks/babysit.md` に従って green まで babysit し、ステップ 4 と 5 が許可したら merge する。その playbook が rebase を報告せよと言っている箇所では、owner は自分のブランチを rebase し、`git push --force-with-lease` で公開する。

   CI と bot が作業と並行して走るよう、PR は早く開く。コードが ready になるのは、slop の除去（`cursor-team-kit` プラグインの `deslop` skill（`/deslop`））と `/no-comments` のパスの後だけなので、完全な swarm は仕上がったコードに対して走る。次に、検証が patch の着地する base の上で走るよう、自己証明の前に現在の trunk に rebase し、code-ready の head を報告する。以降の head はすべて報告し、自己証明、CI、babysit が終わったら merge-ready を報告する。rebase のたびに CI がやり直しになるため、修正ラウンドは、trunk が衝突する、CI を壊す、同じファイルへの既知の並行変更が着地する、のいずれかでない限りその base にとどまる。code-ready の push の前と、verifier を必要とする以降の push の前に、commit 済みの head で、触れたパスに対するリポジトリのチェックを実行する。

   VM は死ぬものと想定する。開始後すぐに push し、**show-me-your-work** skill に従って root agent のストア（パスは system prompt にある）に判断の記録を始め、以降は仕上がった単位ごとに次を始める前に push する。subagent を起動した者は誰でも、親が死んでも root が探れるよう、その id、状態、同種の過去の実行に基づく stuck-after の実行時間をそのストアに記録する。force-push するのは自分のブランチだけにし、`--force-with-lease` を自分が最後に push した、または引き継いだ SHA に固定する。自分が行っていない push があれば、止まって root に報告する。
3. **owner は trunk から並列に走らせ、決して stack しない。** そうすれば各 PR は単独で着地する。
4. **swarm 検証は一度だけ。** 完全な swarm は code-ready の head で一度走る。もう一度完全な swarm を走らせるのは、新しい振る舞い、再設計、大きな新しい diff のときだけである。rebase、merge 衝突の解決、軽微な修正には、新しい head で verifier を 1 つだけ付け、文言だけの変更には付けない。**swarm** skill に従い、code-ready の SHA で独立した verifier を展開する。verifier はゲートを再実行し、要となる振る舞いを、その control skill（`cursor-team-kit` の `control-ui` や `control-cli` など）または名指しされたドライバを通じて実際の surface 上でライブで証明し、diff を監査する。ライブのレーンがない場合、または merge-ready 報告の受領証をあなたが監査する前は、判定は clean ではない。どのレーンも自分で確認していない主張を信用しないからである。

   PR をブロックするのは、head での失敗した実行、または PR が誤りにしたドキュメントの行によって、示せる問題があるときだけである。PR の base（trunk であれ、stack でその下にある PR であれ）がすでに抱えている問題は、PR がそれを複製するか新たにそこへ到達するのでない限り、ブロックしない。ブロックするのは、ユーザーが遭遇するバグ、失敗したゲート、誤って出荷されたドキュメントだけであり、それ以外はすべてフォローアップに回す。
5. **owner が merge するのは、着地先の trunk 上でテストされ、あなたが検証したものだけである。** green の CI だけで merge が許可されることは決してない。swarm のレーンが始まったら、merge 準備として現在の trunk に rebase し、新しい head を報告し、green の CI を待つ。

   merge の直前に trunk を fetch し、その変更が patch に影響しうるかを問う。trunk が動くたびに rebase していては終わらないからである。衝突、双方が変更したファイル、その PR に対してどのチェックが走るかの変更のように、着地することになるコードが一度もテストされていない場合は、rebase して CI を待つ。双方が変更した lockfile は、merge 結果で frozen install が通り、PR が変更するパッケージがそこで head と同じに解決されるなら、rebase を必要としない。その install は着地することになる lockfile をテストしているからであり、install が失敗するなら rebase でそれを修復しなければならない。trunk が patch の呼び出し元、または patch が呼ぶコードや依存のバージョンなど patch が依存するものを変更した場合は、merge 結果に対して patch のチェックを実行し、通れば merge する。それ以外は merge する。trunk のせいで merge 準備以降に 3 回目の rebase が必要になるなら、保留して root に報告する。root が衝突する作業を順序付ける。
6. **root レイヤーを動かす。** 予算の引き上げや allowlist への追加のようにゲートを緩めるものはどれも、verifier の証明と、その後のあなたの新たな副署を必要とする。green を望んでいるのは owner だからである。承認を対象に含む許可の下では、その副署が承認であり、owner によるその記録は、レーンが確認できるようあなたの副署を指す。無効化された、または soft-fail にされたチェックは、あらゆるケースを守らなくなるため、必ず取り除く。forge が強制する承認を与えたり迂回したりすることは決してしない。それを覆う副署はないからである。

   長い実行はドリフトし、agent は黙って停止するので、operator の go を受けたら `/loop 1h` を仕掛け、delegate した作業が残らなくなるまで監査する。各 tick はこの playbook を trunk から読み直し、報告されていない head や記録されていない agent のようなドリフトを、その owner に記録させることで直す。ドリフトは記録の欠落であって停止ではないからである。tick はすべての agent を末端のレーンまで探り、それぞれを副作用で判断する。ステータスの文言や要約は、詰まった子を隠しうるからである。agent が詰まっているとは、エラーになる、ターンを開始できない、stuck-after の実行時間を過ぎても何も新しいものを示さない、のいずれかの場合であり、最初の tick までに push も記録行の書き込みもしていない owner も同様である。あなたや operator を待っているものは詰まっていないので、それに答える。詰まった agent は、その停止が反映されるのを待たずに直ちに置き換える。operator にとって何かを変えた tick は、**ketchup** skill に従って operator に状況を伝えて終え、何も変えなかった tick は黙ったままにする。
7. **operator の stop で直ちに引き下がる。** 保留は書き込みゼロの命令としてすべての owner に届く。各 owner は自分の現状を報告し、operator が解放するまで brief を保持する。

**Reply:** **ketchup** skill に従って operator に状況を伝える。各 PR の状態と判定、merge されたもの、副署とその理由、未解決の operator ゲート、保留したフォローアップを含め、各 PR と記録へのリンクを付ける。
