# V4単独運用 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** V4の物件ページと一覧を、リポジトリで管理するV4専用データから作った公開JSONで表示し、Firestoreの停止やV1の一括更新の影響を受けないようにする。

**Architecture:** 読み取り専用ツールでFirestoreの本文を手元に保存する(`fetch`)。`v4-data/properties/` の物件設定と組み合わせて、`v4/data/` に公開JSONを作る(`build`)。ブラウザでは、今のFirestore経由と同じ正規化処理(`v4/guide-build.js` の `buildGuide`)にJSONを通す。部屋専用tokenのときだけ、Firestoreの `postdials` を1件読む。

**Tech Stack:** ブラウザESモジュール、Node 24(`node --test`)、Firestore REST(読み取りのみ、既存のfirebase-toolsログイン)。

**Spec:** `docs/superpowers/specs/2026-12-18-v4-standalone-design.md`
(承認済み: 物件設定の編集はリポジトリのファイル、V4の部屋URLには物件Noも入れる)

## Global Constraints

- V1(ルートのページ、`/assets/*`)、既存のURL、Hostingのサイト指定は変更しない。
- 公開JSONに入れてよい物件項目は、`tools/guide-sync.mjs` の `allowed` と同じものに限る。部屋専用の値(token、郵便受け・宅配ボックスの番号、Wi-Fi、入居者名)は入れない。
- 物件設定の値は加工しない。空文字の項目も残す(`trashSettings` は項目があるかどうかで動きが変わる)。
- Firestoreへの書き込み、デプロイ、mainへのpushは、それぞれ承認を得てから行う。
- テストは `node --test tools/test/`。

## Review Focus

1. tokenとpropertyNoの物件Noが食い違うURL → 案内を出さず、無効なURLとして止める(Task 3)。
2. Firestoreが止まっているときのtoken+propertyNoのURL → 物件の案内を表示し、部屋の欄にお知らせを出す(Task 3)。
3. tokenが無効・期限切れ → 今と同じ日本語のエラーを出す(通信エラーと区別する)(Task 3)。
4. 物件Noに数字以外が入ったURL → ファイルを取りに行かずにエラーにする(Task 3)。
5. 本文のvariantの絞り込み漏れ → 全公開物件で、Firestore全件から組み立てた結果と一致する(Task 4)。

---

### Task 1: 組み立て処理の切り出し

**Files:** Create `v4/guide-build.js`、`tools/test/guide-build.test.mjs`。Modify `v4/data.js`(Task 3で全面的に書き換える)。

**Interfaces:**
- Produces: `buildGuide({propertyNo, property, masters, guides, guidesRaw, blocks, styles, failed})`。`masters`、`guides`、`guidesRaw`、`blocks`、`styles` は `{id, data}[]`。`failed` は `{masters, guides, guidesRaw, blocks, styles}` の真偽値。戻り値は今の `loadGuide` と同じ形(`room` と `roomInfo` を除く)。`propertyVariantSet(property)` は、`blockVariantGroups` の結果を平らにした `Set` を返す。
- 中身は今の `data.js` 26〜60行目の処理をそのまま移す。

- [ ] テスト: 小さな物件と記録を入れ、`title`、`policy`、`sections` のキー、`unpublished` を確かめる。非公開の物件は `{title, sections:{}, unpublished:true}` になること。
- [ ] 実装して、テストを通す。

### Task 2: 公開データの部品(`tools/v4-data-lib.mjs`)

**Interfaces (Produces):**
- `decodeValue(firestoreValue)` / `decodeFields(fields)`: REST形式を普通のJSONにする。timestampはISO文字列にする。
- `publicProperty(plain)`: `allowed` にある項目だけを残す。空文字も残す。
- `ALLOWED_PROPERTY_FIELDS`: `guide-sync.mjs` と同じ一覧。`guide-sync.mjs` 側もこれを読み込むようにする。
- `propertyPayload(propertyNo, property, raw)`: `{version:1, propertyNo, generatedAt, property, masters, guides, guidesRaw, blocks}` を返す。本文は `propertyVariantSet` で絞る。guidesの `bodies` は、対象のvariantのキーだけを残す。
- `sharedPayload(raw)`: `{version:1, generatedAt, masters, styles}`。
- `listEntry(propertyNo, property)`: `{no, name, address, variant_key}`。
- `assertPublic(payload)`: 許可していない物件項目、部屋専用の値の手がかり(`token`、`postdial`、`wifi`、`ssid`、`password`、`パスワード`、`mailboxCode`、`deliveryBoxCode` を含むキー)が見つかったら例外を出す。

