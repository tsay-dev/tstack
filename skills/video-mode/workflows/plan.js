export const meta = {
  name: 'video-plan',
  description: '動画の構成案を三つの視点で作り、一つの絵コンテにまとめる',
  phases: [
    { title: '構成案', detail: '視点の異なる 3 案を並行して作る' },
    { title: '絵コンテ', detail: '比較して storyboard.json にまとめる' },
  ],
}

const { skill, project, screen, brief, request } = args
if (!['2d', '3d'].includes(screen)) throw new Error('screen に 2d か 3d を渡す')
if (!brief && !request) throw new Error('brief か request を渡す')
const contract = `${skill}/references/contract.md と ${skill}/references/screen-${screen}.md`
const channel = `${project} に channel.json と history/ があれば、${skill}/references/channel.md に従って読み、コンセプト、形式、合格基準に合わせる。過去の動画とは、伝える内容と見せ方の両方を変え、受けた指摘を繰り返さない。`
const PROPOSAL = {
  type: 'object',
  required: ['concept', 'style', 'audio', 'scenes', 'risk'],
  properties: {
    concept: { type: 'string', description: '視聴者に残す一つのことと、その見せ方' },
    style: { type: 'string' },
    audio: { type: 'string' },
    risk: { type: 'string', description: 'この案の弱点' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'duration', 'text', 'visual'],
        properties: {
          id: { type: 'string' },
          duration: { type: 'number' },
          text: { type: 'array', items: { type: 'string' } },
          visual: { type: 'string' },
        },
      },
    },
  },
}
const STORYBOARD = {
  type: 'object',
  required: ['validated', 'scenes', 'reason', 'assumptions'],
  properties: {
    validated: { type: 'boolean', description: '--validate が成功したか' },
    scenes: { type: 'array', items: { type: 'string' }, description: 'シーン ID を並び順で' },
    reason: { type: 'string' },
    assumptions: { type: 'array', items: { type: 'string' } },
  },
}
const LENSES = [
  ['物語', '視聴者の困りごとから解決までを一本の流れにする'],
  ['実演', '実際の動作や画面の変化を主役にし、説明の文言を最小にする'],
  ['視覚', '一つの図形や比喩を全編で変化させ、音を消しても伝わるようにする'],
]

const finish = (storyboard) => {
  if (!storyboard?.validated) throw new Error(`絵コンテが完成していない: ${storyboard?.reason ?? '担当が停止した'}`)
  return storyboard
}
const validate = `node ${skill}/scripts/render.mjs ${project} --validate が通るまで直す。他のファイルは変更しない。`

if (request) {
  phase('絵コンテ')
  return finish(await agent(
    `既にある ${project}/storyboard.json を、次の依頼に合わせて直す。依頼に関係しない構成、文言、秒数は変えない。
依頼:
${request}

${contract} を読み、screen を "${screen}" にする。各文言を読み切れる秒数があること、シーンのつなぎが保たれること、確かめていない事実を足していないことを確かめる。${channel}
${validate}`,
    { label: '絵コンテの修正', schema: STORYBOARD },
  ))
}

phase('構成案')
const proposals = (await parallel(LENSES.map(([name, lens]) => () => agent(
  `短い動画の構成案を一つ作る。視点: ${lens}。
依頼:
${brief}

${contract} を読み、${screen} の画面と、計算で作る音だけで実現できる内容にする。${screen} でこそ伝わる見せ方を選ぶ。依頼に書かれていない事実、実績、数値を作らない。${channel} ファイルは変更しない。`,
  { label: `構成:${name}`, schema: PROPOSAL },
)))).filter(Boolean)
if (!proposals.length) throw new Error('構成案を作れなかった')
if (proposals.length < LENSES.length) log(`${LENSES.length} 案のうち ${proposals.length} 案で比較する`)

phase('絵コンテ')
return finish(await agent(
  `次の構成案を比べ、最も伝わる案を軸に一つの絵コンテへまとめる。他の案は、軸を強める要素だけを取り入れる。
依頼:
${brief}

構成案:
${JSON.stringify(proposals, null, 1)}

${contract} を読み、${project}/storyboard.json を screen: "${screen}" で書く。最初の 3 秒で何の動画か伝わること、各文言を読み切れる秒数があること、合計が依頼の尺に合うこと、依頼にない事実がないことを確かめる。${channel} 過去の動画があれば、違いを reason に書く。visual は別々の担当がシーンを実装しても画面がつながるように、始まりと終わりの状態まで具体的に書く。
${validate}`,
  { label: '絵コンテ', schema: STORYBOARD },
))
