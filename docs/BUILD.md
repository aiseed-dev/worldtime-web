# ビルド・デプロイ手順

## 前提

- Python 3.12 以降
- マスター(都市・タイムゾーン・国の TSV、備考辞書 JSON、気候 JSON)はリポジトリ内 `masters/` にあります(2026-07-07 に旧リポジトリ WorldTimeCore の App_Data から取込済み。パスは `timejlib/masters.py` の `APP_DATA` 定数)。編集はここで直接行います。
- ビルドはタイムゾーンの計算をしません(2026-12-05、K16)。時刻・時差・サマータイムはすべてブラウザが内蔵のタイムゾーン情報(Temporal API)で計算するので、ビルド環境の tzdata には依存しません。
- 初回のみ仮想環境を作成:

```bash
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
```

## ビルド

```bash
./.venv/bin/python build_data.py   # 取得・変換層: App_Data → data/*.json
./.venv/bin/python generate.py     # 描画層: data/ + templates/ → public/
```

- `build_data.py` は件数と整合性チェック(未知のタイムゾーン・国コード等)を表示します。警告が出たら `timejlib/masters.py` の `TZ_ALIASES`(廃止 tz ID の正規化)や補正処理を確認してください。
- `generate.py` は `public/` を毎回作り直します(全削除→再生成)。ページ数・ファイル数が表示されます(2026-07 時点で約750ページ)。
- マスターだけ変えた場合も 2 コマンドとも実行してください(データ→描画の順)。

## ローカル確認

```bash
python3 -m http.server 5041 --directory public
# → http://localhost:5041/
```

- `public/_redirects` はリダイレクト表です(deb2 の Caddy 設定の元。配信はされません)。ローカルサーバーではリダイレクト(旧 URL・都市国家の Country ページ等)は動きません。
- 時計・変換・検索などは JavaScript(Temporal API)で動きます。Temporal 未対応ブラウザではポリフィル(`assets/vendor/temporal-polyfill.global.min.js`)が自動で読み込まれます。

## キャッシュバスティングの仕組み

`generate.py` が `assets/` の内容ハッシュ(md5 先頭8桁)をバージョン文字列として、HTML からの参照とJS モジュール間 `import` の両方に `?v=xxxxxxxx` を付与します。CSS/JS を変更してビルドすれば URL が変わるため、手動でのバージョン管理は不要です。

## タイムゾーンの決まり(tzdata、K34)

ビルドのたびに、この PC の tzdata(`/usr/share/zoneinfo`、Debian の `tzdata` パッケージ)から切り替えの表を書き出します(`public/assets/tzdb/`)。今の版は `head -1 /usr/share/zoneinfo/tzdata.zi` で分かります。

- Debian が tzdata を更新したら(`apt` の更新で入る)、作り直していつもどおり push と rsync。どのブラウザでも新しい決まりで計算されます。
- tzdata の更新を待てない急な変更(国が直前に発表したときなど)は、generate.py の `TZ_MANUAL` に手で書いて作り直します。tzdata に入ったら消します。
- 決まりが変わって略称や区域のまとめ方が合わなくなったら、generate.py の `TZ_NAMES`(略称と名前)と `LOC_FIX`(国のページの区域)を直します。

## デプロイ(deb2)

置き場所は deb2(DESIGN.md K19・§6)。Cloudflare Pages(worldtime-2e1.pages.dev)は使いません。

```bash
./.venv/bin/python generate.py
python3 tools/make_caddy.py public/_redirects > deb2/time-j.net.caddy   # リダイレクトを変えたとき
rsync -a --delete public/ deb2:/srv/timej/www/
```

