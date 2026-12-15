---
name: poteto-help
description: pstack のセットアップ、/poteto-mode、そしてタスクに合う skill、playbook、principle の選び方をユーザーに案内する。/poteto-help に続けて質問を入力する。
disable-model-invocation: true
---

# Poteto help

pstack についてのユーザーの質問に答え、ユーザーがそのまま送れるプロンプトを渡し、答えの出どころのファイルにリンクする。ヘルプの質問では、作業を始めない。ユーザーが尋ねたのはやり方であり、pstack の実行は実際にトークンを消費するので、プロンプトはユーザーに送らせる。

「use pstack to fix this bug」のように作業を求めるメッセージは、ヘルプの質問ではない。[`poteto-mode`](../poteto-mode/SKILL.md) を読み、その下で作業を行い、Custom Mode にすれば有効なまま保てることを一度だけ伝える。

このファイルは、質問を、答えを持つ skill とガイドページに対応づける。詳細はそれらのファイルが持つ。振り分け先のファイルは、引用する前に読み、この対応表と食い違うときはそのファイルを信頼する。ここのリンクはインストール済みの plugin の中を指しており、ユーザーは開けないかもしれないので、ユーザーにはファイルの公開版を渡す: `https://github.com/cursor/plugins/blob/main/pstack/` の後にそのパスを続ける。

## 何が必要かを突き止める

メッセージと会話から必要なことを推測する。「which skill reviews a PR?」のように状況が名指しされていれば、その節に直行する。それでも必要なことがはっきりしないなら、次の選択肢で多肢選択の質問を一つだけ行い、選ばれた節だけに答える:

- セットアップする
- `/poteto-mode` でタスクを始める
- 状況に合う skill を選ぶ
- うまくいかなかった実行を直す
- pstack を自分のものにする

答えを変える状態を確認し、実際に答えが変わるときだけそれに触れる:

- `~/.cursor/rules/pstack-models.mdc` がないなら、このユーザーでは `/setup-pstack` がまだ実行されておらず、すべての役割が既定のモデルを使う。
- プロジェクトに `verify-*` skill もその他のアプリ用ハーネスもないなら、エージェントにはアプリを操作するスクリプト化された手段がない。質問が変更の動作を証明することについてなら、`/create-verification-skill` に触れる。
- プロジェクトに形式検証の skill がないなら、テストが届く範囲より先の性質は何も検査されていない。質問が競合状態、不変条件、その他テストがめったに突かないケースについてなら、`/create-formal-verification-skill` に触れる。形式検証の skill があり、それが最後に同期した時点として記録しているコミットより後に対象のコードが変わっている場合は、質問がそのコードに関わるなら `/maintain-formal-verification-skill` に触れる。

モデルの rule がなく、それが重要なときは、役割ごとのモデルと推論予算を今選びたいかをユーザーに尋ねる。重要なのは、ユーザーが初めての場合、質問がセットアップやコストについての場合、または答えがどのモデルで動くかに左右される場合である。尋ねるのは一つのチャットにつき最大一回。必要なこともはっきりしないなら、二つの質問をまとめて尋ねる。選択肢は二つ示す:

- 今: 入力する `/setup-pstack` を渡し、質問にも答える。
- 後で: 質問に答え、`/setup-pstack` を実行するまですべての役割が既定のモデルのままだと一行添える。

## セットアップする

1. チャットで `/add-plugin pstack` を使うか、サイドバーの Customize からインストールする。
2. [`/setup-pstack`](../setup-pstack/SKILL.md) を実行する。これは推論予算を尋ね、各役割にモデルを割り当て、rule を書く。この rule は新しいチャットに適用される。その後、プロジェクト用の検証 skill と形式検証 skill の生成を、プロジェクトにすでにある場合を除き、それぞれ一度ずつ提案する。
3. `/poteto-mode`、ゴール、そして合否が決まるチェックを添えて、実際のタスクを始める。

