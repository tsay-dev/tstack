export const meta = {
  name: 'video-build',
  description: '確認済みの絵コンテから、シーンと音を並行して作り、試し書き出しをレビューして直す',
  phases: [
    { title: '制作', detail: '共通の見た目を決め、シーンごとと音を並行して作る' },
    { title: 'レビュー', detail: '全体を試し書き出しし、制作に関わらない担当が確認する' },
    { title: '修正', detail: '指摘のあった箇所だけを直す' },
  ],
}

const MAX_FIXES = 2
const { skill, project, screen, scenes, request } = args
if (!['2d', '3d'].includes(screen)) throw new Error('screen に 2d か 3d を渡す')
if (!Array.isArray(scenes) || !scenes.length) throw new Error('scenes に絵コンテのシーン ID を渡す')
const ALL = ['theme', ...scenes, 'audio']
const targets = args.targets ?? ALL
const unknown = targets.filter((target) => !ALL.includes(target))
if (unknown.length) throw new Error(`targets が不正: ${unknown.join(', ')}`)

const base = `先に ${skill}/references/contract.md、${skill}/references/screen-${screen}.md、${project}/storyboard.json を読む。storyboard.json は確認済みなので変更しない。コミット、公開、外部への送信はしない。${project}/channel.json があれば、${skill}/references/channel.md に従って読み、見た目と音の決まりに合わせる。確認用の一時ファイルは ${project} の外に置く。`
const change = `
担当ファイルが既にあれば、${request ? '依頼' : '絵コンテや指摘'}に必要な箇所だけを直し、ほかは変えない。${request ? `\n今回の依頼: ${request}` : ''}`
const RESULT = {
  type: 'object',
  required: ['done', 'summary'],
  properties: {
    done: { type: 'boolean', description: '担当ファイルが完成し、確認コマンドが成功したか' },
    summary: { type: 'string', description: '結果。done が false なら止まった原因' },
  },
}
const REVIEW = {
  type: 'object',
  required: ['rendered', 'issues', 'summary'],
  properties: {
    rendered: { type: 'boolean', description: '書き出しと静止画の確認まで終えたか' },
    summary: { type: 'string' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['target', 'problem', 'evidence'],
        properties: {
          target: { type: 'string', enum: ALL },
          problem: { type: 'string' },
          evidence: { type: 'string', description: '静止画のパスか計測結果' },
        },
      },
    },
  },
}

const preview = (id) => `node ${skill}/scripts/render.mjs ${project} --draft --scene ${id}`
const DUTIES = {
  theme: `動画の全シーンで共有する見た目を担当する。${project} の theme.css と、二つ以上のシーンで使う動きや部品があれば theme.js、assets/ だけを変更する。シーンの HTML と音は別の担当が作る。
色、書体、文字サイズの段階、余白、共通の背景、動きの速さと緩急を決める。channel.json と theme.css が既にあれば、theme.css はチャンネル共通の見た目なので、依頼で求められない限り変えずに使い、この動画に必要な部品を theme.js に作る。フォントは再配布できるものを assets/ に置き、入手元とライセンスを assets/CREDITS.md に記録する。用意できなければシステムフォントを使い、summary に書く。
使い方は各ファイル先頭のコメントに短く書く。制作場所の外に複製を作り、そこに絵コンテの ID で仮のシーンを置いて表示を確かめる。既にシーンがあれば、${preview('<id>')} で影響も確かめる。`,
  audio: `動画の音を担当する。audio が null なら何も作らず done を true で返す。それ以外は ${project}/audio.mjs だけを変更する。外部の音源は使わず、BGM と、場面の切り替わりや主要な動きに合う控えめな効果音を計算で作る。単調な持続音だけで済ませず、和音、低音、拍の展開を付ける。
node ${skill}/scripts/render.mjs ${project} --audio が成功するまで直し、始まりと終わりが 0 に近いことを確かめる。`,
}
const sceneDuty = (id) => `動画のシーン「${id}」を担当する。theme.css と、あれば theme.js を読んで使い、${project}/scenes/${id}.html だけを変更する。前後のシーンの visual も読み、始まりと終わりの画面をつなげる。
${preview(id)} が成功するまで直し、${project}/out/scenes/${id}-*.png を全て開いて、文字切れ、重なり、余白、読みやすさ、絵コンテとの一致を確かめる。`

const incomplete = new Map(targets.map((target) => [target, '未着手']))
const pending = () => [...incomplete].map(([target, problem]) => ({ target, problem, evidence: '担当の報告' }))
const notes = []
const assign = async (target, issues = []) => {
  const name = { theme: '共通の見た目', audio: '音' }[target] ?? `シーン:${target}`
  const found = issues.length ? `\n次の指摘を、静止画や計測で再現してから直す:\n${JSON.stringify(issues, null, 1)}` : ''
  const result = await agent(`${DUTIES[target] ?? sceneDuty(target)}\n${base}${change}${found}`, {
    label: issues.length ? `修正:${target}` : name, schema: RESULT,
  })
  if (result?.done) incomplete.delete(target)
  else incomplete.set(target, result?.summary ?? '担当が停止した')
  if (result) notes.push(`${name}: ${result.summary}`)
}
const assignAll = async (list, issues = []) => {
  const of = (target) => issues.filter((issue) => issue.target === target)
  if (list.includes('theme')) await assign('theme', of('theme'))
  if (incomplete.has('theme')) return
  await parallel(list.filter((target) => target !== 'theme').map((target) => () => assign(target, of(target))))
}

if (targets.length) {
  phase('制作')
  await assignAll(targets)
  if (incomplete.has('theme')) return { blocked: incomplete.get('theme'), unresolved: pending(), notes }
}

let issues = []
for (let round = 0; ; round++) {
  phase('レビュー')
  const review = await agent(
    `完成前の動画を、制作に関わっていない立場で確認する。${base} 制作物は変更しない。
node ${skill}/scripts/render.mjs ${project} --draft && node ${skill}/scripts/check.mjs ${project} --draft を実行する。
${project}/out/stills/ の静止画を全て開き、文字切れ、重なり、誤字、絵コンテの文言や内容との違い、読む時間の不足、シーン間の見た目の不一致を調べる。channel.json の criteria があれば、一項目ずつ満たすかを確かめ、満たさない項目を issues に書く。場面転換は、前のシーンの終わりと次のシーンの始まりの静止画を必要に応じて抜き出して比べる。${request ? `\n次の依頼が反映されたかも確かめ、足りなければ該当する箇所を issues に書く: ${request}` : ''}
視聴者が気づく問題か、絵コンテとの明確な違いだけを issues に書き、好みの提案は summary に分ける。書き出しに失敗したら rendered を false にし、原因の箇所を issues に書く。`,
    { label: `レビュー ${round + 1}`, schema: REVIEW },
  )
  if (!review) return { blocked: 'レビューの担当が停止した', unresolved: [...issues, ...pending()], notes }
  issues = [...review.issues, ...pending()]
  const affected = [...new Set(issues.map((issue) => issue.target))].filter((target) => targets.includes(target))
  if (!affected.length || round === MAX_FIXES) {
    return { ...(review.rendered ? {} : { blocked: review.summary }), summary: review.summary, unresolved: issues, notes }
  }
  phase('修正')
  await assignAll(affected, issues)
}