- Caddy のサイト設定 `deb2/time-j.net.caddy` は `tools/make_caddy.py` が書き出します(手で直さない)。変えたときは deb2 の `/etc/caddy/sites/time-j.net.caddy` を置き換え、`sudo -u caddy caddy validate --config /etc/caddy/Caddyfile` が通ってから `sudo systemctl reload caddy`。Caddy はほかのサイトと共有で、全体の設定は aiai の持ち場です。
- `deb2/app.time-j.net.caddy`(「アプリで開く」の行き先、DESIGN.md K22)は手で書いたものです。deb2 の `/etc/caddy/sites/app.time-j.net.caddy` に置き、同じく validate してから reload。ファイルは time-j.net と同じ `/srv/timej/www` を使います(都市の URL では `app-open.html` を返す)。
- 切替前の確認は名前を deb2 に向けて: `curl -sk --resolve time-j.net:443:192.168.100.3 https://time-j.net/…`
- 本番の切替(SSL/TLS を「フル」、`time-j.net` と `www` の A レコードを deb2 へ)は DESIGN.md §7(旧サーバーは削除済みで、旧サイトには戻せない)。Cloudflare の画面と DNS はユーザーが行います。
- 世界時計アプリのリンク用ファイルは、`well-known/` を作ってファイルを置くと generate.py が `/.well-known/` に出します(今は置いていない。DESIGN.md D6)。

## 天気データ(Phase 4)

- Location ページの「現在の天気」(METAR)と「天気予報」(met.no)は、**WeatherStatic 側が生成する `weather.time-j.net/data/world/` の静的 JSON** をブラウザが直接 fetch します(assets/js/weather.js)。worldtime のビルドには天気データは不要です。
- 取得バッチは `../weather/WeatherStatic/fetch_world.py`(cron はそちらの運用)。対象都市マスター `WeatherStatic/master/world_cities.json` は本リポジトリの `tools/export_world_cities.py` が `data/locations.json` から生成します(build_data.py の後に実行)。スキーマは WeatherStatic の DATA_CONTRACT.md「world」節を参照。
- **ローカルで天気欄を確認する場合**: weather.js は localhost では同一オリジンの `/data/world/` を見るので、
  `cp -r ../weather/WeatherStatic/public/data/world public/data/world`
  で最新データをコピーしてください(public/ は再生成で消えるため、必要なときに都度コピー)。

## テスト版のページの QR コード

`assets/app/qr-app-test.svg` は https://time-j.net/app/test の QR コード(静的な画像、外のサービスは使わない)。URL を変えたときだけ作り直す。qrcode が入っている Python で:

```
python -c "import qrcode, qrcode.image.svg as s; qrcode.make('https://time-j.net/app/test', image_factory=s.SvgPathFillImage, box_size=10, border=2, error_correction=qrcode.constants.ERROR_CORRECT_M).save('assets/app/qr-app-test.svg')"
```

## Android 版(APK)を出す(K25)

APK はリポジトリに入れない。deb2 の `/srv/timej/download/`(dev:dev 755、ファイルは 644。sudo は要らない)に置き、
Caddy が `/app/download/` で返す(設定は tools/make_caddy.py が書く `handle_path /app/download/*`)。

順番は **APK を置く → Caddy → /app のページ**(aiai の管理者の確認、2027-01-01)。APK を置く前に、公開の住所でその APK を開かない(Cloudflare が 404 を覚えるおそれ)。

1. APK を deb2 に送る(初回は置き場所も作る):

```
ssh deb2 'mkdir -p -m 755 /srv/timej/download'
scp worldtime-1.2.0.apk deb2:/srv/timej/download/ && ssh deb2 'chmod 644 /srv/timej/download/worldtime-1.2.0.apk'
```

2. 初回だけ Caddy を入れる: `scp deb2/time-j.net.caddy deb2:/tmp/`、deb2 で `sudo install -m 644 /tmp/time-j.net.caddy /etc/caddy/sites/`、`sudo -u caddy caddy validate --config /etc/caddy/Caddyfile`、`sudo systemctl reload caddy`。
3. generate.py の `APK` にファイル名・版・大きさ・SHA-256 を入れて作り直し、いつもどおり push と rsync。
