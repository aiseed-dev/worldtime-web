# time-j.net 静的化 設計書

旧 time-j.net(世界時計、ASP.NET Core 2.1、Google Cloud の VM data1)を、できるだけ現状を変えずに静的サイトへ置き換え、旧 .NET サーバーを止める。

- 作成: 2026-07-06 / **全面改訂: 2026-12-05**(移行を中心に組み直した。旧版の天気設計は付録A)/ **2026-12-29**: 置き場所を deb2 に決定(K19)
- 状態: **切替済み(2026-12-30)** — 本番は deb2。data1 は削除済み(VM は 2027-01-01、Google Cloud のプロジェクトはスナップショットごと 2027-01-02、ユーザー)。旧サイトには戻せない。残りは D6 のアプリのリンク(§8、K22)
- 関連: 作業手順は [BUILD.md](BUILD.md)、データの形は [DATA_CONTRACT.md](DATA_CONTRACT.md)、利用者向けは [MANUAL.md](MANUAL.md)

---

## 1. 目的と方針

- **移行の最大のネックは、旧サイトが古い .NET で動いていること**(K17)。ASP.NET Core 2.1 は 2021-08 にサポートが終わり、更新できない。同梱の tzdb も更新できず、時差を誤表示している(§3)。
- **目的は旧 .NET サーバー(と PostgreSQL)を止めること。** そのために、同じ URL・同じ内容の静的サイトに置き換える。
- このサイトは将来不要になる。**新機能は足さず、現状どおりにする**(K14)。
- 変えるのは一点だけ: **時刻・時差・サマータイムの計算をサーバーからブラウザに移す**(K16)。ブラウザ内蔵の tzdb を使うので、tzdb の更新作業が要らなくなる。
- 当面の役割は、**アプリ・姉妹サイトへのリンクによる送客**。AdSense の広告は**休止**(K21。設定 1 つで戻せる)。

## 2. 移行の完了条件

次の 4 つを満たせば切替できる。これ以外は切替の条件にしない(K17)。

1. www.time-j.net と time-j.net が deb2 の新サイトを返す。
2. 旧サイトで有効だった URL は、新サイトで 200(直接またはリダイレクト経由)になるか、§4.2 の「移さないもの」に載っている。
3. AdSense のプログラムを読み込まず、広告のあった所に自分のサイトの紹介が出ている(K21)。GA4(K7)が動いている。
4. 旧 .NET のプロセスと PostgreSQL を止めても、time-j.net について困ることが無い(data1 を消す仕事は aiai の持ち場)。

## 3. 旧サイトの現状(2026-12-05 実測)

| 機能 | 旧サイトの今 |
|---|---|
| 時刻・時差・サマータイム | 動いているが **tzdb が古い**。アルマトイを UTC+6(正: UTC+5)、パラグアイを「2026年10月4日にサマータイム開始」(正: 2024-10 に廃止、通年 UTC-3)と表示 |
| 都市ページの天気予報 | **1月6〜10日の予報のまま止まっている**(ロンドンで確認) |
| 都市ページの現在の天気・過去36時間の天気 | **空**(東京・ロンドン) |
| 空港の天気 /Metar、/MetarApp/…(約500 URL) | 説明文と空港リンクだけで、**データは「データがありません」** |
| 過去48時間の天気 /WorldTime/Weather/Weather36h/…(384 URL) | **表が空** |
| 為替(都市ページの通貨欄) | 数値は出ている(1 英ポンド = 208.8 円 等)。更新されているかは未確認 |
| 空港情報(羽田からの距離) | 出ている(旧 metar DB の空港マスター由来) |
| ブログパーツ(wg.time-j.net) | **ホストが応答しない**(既に停止) |
| 前段 | Cloudflare のプロキシ経由(`server: cloudflare`、`cf-cache-status: DYNAMIC`)。DNS は Cloudflare にある |
| time-j.net(apex) | www と同じ内容を返す(重複)。http は https://www へ 301 |

**結論**: 旧サイトの動的な付加機能(天気・空港の天気)は既に止まっている。止まっている機能を移さなくても、利用者から見た現状は変わらない(K17)。動いている本体は、時刻表示と静的な内容(都市・国・記事)である。

## 4. 範囲

### 4.1 移すもの(実装済み)

| 旧サイト | 新サイト | 状態 |
|---|---|---|
| トップ、地域 11、都市 516、国 209+EU、国一覧、都市一覧、検索 | 同じ URL で静的生成。時刻はブラウザで計算 | 済 |
| Uc 記事 7 本(サマータイム、GMT/UTC、ニューイヤー等)、About、プライバシーポリシー | 本文をそのまま移植 | 済 |
| 都市ページの気候(平年値) | ビルド時に焼き込み | 済 |
| 旧互換 URL(/Region/…、小文字 URL、都市国家の国ページ、/WorldTime/Now 等) | リダイレクト 88 本(301 が 84、302 が 4)+ /worldtime/… など大文字小文字違いの 301 | 済 |
| 末尾スラッシュの無い URL(旧サイトの形) | 転送せずそのまま 200。canonical・sitemap もスラッシュ無し | 済(2026-12-28) |
| 広告ユニット(旧スロット ID)、GA4、ads.txt | **広告は休止中(K21)**。戻すときの配置は旧配置どおり(K15)。記事・About・プライバシーポリシーは都市ページと同じ 4 枠、トップ・一覧は 336x280 を 2 枠(2026-12-28 に旧サイトと照合) | 済 |
| — | アプリ・姉妹サイトへの案内(ヘッダーと全ページ末尾、K15) | 済 |

