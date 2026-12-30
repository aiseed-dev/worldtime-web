# アプリのリンク用ファイル(time-j.net と www にはまだ置かない)

DESIGN.md K22。中身は worldtime リポジトリ doc/deep_links_server_setup.md(0215025)と同じ。
指紋は Play Console の「アプリ署名鍵」の SHA-256(ユーザーが 2026-12-30 にコピー)。

**app.time-j.net には先に出す**(2026-12-31、iOS の実機確認のため。generate.py が /_app/.well-known/ に写し、app.time-j.net の Caddy が /.well-known/ をそこへ読み替える。古い版のアプリは app.time-j.net を知らないので影響しない)。

**time-j.net と www に置くのは、Worldtime 管理者が知らせてから(Google Play の審査が通り、1.2.0 を公開する直前)。**
今置くと、公開中の古い版がサイトの全ページのリンクを取ってしまう。

置くとき:

    git mv app-links-pending well-known && git rm -q --cached well-known/README.md && rm well-known/README.md
    ./.venv/bin/python generate.py      # well-known/ → public/.well-known/
    rsync -a --delete public/ deb2:/srv/timej/www/

time-j.net、www、app.time-j.net の 3 つとも同じ /srv/timej/www なので、1 回で揃う。
Caddy は apple-app-site-association を application/json で返す設定済み。
