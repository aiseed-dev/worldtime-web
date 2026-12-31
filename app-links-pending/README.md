# アプリのリンク用ファイル(time-j.net と www にはまだ置かない)

DESIGN.md K22。中身は worldtime リポジトリ doc/deep_links_server_setup.md(0215025)と同じ。
指紋は Play Console の「アプリ署名鍵」の SHA-256(ユーザーが 2026-12-30 にコピー)。

**app.time-j.net には先に出す**(2026-12-31、iOS の実機確認のため。generate.py が /_app/.well-known/ に写し、app.time-j.net の Caddy が /.well-known/ をそこへ読み替える。古い版のアプリは app.time-j.net を知らないので影響しない)。

**time-j.net と www には、2 つのファイルを別々の時期に置く。どちらも Worldtime 管理者が知らせてから。**

- assetlinks.json: **2026-12-31 に置いた**(well-known/)。Play Console のデジタル アセット リンクの確認が失敗したため。公開中の Android 1.0.0 の端末では、1.2.0 に更新されるまでサイトのリンクがアプリで開くことがある(承知のうえ)。問題が出たら well-known/assetlinks.json を消して作り直せば戻る
- apple-app-site-association: まだ置かない

| ファイル | 置く時期 | 早く置くと |
|---|---|---|
| assetlinks.json | Android 1.2.0 を Google Play で公開する直前 | 公開中の古い Android 版がサイトの全ページのリンクを取り、都市も開けない |
| apple-app-site-association | iOS 1.2.0 を App Store で公開する直前(Android より後) | 公開中の iOS 1.0 が都市ページのリンクでアプリを開くが、都市の画面へ移れない |

置くとき(ファイル 1 つずつ。app-links-pending/ はそのまま残す。app.time-j.net はここから出ている):

    mkdir -p well-known
    cp app-links-pending/assetlinks.json well-known/              # Android の時
    cp app-links-pending/apple-app-site-association well-known/   # iOS の時
    ./.venv/bin/python generate.py      # well-known/ → public/.well-known/(time-j.net と www)
    rsync -a --delete public/ deb2:/srv/timej/www/

Caddy の変更は要らない(apple-app-site-association を application/json で返す設定は time-j.net にもある)。
