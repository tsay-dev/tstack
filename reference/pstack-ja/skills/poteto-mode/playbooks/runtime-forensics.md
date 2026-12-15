### Runtime forensics

**診断はあなたが所有する。動いているプロセスを計装し、ソースから理屈をこねない。** 成果物は引用付きの診断であり、修正ではない。

1. control skill を使い、対応する surface 上でライブの信号を取得する: 空回りしているプロセスには CPU profile、リークには heap snapshot、視覚的な乱れには CDP trace。推測ではなく、実在の成果物を得る。
2. 成果物を決定的証拠まで絞り込む: hot path 上の関数、リークしたオブジェクトから GC root までの retainer chain、入力なしに発火しているループ。大きな成果物は subagent で解析し（**guard-the-context-window** principle skill）、絞り込んだ発見をメインスレッドに保つ。Subagents セクションに従い、各 subagent の推論レベルを仕事に合わせて選ぶ。
3. 信じる前にメカニズムを証明する。動いているプロセスに CDP eval で計装を注入するか、リロードせずにライブのコードを hotfix して、仮説を安価に確認する。
4. 発見をソースに対応付ける: ファイル、シンボル、割り当てまたはスケジュールを行っている行。
5. throughput checkpoint は 1 行のままにする: `throughput checkpoint: n/a, read-only forensics`。

**Reply:** 取得した信号、絞り込んだ発見、メカニズムをどう証明したか、ソース上の位置、成果物のパス。求められない限り修正はしない。原因が分かったら Bug fix または Perf に返す。
