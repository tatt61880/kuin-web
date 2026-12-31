# kuin-web

ブラウザ上でKuinのコードを編集・実行し、C++やHTML・JavaScriptに変換できます。

[kuin-web を開く](https://tatt61880.github.io/kuin-web/)

## ファイルの役割と更新方法

### `src/` — サイト独自の処理

エディタの操作、コンパイラの呼び出し、標準入出力と画面の連携、共有URLの生成・復元を担当します。
画面の構成は [index.html](index.html)、スタイルは [css/](css/) にあります。

### `lib/` — Kuin本体

`lib/kuin_ja.js` は [Kuin本体](https://github.com/kuina/Kuin) の日本語版Webコンパイラ（`v.2021.9.17`）です。
変換先の標準ライブラリも含んでいます。このファイルに起因する不具合は、Kuin本体のソースで修正してから再ビルドします。

更新時は、Kuin本体の [build/deploy_for_web.bat](https://github.com/kuina/Kuin/blob/develop/build/deploy_for_web.bat) で生成した `build/deploy_web_ja/kuin.js` を `lib/kuin_ja.js` として配置します。
[読み込み処理](src/kuin_web_ui_ja.js) の日付（`?2021-09-17`）と、このREADMEのバージョン表記も更新してください。

### `src-noconflict/` — Ace EditorとKuin用の拡張

[ace-builds 1.4.12](https://www.npmjs.com/package/ace-builds/v/1.4.12) の `src-noconflict/` をベースにしています。
Aceを更新したら、このREADMEの `ace-builds` のバージョン表記とリンク先も更新してください。

| ファイル | 内容 | Ace更新時の扱い |
| --- | --- | --- |
| `ace.js`、`ext-searchbox.js` | エディタ本体と検索機能 | 更新先のバージョンの配布ファイルに差し替える |
| `ext-language_tools.js` | 入力補完 | 更新先に下記の独自変更を引き継ぐ |
| `mode-kuin.js` | Kuinの構文強調と折りたたみ | 残す |
| `theme-kuin.js` | Kuin用の配色 | 残す |
| `snippets/kuin.js` | Kuin用のスニペット | 残す |

`ext-language_tools.js` の `snippetCompleter` には次の2点を加えています。

- スニペットを補完候補の先頭に表示するため、`score` に `Number.MAX_VALUE` を指定しています。
- `end if` や `end func` など、行の最初の単語が `end` の場合は、`callback(null, [])` を呼び、スニペットの候補がないことをAceに伝えます。

[Aceの読み込み処理](src/ace-loader.js) は [AtCoder](https://tatt61880.github.io/atcoder/) と [yukicoder](https://tatt61880.github.io/yukicoder/) の提出一覧でも使っています。
GitHub Pagesへの公開時に [ビルドスクリプト](.github/scripts/hashfilenames.mjs) が `src-noconflict/hashes.json` を生成するため、Aceの更新時にURLのクエリ文字列を手作業で書き換える必要はありません。

## 公開前の確認

公開版のヘッダーには、配信用のHTMLを生成した日付を日本時間で表示します。日付にマウスを合わせるかタップすると、時刻も確認できます。ローカル版は `LOCAL` と表示します。

`npm ci` の後に `npm run lint` を実行すると、HTMLを検証し、JavaScriptとCSSを自動修正・整形します。
`npm run lint:check` はファイルを書き換えずに検査します。GitHub Pages には、整形チェックを含む検査に合格したコミットだけを公開します。

## 作者欄のロゴ

[X](https://about.x.com/ja/who-we-are/brand-toolkit)、[Bluesky](https://bsky.social/about/support/icons)、[GitHub](https://brand.github.com/foundations/logo) のロゴの権利は各社に帰属します。