旧サイトのクロール(790 URL)と deb2 の版を突き合わせた結果(2026-12-28): 721 が直接 200、66 が転送で 200、3 が 404。404 は旧サイトでも 404 の 2 件(/WorldTime/CL、/WorldTime/Location/America//Portland)とわざと外した物。

クロールに出てこない旧ページ /WorldTime/Now(スマホ用「世界の現在時刻」。世界時計アプリのリンクが使う)は、トップへ 301 にした(2026-12-29)。

### 4.2 移さないもの

| 旧サイト | 旧の状態 | 新サイトでの扱い |
|---|---|---|
| 空港の天気 /Metar、/MetarApp/…(約500 URL) | データなし | 作らない。404 ページで案内(D1) |
| 過去48時間の天気(384 URL) | 表が空 | 作らない。404 ページで案内(D1) |
| 都市ページの天気予報・現在の天気 | 止まっている | 新サイトには欄があり、weather.time-j.net のデータがあれば表示、無ければ欄ごと非表示(実装済み)。**切替の条件ではない** |
| スマホ用「世界の現在時刻」/WorldTime/Now | 動いている | トップ(主要都市の時計がある)へ 301 |
| アプリのリンク用ファイル /.well-known/assetlinks.json、apple-app-site-association | 200 で返しているが中身が壊れている | 今は置かない(404)。アプリの改修後に置く(D6、K22) |
| 為替(通貨欄) | 数値あり、鮮度不明 | 載せない(旧 DB 依存。K3) |
| 空港情報(羽田からの距離) | 出ている | 載せない(旧 metar DB 依存) |
| ブログ /wp、お問い合わせ、ブログパーツ /Wg・wg.time-j.net | — | 廃止(K4・K1・K2)。共通の 404 ページで案内 |
| アナログ時計、トップのクリック地図 | — | 廃止(スマホ対応できないため)。アナログ時計は 2027-01-02 に都市・国ページへ作り直した(K27) |

### 4.3 既に作った、旧サイトに無いもの

会議時間計算(/WorldTime/Meeting)、ニューイヤーの年の自動更新、天気予報の対象を日本以外の全都市に拡大(K12)。いずれも作成済みで、維持の手間はほぼ無い。K14 以前に作ったものなので、残すか消すかは D4 で決める(消しても切替には影響しない)。

## 5. 構成

```
[変換]  build_data.py      masters/(旧 App_Data の TSV・JSON) → data/*.json
[生成]  generate.py+Jinja2 data/*.json + templates/ → public/
[表示]  assets/js/         ブラウザで時刻・サマータイム・日の出日の入・検索・会議表を計算(Temporal API)
[配信]  deb2 の Caddy      public/ を /srv/timej/www に置き、deb2/time-j.net.caddy で配信
```

- 成果物 public/ は静的ファイルだけ(777 ファイル・約 12 MB)。サーバー側のプログラムは無い。
- ビルドはローカル(Python 3 + Jinja2 のみ。タイムゾーン計算はしないので tzdata も不要、K16)。
- URL は旧サイトのまま(SEO 資産保護)。ディレクトリ + `index.html` で生成し、Caddy が末尾スラッシュ無しの URL にもそのまま返す。

## 6. 置き場所: deb2(K19)

```
利用者 ──https──> Cloudflare(プロキシ、オレンジの雲)──https──> deb2 の Caddy ──> /srv/timej/www
                   SSL/TLS は「フル」                          自己署名の証明書
```

- **Caddy のサイト設定** `deb2/time-j.net.caddy` は `tools/make_caddy.py` が `public/_redirects` から書き出す(手で直さない)。配置先は `/etc/caddy/sites/time-j.net.caddy`。Caddy はほかのサイトと共有で、全体の設定は aiai の持ち場。
- 設定の中身:
  - time-j.net と www.time-j.net の両方で同じ内容を返す(旧サイトと同じ。canonical は www)
  - リダイレクト表(完全一致)は `map` で大文字小文字を区別して照合(Caddy の path 照合は大文字小文字を無視するため)。/Region/* は正規表現
  - /worldtime/… など WorldTime の大文字小文字違いは /WorldTime/… へ 301(旧サイトは区別しなかった)
  - 存在しない URL は 404.html を 404 で返す。`_redirects` 自体は 404
  - apple-app-site-association(拡張子なし)は Content-Type を application/json にする(D6 で置く場合)
- **証明書**: Cloudflare のプロキシの後ろなので自己署名(`/etc/caddy/certs/time-j.net.{pem,key}`)。Cloudflare の SSL/TLS は「フル」(「厳密」では開けない)。
- Cloudflare Pages(worldtime-2e1.pages.dev)は使わない(ユーザー「URL がややこしくなるし、ページ数が多くなりすぎ」)。

## 7. 切替手順と戻し方

**配置**(切替前・切替後とも同じ):

1. `.venv/bin/python generate.py`
2. リダイレクトを変えたときは `python3 tools/make_caddy.py public/_redirects > deb2/time-j.net.caddy`
3. `rsync -a --delete public/ deb2:/srv/timej/www/`
4. Caddy の設定を変えたときは、deb2 で `/etc/caddy/sites/time-j.net.caddy` を置き換え、`sudo -u caddy caddy validate --config /etc/caddy/Caddyfile` が通ってから `sudo systemctl reload caddy`
5. 切替前の確認は名前を deb2 に向けて行う: `curl -sk --resolve time-j.net:443:192.168.100.3 https://time-j.net/…`

**切替**(Cloudflare の画面と DNS はユーザーが行う):

1. Cloudflare の time-j.net で、先に「SSL/TLS」を「フル」にする。
2. `time-j.net` と `www` の A レコードを ecitizen.jp と同じ IP アドレスにする。オレンジの雲はそのまま。
3. http:// → https:// の転送は Cloudflare で働いている(確認済み)。

**切替後の確認**: 本番のページ、転送、404、広告が出ていないこと(AdSense のプログラムを読み込まない)と自分のサイトの紹介、GA4(HTML に `G-NDMMVEGBQ4`)、アプリのリンク用ファイル(D6 の決定どおりか)。

**戻し方**: 旧サーバー(data1)は削除済み(VM 2027-01-01、プロジェクト 2027-01-02)なので、A レコードを戻して旧サイトに戻る方法は使えない。旧サイトのデータベース・/var/aspnet/timej・ソースコード・nginx と systemd の設定の写しは debpc の `~/.local/share/data1-copy/` にある(aiai が 2027-01-02 に壊れていないことを確認)。

## 8. 切替までの残作業

| 作業 | 担当 | 状態 |
|---|---|---|
| deb2 への配置(ページ、Caddy のサイト) | time-j.net 管理者・ユーザー | 済(6b7d896 の版、2026-12-30) |
| 検査担当の指摘を確かめて直す | time-j.net 管理者 | 済(検査担当「切り替えてよい」) |
| SSL/TLS「フル」と A レコードの付け替え | ユーザー | 済(2026-12-30) |
| 切替後の確認 | time-j.net 管理者・aiai | 済(2026-12-30) |
| push | ユーザー | — |
| data1 を止める | ユーザー | 済(VM 2027-01-01、プロジェクト 2027-01-02。写しは debpc、§7) |
| アプリのリンク(D6、K22): アプリの改修 | Worldtime 管理者 | ユーザーの着手確認待ち |
| アプリのリンク: Play Console の指紋(アプリ署名鍵の SHA-256) | ユーザー | ファイルを置く前に |
| アプリのリンク: app.time-j.net の DNS | ユーザー | アプリの新しい版の公開前に |
| アプリのリンク: 2 つのファイル(time-j.net、www、app の 3 ホスト)、app.time-j.net の Caddy、都市ページの「アプリで開く」ボタン | time-j.net 管理者(Caddy は入れる前に aiai へ知らせる) | 新しい版の公開直前。時期は Worldtime 管理者が知らせる |

切替に**不要**なもの: weather 側の fetch_world.py の cron(天気欄は無くても縮退表示)、ECMWF 天気図、METAR ページの復活、アプリとの統合、Google マップ(使わない)。

## 9. 未決事項と決まったこと

| # | 論点 | 状態 |
|---|---|---|
| **D1** | 空港の天気(約500 URL)と過去48時間の天気(384 URL) | 作らない。404 ページで案内(旧サイトでも中身が空。最小限の修正の方針) |
| **D2** | 置き場所 | **deb2 に決定**(K19) |
| **D3** | data1 のほかのサイト | aiai の持ち場。ecitizen.jp は 2026-12-29 に deb2 へ切替済み |
| **D4** | 旧サイトに無い機能(§4.3) | 残す(消しても手間が増えるだけ) |
| **D5** | time-j.net(apex) | 旧サイトと同じく www と同じ内容を返す(canonical は www) |
| **D6** | アプリのリンク用ファイル(assetlinks.json、apple-app-site-association) | **決定(2026-12-30、K22)**: 都市のリンクをアプリで開くようにし、都市ページに「アプリで開く」ボタンも置く。それまでは置かない(404)。以下は決定前の記録。旧サイトの中身は壊れている(AASA は JSON として読めない、assetlinks の指紋は 30 バイトと継ぎ足しの 32 バイト)。Worldtime 管理者のおすすめは**置かない(404)**: アプリはリンクを使っておらず(行き先はどれもホーム画面)、Android の intent-filter に path が無いので、指紋が合うとサイトの全ページがアプリで開いてしまう。置く場合は `well-known/` にファイルを作れば generate.py が `/.well-known/` に出す。正しい指紋は Play Console の「アプリの署名」でユーザーが確かめる |

## 10. 時刻計算(K16)

- 時刻・時差・サマータイム・日の出日の入・会議表は、すべてブラウザで計算する。ビルド時には一切計算しない。
- HTML には都市名・国・座標などの変わらない情報だけを焼き込み、時刻の欄は `--` で出してブラウザが埋める。JavaScript が無い環境には `<noscript>` で注記する。
- タイムゾーン ID は IANA 形式(`Asia/Tokyo`)。旧 ID は build 時に正規化する(Asia/Chongqing→Asia/Shanghai、Europe/Kiev→Europe/Kyiv 等。URL は不変)。

### 10.1 ブラウザ対応状況(2026-07 時点)

- **Stage 4 / ES2026 確定**(2026-03-11)
- ネイティブ対応: Chrome 144+(2026-01)、Edge 144+、Firefox 139+(2025-05)
- 未対応: **Safari**(Technology Preview のみ)→ iPhone ユーザーが多い世界時計サイトでは **ポリフィル必須**

### 10.2 ポリフィル戦略

```html
<script type="module">
  if (typeof Temporal === "undefined") {
    await import("/assets/js/temporal-polyfill.js"); // @js-temporal/polyfill をセルフホスト
    globalThis.Temporal = polyfill.Temporal;
  }
  // 以降のアプリコードは Temporal 前提で書く
</script>
```

- ポリフィルは **`temporal-polyfill`(fullcalendar 製)v0.3.0** をセルフホスト(`assets/vendor/temporal-polyfill.global.min.js`、56KB)。当初案の @js-temporal/polyfill(200KB超)より大幅に軽量で、`getTimeZoneTransition` 含め仕様準拠を確認済み(実装時に変更)。外部 CDN 不使用(eCitizen と同方針)。
- ネイティブ対応ブラウザはポリフィルを一切ダウンロードしない(動的 import)。
- Safari がネイティブ対応した時点で自然にポリフィル配信が消滅する構造。

### 10.3 時刻計算の対応表(NodaTime → Temporal)

| 現行(NodaTime/C#) | 移行後(Temporal/JS) |
|---|---|
| `tzdb.nzd` 同梱 + `TzdbDateTimeZoneSource` | **不要**。ブラウザ内蔵の IANA tzdb を使用(`Temporal.ZonedDateTime`) |
| `ZonedDateTime(instant, zone)` | `Temporal.Now.zonedDateTimeISO(tzId)` |
| `IsDaylightSavingTime()` | 1月/7月のオフセット比較で DST 有無を判定し、現在オフセットと照合 |
| DST 境界キャッシュ(CacheData) | 不要。`zonedDateTime.getTimeZoneTransition("next")` で次の切替日時を直接取得 |
| 会議時間計算(Meeting.cs) | `Temporal.PlainDateTime` + `withTimeZone` 相当の変換で複数都市の対応表を生成 |
| タイムゾーン名(JST 等) | 時間帯.tsv 由来のマスター JSON(日本語名・略称)。フォールバックは `Intl.DateTimeFormat` の `timeZoneName` |
| 日の出日の入(SunCalculator.cs) | NOAA 天文アルゴリズムを JS へ移植。日付・座標から計算し Temporal で当該ゾーンの時刻に変換 |

注意点:

- ブラウザ内蔵 tzdb は OS/ブラウザ更新で自動追随する(現行のように tzdb を自前更新する運用が不要になる)。
  反面、古い端末では tzdb が古い可能性がある。ポリフィルは自前 tzdb を持つため、この点でも Safari フォールバックと整合。
- 秒針更新は `setInterval` 1 秒ではなく、`requestAnimationFrame` +秒境界合わせで表示ズレを防ぐ。
- タイムゾーン ID は IANA 形式(`Asia/Tokyo`)をそのまま URL・データキーに使う(現行の 場所 列と一致)。

## 11. 決定事項ログ

K5 は K18 で、K8〜K10 は K15 で改めた。K3・K3-2・K11 の天気関係は K17 により切替の条件から外れた。

| # | 日付 | 決定 |
|---|---|---|
| **K1** | 2026-07-06 | お問い合わせフォームは**廃止**(410)。eCitizen 前例に同じ |
| **K2** | 2026-07-06 | Web ウィジェット(/Wg、/Uc/WebWidget)は**廃止**(410) |
| **K3** | 2026-07-06 | 天気予報・METAR/TAF・為替レートは**後で詳しく検討**(保留)。Phase 1-2 はこれらなしで進められる構成とし、Location ページは検討結果が出てから欄を追加できるテンプレート構造にしておく。検討時の材料: Open-Meteo(CORS・キー不要)、yr.no ToS の User-Agent 制約、aviationweather.gov API の CORS 可否、ローカルバッチ+データのみデプロイ方式、metar DB の資産(空港マスター等) |
| **K3-2** | 2026-07-07 | Phase 4(天気予報・METAR/TAF)は **weather.time-j.net(Weather/WeatherStatic)側でどういう API(静的 JSON 等)を提供するかを決めてから、それに合わせて検討する**(ユーザー方針)。worldtime 側から気象 API を直接叩くのではなく、weather 側が配信するデータを利用する構想。Weather 側の API 設計時に worldtime の必要データ(都市別予報・METAR)を要件として持ち込むこと |
| **K4** | 2026-07-06 | ブログ(/wp 一式)は**廃止**(410)。今後の発信は **Facebook** で対応。ただし **/Uc/ ディレクトリの記事(Dst、GMT/UTC 解説等)は必要なので維持**し、静的生成の対象とする |
| **K5** | 2026-07-06 | ホスティングは **Cloudflare Pages**(eCitizen と統一)。ビルドはローカル、デプロイは cf-publish(2026-10-07 に wrangler から変更、ユーザー指示)。time-j.net の DNS 切替はユーザー作業 |
| **K6** | 2026-07-06 | フォントは **BIZ UD 系優先のシステムフォントスタック**(webフォントのセルフホストはしない)。例: `"BIZ UDPGothic", "BIZ UDGothic", "Hiragino Sans", "Noto Sans CJK JP", sans-serif`。Windows 10+ は BIZ UD 内蔵、他 OS は各システムフォントへフォールバック |
| **K7** | 2026-07-06 | Google Analytics は **GA4 測定 ID `G-NDMMVEGBQ4`**(ストリーム: www.time-j.net、ストリーム ID 5829281162)+ gtag.js を全ページ共通レイアウトに設置。旧 `UA-16580464-1`(analytics.js)は廃止 |
| **K8** | 2026-07-06 | Google AdSense は現行と同じ **`ca-pub-1546885182692889`** を継続使用。広告ユニットはレスポンシブ形式で作り直し、配置は Phase 1 テンプレート実装時に決定(D10)。旧サイトの 15 スロット ID は流用せず参考扱い |
| **K9** | 2026-07-06 | **自動広告(Auto ads)は不使用。手動配置ユニットのみ**。自動広告の方が収益は大きい(実績: 自動 ¥40,460 vs 手動 ¥15,110)が、レイアウトへの割込みがひどく UX を損なうため、**減収を容認して手動配置を選択**(ユーザー判断)。実装時の注意: コードスニペット自体は共通のため、AdSense 管理画面側で time-j.net の自動広告をオフにする必要がある(ユーザー作業) |
| **K10** | 2026-07-06 | 広告方針の方向性: **広告収益には依存しない。広告枠は自社サービスへの誘導(スマホアプリ worldtime、ecitizen.jp 等)に使う方が良い**(ユーザー発言)。D10 の配置検討では AdSense ユニットより自社誘導枠(アプリ紹介バナー等)を優先する |
| **K11** | 2026-07-07 | **Phase 4 を案A で実装**(§13)。現在の天気=METAR実測(aviationweather.gov)、予報=met.no、いずれも WeatherStatic 側の fetch_world.py がローカル取得し weather.time-j.net/data/world/ から CORS 付き静的 JSON で配信、worldtime はクライアント fetch(失敗時は欄非表示)。為替は eCitizen 側検討(§13.4)。アプリは Open-Meteo 直接取得(§13.2.1) |
| **K12** | 2026-10-09 | **天気情報は日本以外で充実させる。天気予報は日本以外の全都市(515)を対象とし、日本域(東京)は予報欄を意図的に空にする**(気象業務法の線引き。日本以外の予報は自由、というユーザー判断)。METAR 実測は観測なので日本も表示。世界の天気地図は廃止。将来は TAF・過去48時間・weather 側 ECMWF 予報図への導線で拡張 |
| **K13** | 2026-10-09 | **天気図も日本域を空白にする。範囲は日本の排他的経済水域(EEZ)で、重複主張域(千島・尖閣・竹島)と日韓共同開発区域をすべて含める(安全側)**。weather 側 publish_charts の海外向けセット(全球+大陸別 6 領域 × 海面気圧+降水/地上気温/地上風、6 時間刻み、ECMWF)として実装(figures/_blank.py、Marine Regions EEZ v12 CC BY 4.0)。worldtime は都市ページから地域の天気図にリンクする(公開 URL が決まってから)。ユーザー見解: 本サービスは海外向けなので日本域の空白で問題ない。日本以外の予報は met.no 等の予報の伝達であり自由 |
| **K14** | 2026-12-05 | **このサイトは将来不要になるため、できるだけ現状(旧 time-j.net)を変えずに静的化する。新機能は足さない**(ユーザー方針)。ECMWF 天気図・METAR アプリの復活・Flet 一本化はこのサイトでは行わない(アプリ側の話)。当面の目的は **AdSense の広告収入**と、**リンクで他のアプリ・サイトへ利用者を送ること** |
| **K15** | 2026-12-05 | K8〜K10 を改め、**旧サイトの広告ユニット(スロット ID)と配置をそのまま流用**: 都市・国・ニューイヤー・会議ページは 300x250 ×2(2 つ目は広い画面のみ)+ 970x90(広い画面のみ)+ 関連コンテンツ、トップは 336x280 + 関連コンテンツ、その他は 336x280。旧サイトの 160x600 サイドバーは新レイアウトに枠が無いため省略。404 には出さない(AdSense ポリシー)。ads.txt を追加。全ページ末尾にアプリ(App Store・Google Play・app.timej.net)と姉妹サイト(気温と雨量の統計・市町村情報)の案内、ヘッダーにも同じリンク。自動広告は引き続き不使用(K9、AdSense 管理画面でオフにするのはユーザー作業) |
| **K16** | 2026-12-05 | **時刻はサーバー(ビルドを含む)で計算せず、すべてブラウザの機能で計算する**(ユーザー方針。このサイトで唯一の新機能)。ブラウザ内蔵の IANA tzdb を Temporal API で使い、Safari 等にはポリフィル。ビルド時に残っていた唯一の計算(都市ページの標準時オフセット、noscript と初期表示用)を削除し、ビルドは tzdata に依存しなくなった。理由の実例(2026-12-05 実測): 旧 C# サイトは tzdb が古く、アルマトイを UTC+6(正: 2024-03 から UTC+5)、パラグアイを「2026年10月4日にサマータイム開始」(正: 2024-10 にサマータイム廃止、通年 UTC-3)と表示している。静的版はどちらも正しく表示 |
| **K17** | 2026-12-05 | **移行を最優先にする。最大のネックは旧サイトが古い .NET(ASP.NET Core 2.1、2021-08 サポート終了)で動いていること**(ユーザー)。切替の条件は §2 の 4 つだけとし、天気欄・空港の天気など付加的なものは切替を待たせない。旧サイトで既に止まっている機能(§3)は、移さなくても「現状を変えない」(K14)に反しないとみなす |
| **K18** | 2026-12-05 | **ホスティングは Cloudflare Pages を前提にしない。deb2 を使ってもよい**(ユーザー。K5 を改める)。ビルド成果物はどこに置いても動く静的ファイルとし、置き場所は §6(D2)で決める |
| **K19** | 2026-12-28 | **置き場所は deb2(Caddy、Cloudflare プロキシの後ろ、自己署名の証明書、SSL/TLS は「フル」)**(ユーザー。K18 を確定、K5 の Cloudflare Pages はやめる。理由「URL がややこしくなるし、ページ数が多くなりすぎ」)。方針は「最小限の修正」「広告は残す」「あまり修正せずに適当な時期に終わりにする」。Google マップは使わない。12-06 の「VM ごと deb1 に移すまで切り替えない」は取り消し |
| **K20** | 2026-12-29 | time-j.net に管理者と検査担当のセッションを置く(ユーザー)。push、Cloudflare の画面、DNS はユーザーが行う |
| **K21** | 2026-12-30 | **AdSense は休止**(ユーザー「Adsenseは、セキュリティ上の大きな欠陥」「広告収入は大きかったです。でも、攻撃側になります。止めると言うよりは、休止にします」。aiai 経由)。K15・K19 の「広告も残したい」を改める。generate.py の `ADS_ENABLED = False` で AdSense のプログラムも広告枠も出さず、広告のあった所に自分のサイトの紹介を 1 か所(`_house_ad.html.j2`、weather.time-j.net。文とリンクだけで、外のプログラムと Cookie は使わない)。プライバシーポリシーの広告の記述も同じ設定で切り替わる。ads.txt と AdSense のアカウントはそのまま。戻すときは `ADS_ENABLED = True` にしてビルドするだけ |
| **K22** | 2026-12-30 | **DNS を切り替えた**(ユーザー)。本番は deb2。**time-j.net は閉じない**(ユーザー「time-j.net はいずれ閉じるというのはおかしい」。ドメインは weather.time-j.net などでも使う)。K14・K19 の「終わりにする」は「機能を足さない」の意味で読む。**D6**: ユーザー「都市のリンクを、アプリで開くようにするか」「都市ページに「アプリで開く」ボタンも置く」。Worldtime 管理者と決めた形: ホストは time-j.net、www、app.time-j.net、パスは /WorldTime/Location/ と /WorldTime/Place/(Place は 301 の前にアプリが受け取る)。AASA は `{"applinks":{"details":[{"appIDs":["RLBR69HS9S.net.timej.worldtime"],"components":[{"/":"/WorldTime/Location/*"},{"/":"/WorldTime/Place/*"}]}]}}`、assetlinks.json はパスなし・`dynamic_app_link_components` なし・指紋は Play Console の「アプリ署名鍵の証明書」SHA-256。3 ホストすべてで 200・転送なし・application/json(1 つでも欠けると Android 11 以前はどれも開かない)。順番: アプリの改修 → ファイルを置く → すぐ新しい版を公開 → 実機で確認(改修前に置くと Android でサイトの全ページがアプリに取られる)。同じドメインのページ内のリンクではアプリは開かない(iOS の Safari の仕様)ので、ボタンの行き先は app.time-j.net。サイトの都市 516 件のうち 17 件はアプリに無い(扱いは Worldtime 管理者) |
| **K23** | 2026-12-30 | **アプリの紹介とプライバシーポリシーを time-j.net/app/ と /app/privacy に置く**(ユーザーの決定、Worldtime 管理者から依頼。「Web は当面 time-j.net のまま。アプリのページも time-j.net に置く」「開発者名は個人名(Yasuhiro Niji)」)。ポリシーの文は worldtime リポジトリ doc/privacy.html(b31f5c8)のまま、見出しの id(policy-N)も保つ。改定日は generate.py の `APP_PRIVACY_REVISED`。紹介は旧 app.timej.net の文と画像(assets/app/)。ナビと紹介枠の「アプリ」は /app へ。app.timej.net からの転送は timej リポジトリ側 |
| **K24** | 2026-12-31 | **広告を休止している枠を、世界時計アプリのテスター募集に替え、/app/test を置く**(ユーザーの言葉、Worldtime 管理者から依頼。「Adsenseのかわりにこういうことをしてくれる人を募集したらどうか」「すぐに募集しましょう」「Discordも使いましょうよ」)。謝礼・特典に読める言葉は入れない(Apple 審査ガイドライン 2.2)。Discord は普通のリンクだけ(K21)。Discord のサーバーは「time-j.net」(気象・時間・暦のコミュニティ、ユーザー「気象、時間、暦に関するコミュニティを作ったほうがいい」)で、テスター募集はその中の「アプリを試す」チャンネル。招待リンクは generate.py の `DISCORD_INVITE`(None の間はボタンを「準備中」)。枠の案内は開くたびに 1 つを選んで出す(ユーザー「ひとつではなくて、開く毎に変えられるようにしておいて」、12-31)。いまはテスター募集・weather.time-j.net・Discord「time-j.net」の 3 つ。並びは _house_ad.html.j2、JS が無いときは先頭(テスター募集)。テスト版のリンク(generate.py の `TESTFLIGHT_URL` / `PLAY_TEST_URL`)は /app/test だけに置き、/app と枠からは /app/test へ。どちらかが入ると /app の 1 行と枠の文が「1.2.0 を先に試せます」に替わる。`ANDROID_GROUP_URL`(新しい Android アプリの協力者の Google グループ)が入ると /app/test#android-group の欄と枠の案内が出る。/app/test の広い画面には QR コード(静的な画像、作り方は BUILD.md)。本番は招待リンクが決まってから。2027-01-01 に `TESTFLIGHT_URL` を入れた(iPhone・iPad だけ先に出す。TestFlight は iOS 16 以降)。Android は Google Play のテストではなく time-j.net の APK で配る予定(K25)なので `PLAY_TEST_URL` は None のまま、Android のボタンは「準備中」、入れ方は「準備中、Discord でお知らせ」。iOS だけの間は /app と枠の文に「iPhone・iPad で」を付ける |
| **K25** | 2027-01-01 | **世界時計の Android 版(APK)を /app で配る準備**(ユーザー「今回のバージョンをtime-j.netで配布しましょう」、Worldtime 管理者から依頼)。APK はリポジトリに入れず deb2 の `/srv/timej/download/` に置き、Caddy が `/app/download/*` をそこへつなぐ(rsync --delete で消えない、Content-Type は application/vnd.android.package-archive)。版ごとに別のファイル名(Cloudflare が .apk をキャッシュするため)。generate.py の `APK`(ファイル名・版・大きさ・SHA-256)が None の間は /app の欄も案内も出さない。`APK_INSTALL_NOTES` の 2 文は実機で確かめてから 。2027-01-02: 1.2.0(ビルド 20)は Play の自動保護の検査が入っていて Play 以外から入れると使えないため配らない。作り直したビルド 22(93,084,337 バイト、SHA-256 6fe7c222…51998)を `APK` に入れた。`APK_INSTALL_NOTES` は True、上書きの文は「今の世界時計が入っている場合は、上書きで入ります」だけ(お気に入り等が残るかは実機の確認まで書かない)。/app/test の「Android で試す」は APK を直接ダウンロード、入れ方に Android の行。APK が入ると /app と広告の枠の「iPhone・iPad で」が外れる。上書きの案内(`APK_INSTALL_NOTES`)は実機の確認まで出さない。「今のアプリがテスト版に置き換わる」は iPhone・iPad だけの文にした |
| **K26** | 2027-01-02 | **デザインを見直す**(ユーザー「Webサイトのデザイを真剣に考えて」「残りのページも同じ形にそろえて」)。URL・内容・時刻の計算は変えず、見た目と読みやすさだけを直す。都市・国ページは先頭に今の時刻を大きく、「日本より○時間遅れています」を見出しに(`_now.html.j2`)。トップの先頭に検索、主要都市はスマホで 2 列。見出しの帯をやめ、変換の欄を枠にまとめる。一覧の表(地域・EU・ニューイヤー・国のタイムゾーン別)はスマホで 1 行を 1 枚のカードに(`table.cards` と `data-label`)。時差早見表は行の名前を固定。都市一覧は都市名と国名を 1 行に。スマホのナビは 1 行で横に送る |
| **K27** | 2027-01-02 | **アイコンとアナログ時計を足す**(ユーザー「わかりやすくアイコンを増やしたらどうか」「アナログ時計も作って」)。アイコンは自分で描いた SVG(`assets/icons/*.svg`)を CSS の mask で使い、色は文字の色に合わせる(`class="ico ico-名前"`。外のフォント・プログラムは使わない)。付ける所はナビ、都市・国・トップの見出し、トップのツール・読み物、サマータイムの印(☀ の絵文字から替える)。アナログ時計は都市・国ページの現在時刻の欄に SVG で置き、針は location.js が毎秒回す。日の出前・日の入り後は文字盤を夜の色にする(国ページは代表の場所の緯度経度で判断)。旧サイトのアナログ時計は「スマホ対応できない」ため廃止していたが(§4.2)、これは作り直した物 |
| **K28** | 2027-01-02 | **宣伝は、右に余白がある画面では本文の右の列に出して目立たせる**(ユーザー「このような宣伝は、右サイドに余白があるときは、右サイドに表示させて目立つように」)。広告を休止している間(`ADS_ENABLED = False`)だけ、案内の枠(_house_ad)とアプリの案内(_promo)を本文の横の `.side` に置く。幅 1240px 以上は本文の右に並べ、スクロールしても見える(sticky)。それより狭い画面は本文の下。案内の枠は色付きの背景と塗りのボタンで目立たせる。AdSense を戻すときは、旧配置どおり本文の中に出す(K15) |
| **K29** | 2027-01-02 | **広い画面の右の列に「よく使われるページ」**(ユーザー「右に余白がある広い画面では、よく使われるページへのリンクを貼るのもいい」)。主な都市 8 つ(今の時刻つき、generate.py の `SIDE_CITY_IDS`)と、会議時間の計算・国と地域の一覧・サマータイムについて。都市はアクセスの数ではなく、日本から調べることの多い都市を選んだもの(GA で確かめたら入れ替える)。狭い画面では出さない。案内の枠と一緒にスクロールしても上に残る。アプリの案内(_promo)は本文の終わりに戻す(列の下に置くと、上に残る部分に隠れて見えないため) |
| **K30** | 2027-01-02 | **天気をアイコンで表示**(ユーザー「天気もアイコン表示がいいのでは」)。weather.js に自分で描いた色付きの SVG(晴れ・晴れ時々曇り・曇り・雨・雷・みぞれ・雪・霧、夜は月)。現在の天気は大きなアイコンと気温、観測が日の出前・日の入り後なら月。天気予報は表をやめ、1 日を 1 枚のカードにして横に並べる(狭い画面は横に送る)。気温は整数に丸めて「最高 / 最低」 |
| **K31** | 2027-01-02 | **日本時間との変換を今風に**(ユーザー「これは、もう少し現代的にできますね」)。年・月・日・時・分の選択欄 5 つとボタン 2 つをやめ、現地と日本の「日付・時刻」の入力欄(ブラウザの日付・時刻の選択)を左右に並べる(狭い画面は上下)。片方を変えるともう片方がすぐ変わる。「今の時刻に戻す」ボタン。サマータイムで飛ぶ時刻は後ろにずらして計算し、その旨を出す(`_convert.html.j2`)。日の出・日の入りと会議時間の日付も同じ日付の入力欄にし、変えるとすぐ計算する |
| **K32** | 2027-01-02 | **世界時計アプリの新しいアイコン**(Worldtime 管理者から。ユーザー「time-j.net管理者にも新しいアイコンを使うようにいって」)。/app の `assets/app/app_icon.svg` を昼夜の絵に替え、共有用の画像も同じアイコンと青い線にして `og-worldtime.jpg` に名前を変えた(共有先に古い画像が残らないように)。サイトの favicon.ico は旧サイトからの時計の絵で、アプリのアイコンではないので変えない |
| **K33** | 2027-01-02 | **サマータイムは色で表す**(ユーザー「サマータイム中をアイコンだけでなくて「XXDT、UTC+X」等の色を変えることで表示して」「サマータイムがない場所は現状のまま」「夏は暖色、冬は寒色」「将来的に天気予報を入れるときに問題になるので」)。太陽の印(dstmark)は天気の晴れと紛らわしいのでやめた。サマータイムのある所だけ、略称・UTC との時差・JST との時差を、夏時間中は暖色(`is-summer`)、標準時間中は寒色(`is-winter`)にする(timej.js `dstSeason`/`markSeason`)。トップ、地域・EU・国の一覧、都市の現在時刻と変換、会議時間の見出し。地域の一覧の「サマータイム」列(導入/なし)は色で分かるので外した(ユーザー「アジア等で、サマータイムを消せますよね」)。会議時間の見出しの時差は、今日ではなく選んだ日のものにした |
| **K34** | 2027-01-02 | **タイムゾーンの決まりはサイトの tzdata を使う**(ユーザー「サイトの tzdata を使う形で作り直して」「手作業でも入るようにした方がいいのでは」)。ブラウザのデータは更新が遅れ(Chrome 156 にキューバの 2026f の変更が無い)、見る人で答えが変わるため。時刻の計算は今まで通りブラウザ(Temporal)だが、「いつ何時間ずれるか」は generate.py が debpc の tzdata(Debian の tzdata パッケージ)から 2000〜2040年の切り替えの表を書き出し(`public/assets/tzdb/tzdb.<hash>.json`、約100KB、圧縮で約20KB、同じ表はまとめる)、`<meta name="tzdb">` で各ページに知らせる。timej.js は地点を固定のずれ(`-04:00` など)に置き換えて計算する(`nowIn`/`inZone`/`localToZoned`/`nextTransition`)。表が読めないとき・表に無い地点と期間はブラウザのデータ。tzdata が間に合わない急な変更は `TZ_MANUAL` に手で書く。旧 DB のままの名前(`TZ_NAMES`)と国のページの区域のまとめ方(`LOC_FIX`、カナダ)も generate.py で直す。サマータイムの有無(has_dst)は表から決める(今日から 2 年の間に切り替えがあるか) |
| **K35** | 2027-01-02 | **トップを「自分で都市を選べる世界時計」に**(ユーザー「Time.is や Laxis 世界時計に負けないサイトにしろ」)。現在地(端末のタイムゾーン)の時刻を秒まで大きく、日付・略称・UTC との差・日の出と日の入り。その下に都市を最大 24 並べる(初めは主要 16 都市)。都市の追加(名前・ふりがな・国名・英語で検索)と削除は localStorage に保存、「この時計のリンクをコピー」で `/?c=id,id` を共有、スライダーで前後 24 時間を 15 分刻み、12/24 時間表示、全画面。昼・夜はその都市の日の出・日の入りで決め、夜のカードは濃い色。各カードに日本との差。データは `public/data/cities.json`(`worldclock.js`)。都市ページの現在時刻にも今日の日の出・日の入りと全画面のボタンを足した |
| **K36** | 2027-01-02 | **会議時間の計算を横一列のタイムラインに**(World Time Buddy の形)。都市(最大 10)ごとに、いちばん上の都市(基準)の選んだ日 0 時から 24 時間を 1 時間ずつの列で並べる。業務時間(9〜18 時)は色、夜(22〜7 時)は灰色、日付が変わる所に線と日付、全員の業務時間に入る列に ✓、今の列に「今」。列を押すと全員のその時刻を下にカードで出し、文章でコピーできる。「基準に」で並びの先頭を入れ替え。並びは localStorage、`?c=id,id&d=YYYY-MM-DD` で共有。都市のデータはトップの世界時計と同じ `cities.json`(`meeting.json` はやめた) |
| **K37** | 2027-01-02 | **都市ページの日の出・日の入りを見てわかる形に**。文章(「…の日の出は 05:42、…」)をやめ、日の出・日の入り・昼の長さを大きな数字のカードで、前日より何分長い・短いか、0〜24 時の帯に昼の部分を明るく、今の位置に赤い線。白夜・極夜はその旨を色付きで |
| **K38** | 2027-01-02 | **端末の時計が合っているかを出す(Time.is と同じ)、日本の場所の変換は相手を選べる**。サイトの応答の Date ヘッダー(Cloudflare の時計、1 秒単位)を `HEAD /favicon.ico`(Cloudflare のキャッシュから返り、サーバーには届かない)で何回か読み、秒が変わる瞬間が往復の真ん中に来るように送って幅を絞る(12 回まで、幅 0.08 秒か往復の 1.2 倍まで)。ずれは 0.1 秒単位で「端末の時計が 5.3秒進んでいます」、0.1 秒未満は「正確です」、1 秒以上はページの時刻を正しい時刻に直して表示(`timej.js` の `nowInstant`/`nowMs`、このタブで 30 分)。トップの現在地と都市・国ページの現在時刻に出す(`clockcheck.js`)。東京・日本のページの「日本時間との変換」は東京↔日本で意味がないので「世界の時刻との変換」にし、相手を UTC と主要都市から選べる。日本の場所では「日本 …」の行も出さない |

## 12. 実装記録

### Phase 0+1 完了(2026-07-06)

- 構成: `build_data.py`(旧 App_Data → data/*.json)、`generate.py` + Jinja2(→ public/、532ページ・541ファイル)、`timejlib/`(Python 読込層)、`assets/js/`(vanilla JS モジュール)。Python は `./.venv`(Jinja2 + tzdata)。
- 生成ページ: Home、Area×11、Location×516、LocationIndex、Search、About、PrivacyPolicy。
- クライアント JS: `timej.js`(Temporal ブート+ゾーン計算共通)、`clock.js`(毎秒更新、`data-tz` 属性ベース)、`location.js`(タイムゾーン情報・DST情報・双方向変換・時差早見表・日の出日の入)、`sun.js`(NOAA 天文計算)、`search.js`(かな正規化つきクライアント検索)。
- 検証済み: NY(EDT・次回切替 2026-11-01 01:00 EST・日の出 5:31/日の入 20:30)、デリー(UTC+5:30・JST-3:30・30分単位早見表)、ブエノスアイレス(3セグメント URL・南半球冬の日照)、オークランド(日付跨ぎ)、DST マーク表示、検索(ぱり/フランス/new_york)、モバイル 375px 表示。コンソールエラーなし。
- 旧 tz ID の正規化(build 時): Asia/Chongqing→Asia/Shanghai、America/Godthab→America/Nuuk、Europe/Kiev→Europe/Kyiv(場所 ID・URL は不変)。

### Phase 2 完了(2026-07-07)

- 追加ページ: **Country×209**(単一/複数タイムゾーン国を1テンプレートで対応、説明/備考/TZ備考辞書を表示)、**Country/EU**(加盟27カ国一覧)、**ListOfCountries**(252カ国・50音別)、**カウントダウン ニューイヤー**(/WorldTime/Home/NewYear、年は自動更新のエバーグリーン化)、**会議時間計算**(/WorldTime/Meeting、新規ツール — 旧 Meeting.cs は現行サイトでルート未接続の死蔵コードだったため新設計)、**Uc 記事×7**(Index/Dst/GmtUtc/NewYear/News/WorldCountries/Link を Razor 除去で自動変換移植)。総ページ 752・総ファイル 768。
- `public/_redirects` 生成開始: citystate 41カ国(Country/{a2}→Location)、旧特殊コード AC/AN/DG/EA/IC/TA、/WorldTime/{US,CA,AU,BR,MX,RU,EU,AQ} ショートカット、/Region/* → /WorldTime/Area/*。
- データ補正: TWorld.tsv の GB の EU フラグを離脱済みとして無効化(ビルド時補正)。locations に genzone(現ゾーン)、countries に eu を追加(DATA_CONTRACT 更新済み)。
- バグ修正: sun.js の日の出計算が UTC 暦日基準のため UTC+14 圏(キリバス等)で1日ずれる問題(現地日付一致で暦日を探索する方式に修正)。アセットの キャッシュ更新は内容ハッシュ版数(`?v={md5}`)をページ参照とモジュール間 import の両方に付与して解決。
- 検証済み: US(7ゾーン・都市グルーピング・フェニックス/ハワイの夏時間なし判定)、RU(11ゾーン)、EU(27カ国)、会議表(東京0:00=NY前日11:00=ロンドン前日16:00)、ニューイヤー(キリスィマスィ島が最先行・初日の出カウント正常)、Uc記事表示・画像。コンソールエラーなし。

### Phase 4 完了(2026-07-07)

- **weather 側**(WeatherStatic リポジトリ): `weatherlib/world.py` + `fetch_world.py` を新設。met.no locationforecast(112都市、UA 明示・0.3秒間隔)+ aviationweather.gov METAR(382 ICAO を100件ずつ4リクエスト)→ `data/world/` → `public/data/world/` 同期(461ファイル、全量2分30秒)。`public/_headers` に `/data/world/*` の CORS を自動保証。スキーマは WeatherStatic の DATA_CONTRACT.md「world」節(ソース中立)。都市マスター `master/world_cities.json` は worldtime 側 `tools/export_world_cities.py` が生成(391都市)。
- **worldtime 側**: locations.json に icao/forecast を追加、Location テンプレートに「現在の天気」「天気予報」セクション(該当都市のみ、`hidden` 初期状態)、`assets/js/weather.js`(METAR→天気/気温/湿度(Magnus式)/風の日本語表示、met.no symbol_code→日本語マップ、日付は Temporal で現地時刻表示、出典表記付き、取得失敗時は欄非表示)。localhost では同一オリジン `/data/world/` を参照(ローカル検証用)。
- 検証済み: ロンドン(METAR 快晴25°C+8日予報+出典表記)、東京(METAR のみ・予報欄なし)、コンソールエラーなし。
- データ補正: Europe/Uzhgorod・Europe/Zaporozhye を Europe/Kyiv に正規化(tzdb 2022b の統合、システム tzdata に旧 ID が無くビルド失敗したため)。WeatherStatic の venv に tzdata パッケージを追加。
- **世界の天気地図**(/WorldTime/Map): 2026-07-07 に自前 SVG 基図+weather 側 map.json で実装したが、**2026-10-09 に廃止(ユーザー判断「地図はもうやめる」)**。map.html.j2・map.js・worldmap-base.svg・tools/build_worldmap.py と weather 側の map.json 組み立てを削除。/WorldTime/Map は 404。
- **運用(ユーザー作業)**: weather 側 cron に fetch_world.py を追加、weather と worldtime 両サイトのデプロイ。

### 旧サイトとのページ突き合わせ(2026-10-22)

旧サイト www.time-j.net を幅優先でクロール(取得 794 ページ、リンク先を含め 1,708 URL)し、静的版と突き合わせた。

- **旧サイトで有効だった 781 URL はすべて静的版で 200 に到達**(直接、または _redirects 経由。worldtime-2e1.pages.dev で実測)。都市 498、国 210 + 都市国家リダイレクト 41、地域 11、各種ショートカット、記事、About/PrivacyPolicy を含む。
- 修正: 旧ナビの小文字 URL(/about/、/privacypolicy/、/uc/…、/uc/gmt-utc/、/uc/world-countries/)は Pages では 404 だったため 301 を追加(generate.py の LEGACY_LOWERCASE)。Pages の _redirects は大文字小文字を区別することを実測で確認済み(ループしない)。
- 修正: 気候データが空の都市(平壌・ヴィエンチャン)で空の表と「出典: None」のリンク切れが出ていた → 表ごと非表示。出典の機関名だけ・URL だけの都市も崩れないようにした。記事内の旧リンク(/WorldTime/CL、/uc/gmt-utc/、/wp/)を修正。
- 静的版に無い旧ページ(意図的な廃止または未決):

| 旧 URL | 件数 | 状態 |
|---|---|---|
| /Metar、/Metar/{World,Japan,HowToRead,Link} | 5 | 空港の天気セクション。**未決**(データは weather 側 fetch_world で取得可能) |
| /MetarApp/MetarTaf/{ICAO}、/MetarApp/Metar | 496 | 空港別 METAR/TAF。**未決**(上と一体) |
| /WorldTime/Weather/Weather36h/{都市} | 384 | 都市別の過去48時間の天気。**未決**(METAR 履歴 API で再現可能) |
| /wp、/wp/archives/* | 36(リンク分) | ブログ。廃止(K4) |
| /contacts | 1 | 廃止(K1) |
| /uc/webwidget | 1 | 廃止(K2) |
| /careers | 1 | 未生成(旧 robots.txt で除外していた募集ページ) |

- /WorldTime/Area/Antarctica と /WorldTime/Area/Australia は旧サイトどおり国ページ(AQ/AU)へ 302 にした(2026-12-05、K14。sitemap からも除外)。
- Uc 記事 7 本の冒頭に残っていた Razor の断片を除去し、本文が旧サイトと一致することを確認(2026-12-05)。About の更新記録を復元。

### 旧サイトからの意図的な逸脱

1. Area ページの現在時刻は自動更新に変更(旧は「再読込してください」の静的表示)。
2. Home のクリッカブル世界地図(image map)は廃止し、地域リンクグリッド+主要都市の生時計グリッドに置換(レスポンシブ非対応のため)。
3. Location ページの天気予報・METAR・為替・空港情報欄は K3 決定まで非搭載。アナログ時計(CoolClock)は廃止。
4. About/PrivacyPolicy からお問い合わせフォームへの参照を削除(K1)。About の古い更新履歴・サービス追加予定の節は削除。
5. 都市一覧(LocationIndex)は「地域別 × 50音順」の単純構成に変更。
6. meta description に現在時刻を含めない(静的化のため不可能)。
7. US/CA/AU/BR/MX/RU/AQ の国別特製ビュー(州別グルーピング・地図等)は汎用の複数ゾーンテンプレートに統合(Phase 2)。
8. 会議時間計算(/WorldTime/Meeting)は旧サイトに無い新規ツール(旧 Meeting.cs は未使用コードだった)。
9. カウントダウン ニューイヤーは年を JS で自動判定するエバーグリーンページに変更(旧は毎年手動更新)。
10. ListOfCountries のモバイル用50音ページ分割(/WorldTime/ListOfCountries/x{n})は廃止し、レスポンシブな1ページに統合。

## 付録A. 天気(Phase 4)の設計記録(2026-07-07)

切替の条件ではない(K17)。経緯の記録として残す。

### A.1 前提(weather 側調査の結果)

- WeatherStatic(weather.time-j.net)は**気象庁データによる日本国内専用**: 地点マスター1,286、予報=主要57都市(bosai JSON)、現在値(アメダス+推計気象分布)、平年値。ローカル cron(毎日5回)+ Cloudflare Pages の配信基盤が稼働済み。
- **世界の都市の予報・METAR のデータは weather 側に存在しない**(旧 WorldTimeCore が独自に Met Norway を都度 fetch し、metar PostgreSQL DB を持っていた)。為替機能も無い。
- worldtime の必要量: 天気予報 112都市(Met Norway 系の紐付けが有効な都市)、METAR 385都市(観測値id=ICAO)。

### A.2 提案: weather 側に「世界の天気」レイヤーを新設(案A、推奨)

WeatherStatic の既存 cron・デプロイ基盤に世界向け取得層を追加し、worldtime はその静的 JSON を fetch する。

```
[weather 側・新設]
fetch_world.py(ローカル cron、既存の1日5回に相乗り)
  ├─ Met Norway locationforecast/2.0(compact)× 対象都市
  │    サーバー側取得なので ToS の User-Agent 識別要件を満たせる
  ├─ aviationweather.gov の METAR キャッシュ一括ファイル(全局分を1リクエスト)
  │    → 385 ICAO 分を抽出(TAF も同様)
  └─ 出力(weather の public/ に含めてデプロイ):
       /data/world/forecast/{place}.json   (都市別・3〜7日予報、更新3〜4回/日)
       /data/world/metar/{icao}.json       (最新 METAR/TAF、更新は cron 毎)
       /data/world/index.json              (提供都市一覧・更新時刻)

[配信]
Cloudflare Pages の _headers で /data/world/* に Access-Control-Allow-Origin: *

[worldtime 側]
Location ページが weather.time-j.net/data/world/… をクライアント fetch
  → 天気予報欄・現在の天気(METAR)欄を復活。取得失敗時は欄ごと非表示(時計機能に影響なし)
```

- 利点: データ処理はローカル原則(eCitizen で確立)を維持。met.no の UA 制約・レート制御もバッチ側で担保。worldtime は静的サイトのまま。気象データの責務が weather 側に一元化(K3-2 の構想どおり)。
- 負荷見積り: met.no ~112〜516リクエスト/回 ×3〜4回/日(制限 20req/s に対し余裕)、METAR は一括キャッシュファイルで 1〜2リクエスト/回。
- 対象都市は当面、旧サイトで有効だった 112都市(予報)+385都市(METAR)。将来 516都市全体に広げるかは運用後に判断。

### A.2.1 予報データソースの役割分担(2026-07-07 方針)

| 用途 | ソース | 理由 |
|---|---|---|
| **現在の天気・気温(Web)** | **METAR 実測**(aviationweather.gov 一括キャッシュ → weather 側バッチ、2026-07-07 決定) | 実測値。気温・露点(→湿度)・風・視程・雲量・天気が揃う。旧サイトの「現在の天気」欄と同構成。対象385都市、ICAO の無い131都市は現在欄なし(予報のみ) |
| **天気予報(Web)** | **met.no locationforecast**(weather 側バッチ経由、案A) | 完成品の予報+symbol_code(天気アイコン)。CC BY 4.0 で商用も明確。サーバー側取得で UA 要件を満たす。旧サイトの表示資産(yr.no 系)の再現も最短 |
| **アプリ(worldtime、別リポ)** | **Open-Meteo を端末から直接取得**(ユーザー発案) | GPS・任意座標に強く、リクエストが端末に分散、キー不要・モバイル向き。met.no は多ユーザーアプリの直叩きを非推奨。**注意: 無料枠は非商用限定** — アプリに広告/課金を入れる場合は商用プラン要検討。登録済み都市は weather 側 JSON を使うハイブリッドも可 |
| **将来の独自プロダクト** | ECMWF オープンデータ(IFS/AIFS、GRIB2、CC BY 4.0) | 世界の天気図等を weather.time-j.net で作る段階になったら。生データのため天気判定・GRIB 処理の実装が必要でコスト大。今回は見送り |

**将来構想(2026-07-07 ユーザー発案): ECMWF オープンデータで天気図を描いて掲載する案。** 都市別予報と違い天気判定ロジックが不要で生データの強みが活きる(等圧線・降水・気温等の面データをそのまま描画)。weather 側 cron で GRIB 取得(インデックス経由で必要パラメータのみ)→ matplotlib/cartopy でビルド時描画 → 静的配信、という eCitizen のビルド時 SVG 方式と同型。CC BY 4.0 の帰属表示で商用可。世界天気図は差別化コンテンツになり、worldtime からの導線先(K10)にもなる。具体化は weather 側の設計で。

- Open-Meteo は met.no 障害時の Web 側代替候補でもある(採用時はライセンス確認)。
- weather 側 /data/world/ のスキーマはソース中立に設計し、ソース差し替えを可能にしておく。

### A.3 代替案

- **案B: worldtime クライアントから外部 API を直接 fetch** — 予報は Open-Meteo(CORS・キー不要)へ置換、METAR は aviationweather.gov API を直接叩く(CORS 可否要検証)。バッチ不要だが、第三者 API への依存がクライアントに露出し、met.no は ToS 上使えない。データ処理ローカル原則からも外れる。
- **案C: 非搭載継続** — 気候平年値のみ(現状)。実装ゼロ。

### A.4 為替レート

weather ではなく **eCitizen(統計メモ帳)側で提供を検討する**(2026-07-07 ユーザー方針。為替は経済統計として eCitizen の守備範囲)。worldtime は当面非搭載とし、eCitizen 側で為替データ(静的 JSON)の提供が決まったら、天気と同じクライアント fetch 方式で通貨欄を復活させる。データ源の候補は frankfurter.app / ECB 等(eCitizen 側の設計で決定)。

### A.5 実装順(案A採用の場合)

1. weather 側: fetch_world.py + DATA_CONTRACT(world スキーマ)+ _headers(CORS)— WeatherStatic リポジトリ側の作業
2. worldtime 側: Location テンプレートに予報欄・METAR欄(データ属性で ICAO/place を焼き込み、weather.js が fetch・描画)
3. 検証後、K3 を確定して §11 に記録

### A.6 検証結果(2026-07-07 実測)

- **aviationweather.gov API は実測で良好**: `api/data/metar?ids={カンマ区切りICAO}&format=json` で複数局のデコード済み JSON(気温・露点・風・視程・雲量・fltCat+生電文)を一括取得(50局=0.9秒/18.8KB)。TAF も同形式。認証不要。
- **全世界一括キャッシュ**: `data/cache/metars.cache.csv.gz`(245KB・毎分更新)で全空港分を1リクエスト取得可 → fetch_world.py はこれを使えば METAR 部分は極めて軽量。
- **CORS ヘッダーなし**(実測)→ ブラウザ直接 fetch(案B)は METAR では不可。案Aの根拠。
- 通報の無い局がある(50局中7局欠け、アフリカ等)→ worldtime 側は「データなし」表示を前提に。
- 残る未検証: met.no 予報の現行 API 確認(座標指定なので旧 天気予報id は不要の見込み)、旧 METAR 表示(天気アイコン・日本語文)の再現範囲。

## 付録B. 旧サイトのコード(参照)

旧ソースは本マシンには無い(旧開発機の WorldTimeCore リポジトリ)。

- ルーティング: `WorldTimeCore/Startup.cs`
- 初期化・マスター読込: `WorldTimeCore/Models/AppIni.cs`
- 時刻計算: `Models/NodaTimeUtils.cs`, `Models/TzDatabase/WorldTimeUtils.cs`(CacheData)
- 会議計算: `Models/TzDatabase/Meeting.cs` / 日の出日の入: `Models/TzDatabase/SunCalculator.cs`
- 天気: `Models/TzDatabase/Weather.cs` / METAR: `Controllers/MetarAppController.cs`, `MetarApiController.cs`
- マスター: `App_Data/場所別時間帯.tsv`(516 都市・26 列)、`時間帯.tsv`(430 tz・15 列)、`TWorld.tsv`、`TArea.tsv`、`TState.tsv`
- 補足辞書: `App_Data/dic国別時間帯説明.json` ほか 3 種
- ブログ: `App_Data/blogindex.json`, `categories.json`, `dateArchives.json`, `html/blog/`
- 管理ツール: `WorldTimeAdmin/`(廃止対象)
- スマホアプリ: `/home/saki/dev/worldtime`(Flutter。本移行のスコープ外)
