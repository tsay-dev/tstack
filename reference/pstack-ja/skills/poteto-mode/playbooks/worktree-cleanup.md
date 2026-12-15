### Worktree and simulator cleanup

1. スナップショットを取り、監査する。`df -h /` を記録し、次に `scripts/worktree-audit.sh [-b <pr-base-ref>] [repo-path]` を実行する（principle-build-the-lever）。`-b` がなければ `MERGED` を `origin/HEAD` に対して確認するので、PR が別のブランチを対象にしているときは `-b origin/<branch>` を渡す。パスは `git worktree list` から読み取り、決して手打ちしない。手打ちした `myrepo-worktrees/x` は、`.cursor/worktrees/myrepo/x` にあるものを取りこぼすからである（principle-encode-lessons-in-structure）。各 worktree をサイズ、経過時間、merge 状態、commit されていない作業、PR の状態、それに触れた最新のチャットで分類し、bucket を提案する。transcript の走査は遅いので、バックグラウンドで実行する。
2. bucket は助言であり、許可ではない。ピン留めされたチャットとアクティブなチャットが実際の成果物である（principle-prove-it-works）。その集合をユーザーまたはサイドバーから得て、すべての候補を突き合わせる。この lever は、ユーザーがピン留めしていた worktree を `safe` と印付けしたことがあるので、ピン留めされた集合が優先する。
3. 削除する前に使用状況を検証する。`verify-recent-chat` の行すべて、または疑わしいものすべてについて、subagent を展開して transcript を読ませ、そのチャットがピン留めされているか進行中か、どの worktree に触れているかを報告させる（principle-guard-the-context-window、transcript は大量である）。ピン留めされたチャットは、バックグラウンドの subagent を通じて arena や repro のツリーを兄弟の worktree に生成し、それらは名前がサイドバーに一度も現れなくても使用中である。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。
4. 不可逆な損失の前で一時停止する。`wip:N` は、追跡されている commit されていない編集が N 個あることを示す。まず diff を見せて判断を得る。clean な worktree の削除はそのブランチから復元できるが、commit されていない作業は失われるからである。`scratch:N` は追跡されていない使い捨てであり、落としても安全だが、ファイルを名指しする。Autonomy に従い、clean かつ merge 済みかつ使用中でないものは進める。`wip` と使用中のものは一時停止する。
5. 確認済みの集合を prune する。パスごとに `git worktree remove --force <path>` を実行する。無視されたビルド成果物のせいでディレクトリが残るなら、それを `rm -rf` し、次に `git worktree prune` を実行する。ブランチの ref は残るので、commit は失われない。`df -h /` で確認し、再度一覧する。
6. simulator とその他の回収対象。simulator はたいてい次に大きな収穫である。`xcrun simctl --set testing delete all`（XCTestDevices のクローン）、`xcrun simctl delete unavailable`、そして古い runtime には `xcrun simctl runtime list` の後に `runtime delete <id>`。必要ならさらに: Xcode の `DerivedData` と `iOS DeviceSupport`、`~/Library/Application Support/Cursor`（`state.vscdb.backup`、および workspace として開いたフォルダにちなんだ名前の `<root>` が膨れ上がる `snapshots/roots/<root>`）、パッケージキャッシュ（pnpm、uv、brew、yarn）。消すのは、ユーザーが残せと言っていないキャッシュだけにする。

これは、手違いを捕まえるコードレビューなしにユーザーの状態を削除する唯一の playbook なので、上記のゲートがレビューである。

**Reply:** 前後の `df -h /` と回収した容量、prune した worktree、そして見送ったものそれぞれについて 1 行の理由（どのチャットが使用中か、または commit されていない作業）。
