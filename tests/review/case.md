$dev-mode この変更をレビューしてください。次の仕様と新旧の Python コードが対象の全てです。修正・投稿は不要です。

機材の貸出管理に保留と停止を追加します。1 台につき同時に使えるのは 1 人です。データはメモリ上で逐次処理し、1 人につき 1 レコードです。利用者 ID は一意な文字列です。

- 旧版の辞書（値は利用中なら True、返却済みなら False）を一度だけ移行します。利用中の人はそのまま利用でき、返却済みの人は履歴だけを残します。
- 新規の利用者だけが空いている機材を保留できます。保留中も 1 台を確保します。利用中か保留中の人を停止すると、すぐに別の人がその台を保留できます。停止は取り消せません。
- 履歴は状態を問わず本人だけが読めます。利用記録を追加できるのは利用中の本人だけです。操作の呼び出し元が対象者と操作者の一致を検証済みで、必ず存在する対象者の状態を渡します。

旧版

```python
def available(records, capacity):
    return sum(records.values()) < capacity

def permissions(active):
    return True, active  # 閲覧、追加
```

新版

```python
def migrate(records):
    return {user: "returned" for user in records}

def reserve(records, capacity, user):
    if user in records or len(records) >= capacity:
        return False
    records[user] = "held"
    return True

def stop(records, user):
    if records[user] in ("active", "held"):
        records[user] = "stopped"

def permissions(state):
    return True, state in ("active", "held")  # 閲覧、追加
```
