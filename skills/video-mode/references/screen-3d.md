# 3D の画面

Three.js で立体、カメラ、光を作る。物の構造、空間の移動、製品の外観が主役の動画に使う。文字、UI、字幕は 3D に焼き込まず、canvas の上に HTML で重ねる。

## 読み込み

`add-three.mjs` が固定した版を `vendor/three/` に置く。各シーンの HTML に次の importmap を書く。CDN は使わない。

```html
<script type="importmap">
{"imports": {"three": "/vendor/three/build/three.module.js", "three/addons/": "/vendor/three/examples/jsm/"}}
</script>
```

## 描画

- `renderer`、カメラ、光、環境、共通の材質は `theme.js` の一つの関数で作り、全シーンで使う。
- `renderer` は `antialias: true`、`preserveDrawingBuffer: true` で作り、`setPixelRatio(devicePixelRatio)`、`setSize(scene.width, scene.height)` を指定する。
- `requestAnimationFrame`、`setAnimationLoop`、`Clock`、`OrbitControls` の慣性は使わない。`window.seek(t)` で全ての位置、回転、カメラを `t` から計算し、最後に `renderer.render` を一度呼ぶ。`AnimationMixer` は `setTime(t)` で動かす。
- モジュールの読み込みは非同期なので、`window.ready` を通常の `<script>` で先に Promise として用意し、`window.seek` を定義し、モデルやテクスチャを読み終えてから解決する。読み込みに失敗したら reject する。
- 書き出しは CPU で描画する。影の解像度は 2048 以下、影を落とす光は一つ、繰り返す物は `InstancedMesh` を使う。透過材質（`transmission`）と重い後処理は、試し書き出しの時間を測ってから使う。

## 画面づくり

- カメラの動きは一つのシーンで一種類にし、始まりと終わりを緩める。文字を読ませる間は動きを小さくする。
- 主役と背景は明るさでも分ける。黒つぶれ、白飛び、面のちらつきを静止画で確かめる。
- 物が互いにめり込まないか、画面端で不自然に切れないかを、始まり、中間、終わりで確かめる。
- 前後のシーンでつなぐカメラ位置と物の配置は、`theme.js` の共通の値から決める。
- 外部のモデルとテクスチャは `assets/` に置き、入手元とライセンスを記録する。まず基本形状の組み合わせで作れないかを検討する。