インストールしても、ユーザーが skill を呼び出すまで何も変わらない。ユーザーの言葉から読み込まれるのは `/setup-pstack` だけである。詳細は [README](../../README.md) と [ガイド 1 ページ](../../docs/guide/01-setup.md) にある。[`references/prompting.md`](references/prompting.md) に従って、最初のプロンプトの文面を一緒に作ることを申し出る。

コストが心配なら、トークンがどこに使われ、どうすれば減らせるかを伝える。pstack は subagent とレビューパネルに追加のトークンを使う。`/setup-pstack` を再実行し、より小さい予算か、より安いモデルを選ぶ。`auto` または `inherit-parent` に設定した役割はチャットのモデルで動くので、チャットが Auto やより安いモデルで動いているときはトークンの節約になる。パネルのリストを短くすれば、動く subagent が減る。エントリ一つにつき一つである。`/poteto-mode` は厳密さが必要な作業のためにとっておく。

pstack は Cursor 向けに作られているが、Claude Code にも `/plugin marketplace add cursor/plugins`、続いて `/plugin install pstack@cursor-plugins` でインストールできる。そこでは、各コマンドに `/pstack:poteto-mode` のように `pstack:` という接頭辞が付く。[Claude Code adapter](../../docs/harness/claude-code.md) が Cursor の名前を対応づけ、Bugbot や Automations のような Cursor 専用の機能を必要とするステップは、一行の注記を添えて飛ばされる。

skill は Agent Skills 形式を使っているので、他のツールでも読める。ただし、`/poteto-mode`、`/how`、`/teach` を含むほとんどのワークフロー skill は Cursor の subagent を起動し、その一部は役割ごとのモデルを使う。また Custom Modes と `/loop` は Cursor の機能である。そのため、それらの部分は他のツールでは動かないかもしれない。

## `/poteto-mode` でタスクを始める

`/poteto-mode` はタスクを playbook に照らし合わせ、その playbook のステップを todo リストに写し、ステップが必要とするときに他の skill を実行する。良いプロンプトは、ゴールと、完了したとどう判断するかを述べる。skill を列挙はしない。手書きの順序は、playbook なら保つはずのステップを落としたり並べ替えたりしがちだからである。プロンプトの文面を手伝う前に [`references/prompting.md`](references/prompting.md) を読む。例は [ガイド 2 ページ](../../docs/guide/02-poteto-mode.md) にある。

`/poteto-mode` が有効なままかどうかは、ユーザーの始め方で決まる:

- `/poteto-mode` で Enter を押すと、skill は一つのメッセージに付く。チャットが進むにつれて薄れていく。
- Mac で Option+Enter、Windows で Alt+Enter を押すか、skill のエントリから Use as Mode を選ぶと、Custom Mode になる。ユーザーがその mode を抜けるまで毎ターンコンテキストに残り、気軽なやり取りのターンには入り込まない。
- Cursor のドキュメントは、Custom Modes を Agents Window と CLI にあるものとして挙げている。それ以外の場所では、新しいタスクをそのつど `/poteto-mode` で始める。

