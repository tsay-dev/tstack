### Trace forensics

**成果物からの診断はあなたが所有する。**

動いているプロセスを計装する **Runtime forensics** とは異なる。ここでは取得物がすでに存在する。成果物は固定されたデータセットであり、読むものであって、再実行するものではない。ツールは汎用的なものに保つ: cpuprofile と `.json.gz` には DevTools または trace パーサー、spindump にはテキストエディタ、heapsnapshot には手持ちの heap ツール。

1. 形式を特定し、適切なツールで読み込む。大きな成果物は subagent で解析し（**principle-guard-the-context-window** skill）、絞り込んだ発見をメインスレッドに保つ。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。
2. 生の成果物を、問い合わせできる形に変換する。trace または heap snapshot を sqlite に書き出し、sample、frame、node ごとに 1 行とする。読む前に、問い合わせ可能な形に到達する。
3. 原因まで絞り込む。最も多くの時間を占める frame を問い合わせ、call tree を hot path までたどる。リークでは、リークしたオブジェクトから GC root まで retainer chain をたどる。spindump では、on-CPU で詰まっているかブロックされているスレッドと、その待機理由を見つける。
4. ソースに帰属させる。成果物自身のシンボルを使い、hot な frame をファイル、シンボル、行に対応付ける。ソースへの対応付けのない frame は、まだ診断ではない。シンボルを解決するか、成果物がそれを持っていないとはっきり述べる。
5. 対になった取得物があるなら、前後の成果物を diff して確認する。そうでなければ、その発見を、確認された原因ではなく、成果物が裏付ける最も強い仮説として示す。
6. 引用付きの診断を返し、求められない限り修正はしない。原因が分かったら Bug fix または Perf issue に振り分ける。throughput checkpoint は 1 行のままにする: `throughput checkpoint: n/a, read-only forensics`。

**Reply:** 成果物と形式、絞り込んだ発見、ソース上の位置、成果物のパス、そして対になった取得物がそれを確認したかどうか。