- [ ] テスト: 許可していない項目が消えること、空文字が残ること、他の物件のvariantの本文が入らないこと、`assertPublic` が部屋の値を見つけること。
- [ ] 実装して、テストを通す。

### Task 3: 画面側(`v4/data.js`、`v4/app.js` に1行、`v4/list.html`)

**Interfaces:** `loadGuide(search, {fetchJson, readRoom} = defaults)`。`fetchJson(path)` は既定で `fetch` を使う。`readRoom(token)` は既定で、Firestore SDKを動的に読み込んで `postdials` を1件読む。

**動作:**
- `propertyNo` は `^[0-9]+$` に合うものだけ使う。
- token付きの場合は、部屋情報とJSONを並行して読む。部屋の読み込みが `roomIdentity` の日本語エラーで失敗したら、そのエラーを出す。通信などのエラーで失敗した場合、URLに物件Noがあれば `roomUnavailable:true` にして物件の案内を返す。物件Noがなければ「現在お部屋の情報を表示できません。時間をおいて再度お開きください。」で止める。部屋の物件NoとURLの物件Noが違う場合は「このURLは無効です。案内URLをご確認ください。」で止める。
- `app.js` の252行目の近くに `if (guide.roomUnavailable) main.append(element('p','notice','現在お部屋の情報を表示できません。時間をおいて再度お開きください。'));` を加える。
- `list.html` は `/v4/data/list.json` を読む。`shiori_enabled` で絞る処理はJSONの作成時に行う。

- [ ] テスト(`tools/test/data.test.mjs`。`fetchJson` と `readRoom` に偽物を渡す): Review Focusの1〜4、物件だけのURLで `readRoom` が呼ばれないこと。
- [ ] 実装して、テストを通す。

### Task 4: 書き出しと比較のツール(`tools/v4-export.mjs`)

**使い方:**
- `fetch <dir>`: 読み取りのみ。`properties_shiori`、`sections_master`、`guides_master`、`guides_master_raw`、`content_blocks`、`block_styles_master` の全件を `<dir>/*.json` に保存する。
- `init-properties <dir> [--restore <plan-dir>]`: `v4-data/properties/{no}.json` を作る。`--restore` を付けると、計画ファイルの `propertyFields` を上書きし、変更した項目の一覧を出す。既にファイルがある場合は上書きせずに止める。
- `build <dir>`: `v4/data/` を作り直す。各ファイルに `assertPublic` をかける。
- `compare <dir>`: 公開中の全物件について、Firestore全件から作った `buildGuide` と、JSONから作った結果を比べ、違いを一覧にする。

- [ ] テスト: 小さな保存データで `build` を実行し、ファイル名、件数、`assertPublic` を確かめる。`compare` で違いが0件になること。
- [ ] 実装して、テストを通す。

### Task 5: 公開一覧

- [ ] `tools/prepare-hosting.mjs` で、`v4/data/` の下のファイルを自動で加える(`shared.json`、`list.json`、`p/<数字>.json` だけ)。それ以外のファイルがあれば止める。新しいJSのモジュール(`v4/guide-build.js`)も一覧に加える。
- [ ] `node tools/prepare-hosting.mjs` が成功し、`hosting-public/v4/data/` ができること。

### Task 6: 本番データでの確認(17時以降)

- [ ] `fetch` で `artifacts/v4-standalone-<日付>/raw` に保存する(gitの管理外)。
- [ ] 前日の写し(`now.json`)と物件設定を比べ、変わった物件を報告する。
- [ ] `init-properties --restore artifacts/v4-remaining-20261020` → `build` → `compare` を実行する。違いが44物件の復旧した項目だけであることを確かめる。
- [ ] ローカルで10600、11300、53900、一覧を375px・320pxで確認する。Firestoreへの通信がないこと、Firestoreを止めても表示されることも確かめる。
- [ ] 作業ブランチにコミットし、結果をお見せする。デプロイは承認後に行う。
