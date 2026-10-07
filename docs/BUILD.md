# ビルド・デプロイ手順

## 前提

- Python 3.12 以降
- マスター(都市・タイムゾーン・国の TSV、備考辞書 JSON、気候 JSON)はリポジトリ内 `masters/` にあります(2026-07-07 に旧リポジトリ WorldTimeCore の App_Data から取込済み。パスは `timejlib/masters.py` の `APP_DATA` 定数)。編集はここで直接行います。
- `requirements.txt` の `tzdata` は必須です。Ubuntu 24.04 以降はシステムの zoneinfo に旧リンク名(Antarctica/South_Pole 等)が無く、`generate.py` が失敗するため、pip の tzdata パッケージにフォールバックさせています。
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

- `public/_redirects` は Cloudflare Pages 専用のため、ローカルサーバーではリダイレクト(旧 URL・都市国家の Country ページ等)は動きません。
- 時計・変換・検索などは JavaScript(Temporal API)で動きます。Temporal 未対応ブラウザではポリフィル(`assets/vendor/temporal-polyfill.global.min.js`)が自動で読み込まれます。

## キャッシュバスティングの仕組み

`generate.py` が `assets/` の内容ハッシュ(md5 先頭8桁)をバージョン文字列として、HTML からの参照とJS モジュール間 `import` の両方に `?v=xxxxxxxx` を付与します。CSS/JS を変更してビルドすれば URL が変わるため、手動でのバージョン管理は不要です。

## デプロイ(Cloudflare Pages)

ビルドはローカルで行い、`public/` を [cf-publish](https://github.com/aiseed-dev/cf-publish)(Python 製、wrangler/Node.js 不要)で直接デプロイします(Git 連携は使いません)。

```bash
./.venv/bin/pip install cf-publish          # 初回のみ
./.venv/bin/cf-publish public --project worldtime --dry-run   # 送信内容の確認
./.venv/bin/cf-publish public --project worldtime             # 本番(main)へデプロイ
```

- Pages プロジェクト名は **`worldtime`**(2026-10-07 作成)。配信 URL は https://worldtime-2e1.pages.dev/ 。
- 認証情報は環境変数 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`、または `~/.config/cloudflare/pages.env`(weather と共用)。
- 内容ハッシュで差分アップロードされるため、2 回目以降は変更ファイルのみ送られます。`_redirects` はルート直下に置けば Pages のルールとして登録されます。
- DNS 切替(www.time-j.net / time-j.net のカスタムドメインを `worldtime` プロジェクトに付け替え)は運用者自身が実行します。手順は下記「本番切替」。
- Cloudflare Pages の 1 デプロイあたりのファイル上限は 20,000(現状約780ファイルで余裕あり)。

## ディレクトリ構成

| パス | 役割 |
|---|---|
| `timejlib/masters.py` | 旧 App_Data の読込(TSV/JSON、tz ID 正規化、データ補正) |
| `build_data.py` | `data/*.json` の生成(スキーマは [DATA_CONTRACT.md](DATA_CONTRACT.md)) |
| `generate.py` | 全ページ生成、`_redirects`・検索/会議用 JSON・アセット配置 |
| `templates/` | Jinja2 テンプレート(`pages/` は静的記事の HTML 断片) |
| `assets/css`, `assets/js` | 自前 CSS / vanilla JS モジュール(Temporal API) |
| `assets/vendor/` | セルフホストする第三者ライブラリ(Temporal ポリフィル) |
| `data/`, `public/` | 生成物(Git 管理外) |

設計方針・決定事項は [DESIGN.md](DESIGN.md) を参照してください。

## 本番切替(time-j.net → Pages `worldtime`)

Pages 用 API トークンには DNS 権限が無いため、以下は Cloudflare ダッシュボードで行います(2026-10-07 時点で未実施。旧 C# 版が www.time-j.net で応答中)。

1. **Workers & Pages → worldtime → Custom domains → Set up a custom domain** で `www.time-j.net` を追加。ゾーンが同一アカウントなので、既存の www レコード(旧サーバー向け)を Pages 向け CNAME(`worldtime-2e1.pages.dev`)に置き換える確認が出る → 承認。
2. 同じく `time-j.net`(apex)を追加。apex は CNAME フラット化で自動設定される。
3. **ドメイン → time-j.net → Rules → Redirect Rules** で apex → www の恒久リダイレクトを作成(正規 URL は `https://www.time-j.net/`、canonical もそちらを指している):
   - 条件: Hostname equals `time-j.net`
   - 動作: Dynamic redirect、式 `concat("https://www.time-j.net", http.request.uri.path)`、ステータス 301、Preserve query string オン
   - Pages の `_redirects` はドメイン単位のリダイレクトに非対応のため、この方法が必要。
4. 確認: `curl -sI https://www.time-j.net/` の `cf-cache-status` が `DYNAMIC` でなくなり、HTML に `G-NDMMVEGBQ4`(GA4)が含まれれば新サイト。`curl -sI https://time-j.net/` が 301 で www に飛ぶこと。
5. 切替後: AdSense 管理画面で time-j.net の自動広告をオフ(DESIGN.md K9)、旧サーバー停止。
6. weather 側: `../weather/WeatherStatic/fetch_world.py` を cron に追加してデプロイすると、都市ページの天気欄と天気地図の気温が表示される(それまでは非表示で縮退)。

## 天気データ(Phase 4)

- Location ページの「現在の天気」(METAR)と「天気予報」(met.no)は、**WeatherStatic 側が生成する `weather.time-j.net/data/world/` の静的 JSON** をブラウザが直接 fetch します(assets/js/weather.js)。worldtime のビルドには天気データは不要です。
- 取得バッチは `../weather/WeatherStatic/fetch_world.py`(cron はそちらの運用)。対象都市マスター `WeatherStatic/master/world_cities.json` は本リポジトリの `tools/export_world_cities.py` が `data/locations.json` から生成します(build_data.py の後に実行)。スキーマは WeatherStatic の DATA_CONTRACT.md「world」節を参照。
- **ローカルで天気欄を確認する場合**: weather.js は localhost では同一オリジンの `/data/world/` を見るので、
  `cp -r ../weather/WeatherStatic/public/data/world public/data/world`
  で最新データをコピーしてください(public/ は再生成で消えるため、必要なときに都度コピー)。
