# 制作の契約

2D と 3D に共通する契約を示す。画面の作り方は `storyboard.json` の `screen` に応じて [2D の画面](screen-2d.md) か [3D の画面](screen-3d.md) も読む。

## ディレクトリ

```text
storyboard.json    尺と内容の唯一の定義
channel.json       チャンネルの動画の場合だけ。取得元の複製で、制作中は変更しない
history/           同上
theme.css          全シーンで共有する色、文字、余白
theme.js           この動画で共有する動きや部品（必要な場合だけ）
scenes/<id>.html   1 シーンにつき 1 ファイル
audio.mjs          音を作る場合だけ
vendor/three/      3D の場合だけ。add-three.mjs が用意し、Git には入らない
assets/            画像、フォント。入手元とライセンスを assets/CREDITS.md に書く
voice/             言語別に用意された発話（任意）
delivery.json      音声の言語、字幕、配信先（任意）
out/               書き出し結果。Git には入らない
```

音声や字幕の切り替えが必要なら [多言語の音声と字幕](delivery.md) を参照する。

## storyboard.json

```json
{
  "title": "動画の題名",
  "screen": "2d",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "style": "色、書体、動きの方針",
  "audio": "BGM と効果音の方針。無音なら null",
  "scenes": [
    {"id": "intro", "duration": 4, "text": ["画面に出す文言"], "visual": "画面と動きの説明"}
  ]
}
```

- `screen` は `2d` か `3d`。動画全体で一つに決める。
- `id` は英小文字、数字、ハイフンで書く。`audio` と `theme` は使えない。`duration` は秒数。
- `width` と `height` は 4 の倍数にする。
- 画面の文言は `text` に全て書く。シーンの中で一度も全体が画面内に表示されない文言があると、書き出しは失敗する。文字は画像や canvas に描かず、HTML か SVG の文字を読む順に置く。ふりがなは `<rt>` に書き、`text` には含めない。1 秒に読ませる日本語は 6 文字程度までを目安にする。

## シーン

書き出し時、ページは `http://video.local/scenes/<id>.html` で開く。共有ファイルは `/theme.css`、`/assets/...` で参照する。制作場所の外への通信は失敗になる。

- `window.scene` に `{id, duration, width, height, fps}` が入っている。秒数を HTML に直接書き写さない。
- `window.seek = (t) => { ... }` に、開始から `t` 秒の画面を描く処理を書く。同じ `t` には、呼ばれる順番に関係なく同じ画面を返す。前のフレームの状態に依存しない。最後のフレームの `t` は `duration - 1 / fps` なので、数え上げなどはそれより前に終える。
- CSS アニメーションと Web Animations は、読み込み時に存在するものだけを `t` に合わせて動かす。CSS transition、タイマー、現在時刻、乱数は使わない。書き出し中は時刻が止まり、`Math.random` は毎回同じ列を返す。`will-change` は、拡大中の図形がぼやけるため無効になる。
- 画像の読み込みなど準備が必要なら `window.ready` に Promise を入れる。30 秒以内に終わらない準備と、`console.error` は失敗になる。
- 場面転換は各シーンの冒頭と末尾の動きで作る。書き出しでは単純につなぐ。
- 文字は読む間、静止させる。主要な文字は画面端から 5% 以上内側に置く。

## 音

`audio.mjs` は `({sampleRate, length, duration, scenes}) => [left, right]` を default export する。左右それぞれ `length` 個以上の、-1〜1 の数を `Float32Array` で返す。`scenes` の各要素には `start` と `duration`（秒）がある。場面に合わせる音は `start` から計算し、始まりと終わりはフェードさせる。乱数は固定した種から作る。音量は書き出し時に -14 LUFS へ揃える。短い打音だけなどで揃えられなければ失敗になる。

## コマンド

| 目的 | コマンド |
| --- | --- |
| 3D の部品の用意 | `add-three.mjs <制作場所>` |
| 絵コンテの形式確認 | `render.mjs <制作場所> --validate` |
| シーンの試し書き出し | `render.mjs <制作場所> --draft --scene <id>` |
| 音だけの確認 | `render.mjs <制作場所> --audio` |
| 全体の試し書き出し | `render.mjs <制作場所> --draft` |
| 本番の書き出し | `render.mjs <制作場所>` |
| 計測と静止画の抽出 | `check.mjs <制作場所> [--draft]` |

試し書き出しは半分の解像度と 15 fps になる。`--scene` は `out/scenes/<id>-*.png` に静止画も残す。出力は `out/draft.mp4`、`out/final.mp4`、`out/audio.wav`。検査は、書き出し後に制作物が変わっていれば失敗する。
