---
name: principle-migrate-callers-then-delete-legacy-apis
description: "古い呼び出し元がまだ残っている状態で新しい内部 API を導入するときに適用する。互換レイヤーを保存するのではなく、呼び出し元の移行と古い API の削除を同じ波で行う。"
disable-model-invocation: true
---

# Migrate Callers Then Delete Legacy APIs

- 新しい契約をアサートするようにテストを更新し、リファクタリング前の実装の詳細を守っているだけのテストは削除する

**これが適用される場合:**
- 後方互換性に依存する外部ユーザーがいない
- プロジェクトが、調整された破壊的変更を吸収できる
- 新しい API が、単純化またはリファクタリングの取り組みの一部である
