export const meta = {
  name: 'video-build',
  description: '確認済みの絵コンテから、シーンと音を並行して作り、試し書き出しをレビューして直す',
  phases: [
    { title: '共通の見た目', detail: 'theme.css と共有部品' },
    { title: '制作', detail: 'シーンごとと音を並行して作る' },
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
if (!targets.length || unknown.length) throw new Error(`targets が不正: ${unknown.join(', ') || '空'}`)

const base = `先に ${skill}/references/contract.md、${skill}/references/screen-${screen}.md、${project}/storyboard.json を読む。storyboard.json は確認済みなので変更しない。コミット、公開、外部への送信はしない。確認用の一時ファイルは ${project} の外に置く。`
const change = request ? `
担当ファイルが既にあれば、次の依頼に必要な箇所だけを直し、ほかは変えない。依頼: ${request}` : ''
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
const files = (target) => target === 'theme' ? 'theme.css、theme.js、assets/' : target === 'audio' ? 'audio.mjs' : `scenes/${target}.html`
const confirm = (target) => target === 'audio'
  ? `node ${skill}/scripts/render.mjs ${project} --audio が成功するまで直し、始まりと終わりが 0 に近いことを確かめる。`
  : target === 'theme'
    ? `影響するシーンを ${preview('<id>')} で書き出して確かめる。`
    : `${preview(target)} が成功するまで直し、${project}/out/scenes/${target}-*.png を全て開いて、文字切れ、重なり、余白、読みやすさ、絵コンテとの一致を確かめる。`

const incomplete = new Map()
const record = (target, result) => {
  if (result?.done) incomplete.delete(target)
  else incomplete.set(target, result?.summary ?? '担当が停止した')
  return result
}
const pending = () => [...incomplete].map(([target, problem]) => ({ target, problem, evidence: '担当の報告' }))

const notes = []
if (targets.includes('theme')) {
  phase('共通の見た目')
  const theme = record('theme', await agent(
    `動画の全シーンで共有する見た目を作る。${base}
${project} に theme.css と、二つ以上のシーンで使う動きや部品があれば theme.js だけを作る。シーンの HTML と音は別の担当が作る。
色、書体、文字サイズの段階、余白、共通の背景、動きの速さと緩急を決める。フォントは再配布できるものを assets/ に置き、入手元とライセンスを assets/CREDITS.md に記録する。用意できなければシステムフォントを使い、summary に書く。
使い方は各ファイル先頭のコメントに短く書く。制作場所の外に複製を作り、そこに絵コンテの ID で仮のシーンを置いて表示を確かめる。${change}`,
    { label: '共通の見た目', schema: RESULT },
  ))
  if (!theme?.done) return { blocked: incomplete.get('theme'), unresolved: pending() }
  notes.push(theme.summary)
}

phase('制作')
await parallel(targets.filter((target) => target !== 'theme').map((target) => async () => {
  const result = record(target, await agent(
    target === 'audio'
      ? `動画の音を担当する。${base}
audio が null なら何も作らず done を true で返す。それ以外は ${project}/audio.mjs だけを作る。外部の音源は使わず、BGM と、場面の切り替わりや主要な動きに合う控えめな効果音を計算で作る。単調な持続音だけで済ませず、和音、低音、拍の展開を付ける。
${confirm('audio')}${change}`
      : `動画のシーン「${target}」を担当する。${base}
theme.css と、あれば theme.js を読んで使い、${project}/scenes/${target}.html だけを作る。前後のシーンの visual も読み、始まりと終わりの画面をつなげる。
${confirm(target)}${change}`,
    { label: target === 'audio' ? '音' : `シーン:${target}`, schema: RESULT },
  ))
  if (result) notes.push(result.summary)
}))

let issues = []
for (let round = 0; ; round++) {
  phase('レビュー')
  const review = await agent(
    `完成前の動画を、制作に関わっていない立場で確認する。${base} 制作物は変更しない。
node ${skill}/scripts/render.mjs ${project} --draft && node ${skill}/scripts/check.mjs ${project} --draft を実行する。
${project}/out/stills/ の静止画を全て開き、文字切れ、重なり、誤字、絵コンテの文言や内容との違い、読む時間の不足、シーン間の見た目の不一致を調べる。場面転換は、前のシーンの終わりと次のシーンの始まりの静止画を必要に応じて抜き出して比べる。
視聴者が気づく問題か、絵コンテとの明確な違いだけを issues に書き、好みの提案は summary に分ける。書き出しに失敗したら rendered を false にし、原因の箇所を issues に書く。`,
    { label: `レビュー ${round + 1}`, schema: REVIEW },
  )
  if (!review) return { blocked: 'レビューの担当が停止した', unresolved: [...issues, ...pending()], notes }
  issues = [...review.issues, ...pending()]
  if (!issues.length || round === MAX_FIXES) {
    return { ...(review.rendered ? {} : { blocked: review.summary }), summary: review.summary, unresolved: issues, notes }
  }

  phase('修正')
  const fix = async (target) => record(target, await agent(
    `動画のレビュー指摘を直す。${base} 変更してよいのは ${project} の ${files(target)} だけ。
指摘:
${JSON.stringify(issues.filter((issue) => issue.target === target), null, 1)}
静止画や計測で指摘を再現してから直す。${confirm(target)}`,
    { label: `修正:${target}`, schema: RESULT },
  ))
  const affected = [...new Set(issues.map((issue) => issue.target))]
  if (affected.includes('theme')) await fix('theme')
  await parallel(affected.filter((target) => target !== 'theme').map((target) => () => fix(target)))
}