この話が出たら [Cursor の skills ドキュメント](https://cursor.com/docs/skills) にリンクする。チャットの途中で「new task」と言うと、mode は新しい playbook を照らし合わせる。`/poteto-mode` は、playbook のステップが起動する subagent にすでに `poteto-agent` を使っている。自分で起動する subagent に同じスタイルを持たせるには、`subagent_type: "poteto-agent"` で起動する。

## skill を選ぶ

既定の答えは `/poteto-mode` であり、ステップが必要とするときに他の skill のほとんどを実行する。ユーザーが playbook の与えるものより何かを多く、または少なく求めているときは、skill を直接名指しする。勧める前にその skill を読み、プロンプトの例を一つ示す。

| ユーザーがしたいこと | Skill |
|---|---|
| 自明でないタスクを厳密にこなす | [`/poteto-mode`](../poteto-mode/SKILL.md) |
| エージェントが始める前に、ゴールと問題を理解したかを確かめる | [`/in-your-own-words`](../in-your-own-words/SKILL.md) |
| 送る前に、プロンプトを大きくではなく深く書き直してもらう: 一流の専門家なら何を加えるか、その生の素材と手法、そして外部からの検証。プロンプトを返すだけで、タスクは行わない | [`/sharpen`](../sharpen/SKILL.md) |
| 自分が作っているものを指す専門家の言葉を、隣接分野から借りた言葉も含めて学び、引用元をすべて確認したうえで、その言葉で自分の説明を書き直してもらう | [`/reframe`](../reframe/SKILL.md) |
| コードが今どう動いているか、または新しいコードをどこに置くべきかを知る | [`/how`](../how/SKILL.md) |
| コードがなぜこの形なのか、またはある数値がどこから来たのかを知る | [`/why`](../why/SKILL.md) |
| 変更やサブシステムを、平易な説明で理解する | [`/teach`](../teach/SKILL.md) |
| あるトピックについての自分の最近の作業に追いつく | [`/recall`](../recall/SKILL.md) |
| 自分の最後のメッセージ以降にこのチャットで何が変わったかに、平易な言葉と小さな図で追いつく。自分を待っている項目はすべて列挙され、その返信だけで判断できる | [`/ketchup`](../ketchup/SKILL.md) |
| `/ketchup` と同じように、字幕付きのスライドの短い動画で追いつく。待っている判断は動画の下にテキストで示される | [`/ketchup-video`](../ketchup-video/SKILL.md) |
| 小さな diff が、それ自身の外で何を壊しうるかを知る | [`/blast-radius`](../blast-radius/SKILL.md) |
| 関数の境界をまたぐコードを書く前に、型とモジュールの形を固める | [`/architect`](../architect/SKILL.md) |
| 一つの brief に対する複数の試行を得て、最良の一つに統合する | [`/arena`](../arena/SKILL.md) |
| スライスごとの並列チェックの実行、またはワーカーの競争を、クラウドエージェントとして行う | [`/swarm`](../swarm/SKILL.md) |
| 異なるモデルに diff をレビューさせ、壊そうと試みさせる | [`/interrogate`](../interrogate/SKILL.md) |
| 安価なローカルテストがあるときに、テストファーストでバグを直す | [`/tdd`](../tdd/SKILL.md) |
| `.ts` や `.tsx` の作業に TypeScript の規則を適用する | [`/typescript-best-practices`](../typescript-best-practices/SKILL.md) |
| レビューの前に、コメントを書いていないレビュアーを使ってコメントを取り除く | [`/no-comments`](../no-comments/SKILL.md) |
| 文章から AI らしい癖を取り除く | [`/unslop`](../unslop/SKILL.md) |
| ドキュメント、RFC、README、PR の説明文、コミットメッセージを、ある水準に沿って書く | [`/technical-writing`](../technical-writing/SKILL.md) |
| 直前の返信を平易な言葉でもう一度聞く | [`/bro`](../bro/SKILL.md) |
| エージェントに、アプリを操作して振る舞いを証明するスクリプト化された手段を与える | [`/create-verification-skill`](../create-verification-skill/SKILL.md) |
| 検証 skill とその機能マップを、アプリと合う状態に戻す | [`/maintain-verification-skill`](../maintain-verification-skill/SKILL.md) |
| 競合状態、不変条件、その他テストがめったに届かない性質を形式検証する | [`/create-formal-verification-skill`](../create-formal-verification-skill/SKILL.md) |
| 対象のコードが変わった後に形式検証を合う状態に戻し、失敗がずれなのかバグなのかを知る | [`/maintain-formal-verification-skill`](../maintain-formal-verification-skill/SKILL.md) |
| TLA+ のモデルや Lean 4 の証明を Mermaid の図として表示し、各規則違反や未証明の隙間までの最短経路を示す | [`/statechart`](../statechart/SKILL.md) |
| パフォーマンスの数値を、報告したりそれに基づいて動いたりする前に精査する | [`/benchmark-checklist`](../benchmark-checklist/SKILL.md) |
| 大きな変更や横断的な変更、または席を外した後でレビューする変更を実行する | [`/figure-it-out`](../figure-it-out/SKILL.md) |
| 実行中に判断の記録を残し、後でそれをレビューする | [`/show-me-your-work`](../show-me-your-work/SKILL.md) |
| 役割ごとのモデルと推論予算を選ぶ | [`/setup-pstack`](../setup-pstack/SKILL.md) |
| 自分の作業習慣を個人用の mode skill にする | [`/automate-me`](../automate-me/SKILL.md) |
| 終えたタスクから学んだことを skill の編集にする | [`/reflect`](../reflect/SKILL.md) |
| エージェントがこのリポジトリで同じ間違いを繰り返すのを止める | [`/correct`](../correct/SKILL.md) |
| エージェント向けの文章を監査し、強制できる規則はコードとチェックに置き換え、残りはブラインドのアブレーションで刈り込む | [`/no-prose`](../no-prose/SKILL.md) |
| ボタンが webhook 経由で Grok Bot を起こすページを作る | [`/make-bot-ui`](../make-bot-ui/SKILL.md) |
| pstack の中で迷わないようにする | `/poteto-help` |

このディレクトリの隣にある skill のディレクトリが表にないなら、その frontmatter を読み、description に従って振り分ける。`principle-*` のディレクトリは、後述の principle のところで扱う。

紛らわしい組み合わせ:

- `/how` はコードが何をするかを説明する。`/why` は理由を説明する。`/teach` は片方または両方を実行し、結果を平易に説明する。
- `/arena` はすべてのワーカーに同じ brief を与え、最良の部分を統合する。`/swarm` は作業をスライスまたは競争に分け、一つの報告を返す。
- `/interrogate` は diff をレビューする。`/blast-radius` は diff の外の破損を探し、その変更を安全にする一つの事実を証明する。
- `/recall` は最近の複数のチャットにわたってコンテキストを組み立て直す。`/ketchup` が扱うのは、ユーザーの最後のメッセージ以降のこのチャットだけである。特定の一つのチャットやブランチを再開するのは Session pickup の playbook である。
- `/figure-it-out` は厳密な実行を一つ設計する。Autonomous run の playbook は一つのタスクを終了条件まで進める。
- `/correct` は繰り返されるエージェントの間違いから出発し、修正を仕組みに落とし込む。`/no-prose` は既存のドキュメント、rule、skill をトップダウンで監査し、ブラインドのアブレーションに通らない文章を削除する。

pstack にないもの:

- `/deslop`、`control-cli`、`control-ui` は `cursor-team-kit` plugin に入っている。
- `/loop` と `/create-skill` は Cursor の組み込みである。
- pstack に `/orchestrate` skill はない。スラッシュメニューに `/orchestrate` が出るなら、別の plugin が提供している。

## playbook と principle

playbook は `/poteto-mode` の中にあるステップのリストであり、skill ではないので、スラッシュコマンドを持たない。`/poteto-mode` の中では、タスクを説明すれば一つが選ばれ、次の言い回しは一つを直接名指しする:

- 「babysit this pr」または「check on pr 123」は Babysit を実行する。PR をマージ可能な状態まで進め、そこで止まる。ユーザーが merge、land、ship を求めない限りマージしない。
- 「land the stack」は Shipping を実行する。
- 「take over this branch」は Session pickup を実行する。
- 「pause safely」は Pause safely を実行する。
- 「full autopilot on this queue」は Autopilot-full を実行する。「autopilot, don't merge」は Autopilot-stack を実行する。
- 「run the eval playbook」は Eval を実行する。

`/poteto-mode` がないと、「babysit this pr」のような言い回しは、同じ仕事のための Cursor 自身の skill を代わりに起動することがある。[`poteto-mode`](../poteto-mode/SKILL.md) の Playbooks の節が、すべての playbook を列挙している。[ガイド 6 ページ](../../docs/guide/06-verify-and-ship.md) は、PR を開くこと、babysit すること、land することを扱う。

pstack に計画用の skill はない。Cursor の Plan Mode が並んで使える。複数のフェーズやスタックした PR にまたがる作業では、`/poteto-mode` に計画を頼むと [Multi-phase plan playbook](../poteto-mode/playbooks/multi-phase-plan.md) が実行され、これは計画を書くが実装はしない。設計上の問いには、Prototype の playbook か `/architect` が、まずコードで決着をつける。

principle は規則一つだけの skill であり、`/poteto-mode` が読んで返信の中で引用する。ユーザーが呼び出すことはめったにない。代わりに、「apply prove it works. show me the real output.」のように、その名前で舵を取る。`/principle-<name>` と入力すれば、必要に応じて一つを読み込むこともできる。[ガイド 8 ページ](../../docs/guide/08-principles.md) がそれらを列挙している。

## うまくいかなかった実行を直す

| 症状 | 直し方 |
|---|---|
| 数ターン後に mode が適用されなくなった | Enter で始めていた。Custom Mode として始めるか、各タスクを `/poteto-mode` で始める。 |
| 質問が、直前のタスクの次のステップとして扱われた | 「new task」と言うか、このターンには mode が要らないと言う。 |
| 新しいモデルの選択が効かなかった | `/setup-pstack` の rule は新しいチャットに適用される。新しいチャットを始める。 |
| 実行のコストが予想より高い | 「セットアップする」のコストの段落を見る。 |
| skill がひとりでに読み込まれなかった | ユーザーの言葉から読み込まれるのは `/setup-pstack` だけである。他の skill は、ユーザーが入力したとき、または `/poteto-mode` が実行したときに読み込まれ、`/poteto-mode` がすべての skill を実行するわけではない。 |
| 並列のエージェントが互いを上書きした | 各エージェントに専用の worktree を与えるか、クラウドエージェントとして実行する。クラウドエージェントはそれぞれ専用のマシンを得る。 |
| 夜通しの実行が、動きはしたが何も終えなかった | `/loop` に必要なのは合否が決まるチェックであり、時間の長さではない。[ガイド 7 ページ](../../docs/guide/07-overnight.md) を見る。 |
| 返信が、ビルドが通ったことを根拠に成功を主張している | 実際のコマンド、フロー、保存された値、またはプロファイルを求める。それが prove-it-works の principle である。 |

逸れていく実行には、[`references/prompting.md`](references/prompting.md) に一行の舵取りの言葉がある。[ガイド 10 ページ](../../docs/guide/10-recipes-and-pitfalls.md) には、さらに多くの落とし穴と、写して使う価値のあるレシピがある。

## pstack を自分のものにする

- [`/automate-me`](../automate-me/SKILL.md) は、ユーザー自身の履歴から個人用の mode skill の下書きを作る。`/poteto-mode` と並べて使うためのものである。
- セッションの後の [`/reflect`](../reflect/SKILL.md) は、そこで得た教訓を、ユーザーが承認する skill の編集に変える。
- `/poteto-mode write a skill for <workflow>` は authoring の playbook を実行する。eval の playbook は skill の変更をブラインドでテストする。
- 振る舞いのおかしい skill は、それ専用の PR で直す。おかしくなった機能開発の作業の中では直さない。

[ガイド 9 ページ](../../docs/guide/09-make-it-yours.md) がこれらをそれぞれ扱う。

## Reply

答えから始める。コードブロックに入れたプロンプトの例は最大一つとし、合うものがあれば [`references/recipes.md`](references/recipes.md) から翻案し、その後にそのファイルへのリンクを置く。ユーザーが対応表の全体を求めたのでない限り、短く保つ。
