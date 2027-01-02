#!/usr/bin/env python3
"""描画層: data/*.json + templates/ → public/

usage: python3 generate.py
"""
import datetime as dt
import hashlib
import json
import re
import shutil
import zoneinfo
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).parent
DATA = ROOT / "data"
PUBLIC = ROOT / "public"
ASSETS_IMG = ROOT / "assets"

def _asset_ver():
    """assets/ の内容ハッシュ(短縮)。変更時に URL が変わりキャッシュが切れる"""
    h = hashlib.md5()
    for p in sorted((Path(__file__).parent / "assets").rglob("*")):
        if p.is_file():
            h.update(p.read_bytes())
    return h.hexdigest()[:8]


ASSET_VER = _asset_ver()
SITE = "Time-j.net"

AREA_ORDER = [
    ("Asia", "アジア"),
    ("Europe", "ヨーロッパ"),
    ("Africa", "アフリカ"),
    ("NorthAmerica", "北アメリカ"),
    ("SouthAmerica", "南アメリカ"),
    ("Australia", "オーストラリア"),
    ("Pacific", "太平洋"),
    ("Atlantic", "大西洋"),
    ("Indian", "インド洋"),
    ("Antarctica", "南極"),
    ("Arctic", "北極"),
]
AREA_NAMES = dict(AREA_ORDER)

# ホーム「主要都市の現在時刻」(K10: 自社導線よりまず利便性)
FEATURED_IDS = [
    "Asia/Tokyo", "Asia/Seoul", "Asia/Shanghai", "Asia/Singapore",
    "Asia/Bangkok", "Asia/Dubai", "Europe/London", "Europe/Paris",
    "Europe/Berlin", "America/New_York", "America/Los_Angeles",
    "Pacific/Honolulu", "Australia/Sydney", "Pacific/Auckland",
    "America/Sao_Paulo", "Europe/Moscow",
]

# 広い画面の右の列「よく使われるページ」の都市(K29)。アクセスの数ではなく、日本から調べることの多い都市を選んだもの
SIDE_CITY_IDS = [
    "America/New_York", "America/Los_Angeles", "Pacific/Honolulu", "Europe/London",
    "Europe/Paris", "Asia/Seoul", "Asia/Bangkok", "Australia/Sydney",
]

# ホーム「人気海外旅行先」(旧サイトのまま)
POPULAR = [
    ("ビーチリゾート", ["Pacific/Honolulu", "Pacific/Guam", "Pacific/Saipan",
                        "Asia/Phuket", "Asia/Bali", "Asia/Cebu",
                        "Indian/Maldives", "Australia/Cairns"]),
    ("アジア", ["Asia/Seoul", "Asia/Taipei", "Asia/Bangkok", "Asia/Hong_Kong",
                "Asia/Shanghai", "Asia/Beijing", "Asia/Macau", "Asia/Ho_Chi_Minh",
                "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Dubai"]),
    ("ヨーロッパ", ["Europe/Paris", "Europe/Nice", "Europe/London", "Europe/Rome",
                    "Europe/Florence", "Europe/Geneva", "Europe/Barcelona",
                    "Europe/Frankfurt", "Europe/Vienna", "Europe/Prague"]),
    ("北アメリカ", ["America/Los_Angeles", "America/San_Francisco", "America/Las_Vegas",
                    "America/New_York", "America/Miami", "America/Toronto",
                    "America/Cancun"]),
    ("その他", ["Australia/Sydney", "Australia/Alice_Springs", "Pacific/Auckland",
                "Pacific/Christchurch", "America/Rio_de_Janeiro", "America/Lima",
                "Europe/Istanbul"]),
]

# 旧 /WorldTime/{id} ショートカットと特殊リダイレクト(_redirects へ)
COUNTRY_SHORTCUTS = ["US", "CA", "AU", "BR", "MX", "RU", "EU", "AQ"]
SPECIAL_COUNTRY_REDIRECTS = {
    "AC": "Atlantic/Ascension",
    "AN": "America/Curacao",
    "DG": "Indian/Chagos",
    "EA": "Africa/Ceuta",
    "IC": "Atlantic/Canary",
    "TA": "Atlantic/Tristan_da_Cunha",
}

# カウントダウン ニューイヤーの都市(地域ごと、新年の早い順を意識)
NEWYEAR_AREAS = [
    ("オセアニア・太平洋", ["Pacific/Kiritimati", "Pacific/Apia", "Pacific/Chatham",
                            "Pacific/Tongatapu", "Pacific/Auckland", "Pacific/Fiji",
                            "Australia/Sydney", "Pacific/Guam", "Pacific/Honolulu",
                            "Pacific/Pago_Pago"]),
    ("アジア", ["Asia/Tokyo", "Asia/Seoul", "Asia/Shanghai", "Asia/Hong_Kong",
                "Asia/Taipei", "Asia/Singapore", "Asia/Bangkok", "Asia/Jakarta",
                "Asia/Delhi", "Asia/Dubai"]),
    ("ヨーロッパ・アフリカ", ["Europe/Moscow", "Europe/Istanbul", "Europe/Athens",
                              "Europe/Berlin", "Europe/Paris", "Europe/London",
                              "Africa/Cairo", "Africa/Johannesburg"]),
    ("南北アメリカ", ["America/Sao_Paulo", "America/Argentina/Buenos_Aires",
                      "America/New_York", "America/Chicago", "America/Denver",
                      "America/Los_Angeles", "America/Anchorage"]),
]

# Uc 記事(テンプレート名, URLパス, タイトル)
UC_PAGES = [
    ("Index", "Uc", "世界の時間とタイムゾーンについて"),
    ("Dst", "Uc/Dst", "サマータイムについて"),
    ("GmtUtc", "Uc/GmtUtc", "UTC, GMT, うるう秒について"),
    ("NewYear", "Uc/NewYear", "世界で一番早い「新年」、「初日の出」の場所"),
    ("News", "Uc/News", "タイムゾーンに関するニュースから"),
    ("WorldCountries", "Uc/WorldCountries", "世界の国の数"),
    ("Link", "Uc/Link", "タイムゾーンに関する関係リンクについて"),
]

# 広告(AdSense)は休止中(2026-12-30、ユーザー判断。DESIGN.md K21)。True に戻すと広告が出る。
# False の間は AdSense のプログラムを読み込まず、広告のあった所に自分のサイトの紹介(_house_ad.html.j2)を出す。
# ads.txt と AdSense のアカウントはそのまま
APP_PRIVACY_REVISED = "2026年12月30日"   # アプリのプライバシーポリシーの改定日(公開する日。/app/privacy)
DISCORD_INVITE = "https://discord.gg/hXW67pau5y"   # テスター募集(/app/test)の Discord 招待リンク。None の間はボタンを「準備中」にする
TESTFLIGHT_URL = "https://testflight.apple.com/join/t1dWPyGc"  # 世界時計テスト版: iPhone・iPad(TestFlight の公開リンク)。/app/test だけに置く
PLAY_TEST_URL = None       # 世界時計テスト版: Android(Google Play のオープン テスト)。Android は time-j.net の APK で配る予定なので、今は None のまま
ANDROID_GROUP_URL = None   # 新しい Android アプリの協力者が入る Google グループ。None の間は /app/test の欄と広告の枠の案内を出さない
# 世界時計の Android 版(APK)を /app で配る(K25)。None の間は /app の欄も、/app/test と広告の枠の案内も出さない。
# ファイルはリポジトリに入れず、deb2 の /srv/timej/download/ に置く(rsync --delete で消えない。Caddy が /app/download/ をそこへつなぐ)
# 1.2.0(ビルド 22)。Worldtime 管理者から 2027-01-02(Play の自動保護の検査なし、署名は assetlinks.json と同じ)。大きさと SHA-256 はこちらでも確認。
# ビルド 20・21 の APK は配らない
APK = dict(file="worldtime-1.2.0.apk", version="1.2.0", size="93.1 MB", size_round="93 MB",
           bytes="93,084,337",
           sha256="6fe7c222fb30091d1eeafdb56205fd576a480f553c923661fc22705a7fa51998")
# 「提供元のアプリを許可」と「今の世界時計が入っている場合は、上書きで入ります」(Worldtime 管理者が True でよいと 2027-01-02)。
# 「お気に入りやリマインダーは残る」は、上書きを実機で確かめるまで書かない
APK_INSTALL_NOTES = True
ADS_ENABLED = False

# ---- タイムゾーンの決まり(DESIGN.md K34) ----
# 時刻はブラウザで計算するが、「いつ何時間ずれるか」はブラウザのデータではなく、この PC の tzdata
# (Debian の tzdata パッケージ、/usr/share/zoneinfo)から書き出した表を使う。tzdata が更新されたら
# 作り直して送るだけで、どのブラウザでも新しい決まりで計算される。
TZDB_FROM = dt.datetime(2000, 1, 1, tzinfo=dt.timezone.utc)  # 表にする期間。外はブラウザのデータ
TZDB_TO = dt.datetime(2041, 1, 1, tzinfo=dt.timezone.utc)
# 手作業の補正: tzdata の更新が間に合わないとき(急な発表など)に、表の上に書く。
# tz: 地点、start/end: UTC の時刻(end は無くてもよい=ずっと)、offset: UTC からのずれ。
# tzdata に入ったら消す(消し忘れても、同じ値なら害はない)。
# 例: dict(tz="America/Havana", start="2026-11-01T05:00Z", end="2027-11-07T05:00Z", offset="-04:00",
#          note="キューバは冬時間に戻さない(2026-10 発表)")
TZ_MANUAL = []
# 都市の表の直し(data/locations.json も旧サイトの DB のまま)。国のページの区域のまとめ方
# (kunibetsu: 1〜29 が区域の代表、100〜 がその区域の都市、genzone: 属する区域の代表)と見出し(area_note)。
# カナダは 2026年に西部と中部の州が時計の切り替えをやめ、区域の分かれ方が変わった
LOC_FIX = {
    "America/Winnipeg": dict(area_note="東部時間(夏時間なし)", kunibetsu=4),
    "America/Atikokan": dict(genzone="America/Winnipeg"),
    "America/Rankin_Inlet": dict(area_note="中部時間", kunibetsu=5, genzone=""),
    "America/Resolute": dict(genzone="America/Rankin_Inlet"),
    "America/Edmonton": dict(area_note="中部時間(夏時間なし)", kunibetsu=6),
    "America/Regina": dict(area_note="", kunibetsu=101, genzone="America/Edmonton"),
    "America/Swift_Current": dict(genzone="America/Edmonton"),
    "America/Cambridge_Bay": dict(area_note="山岳部時間", kunibetsu=7, genzone=""),
    "America/Vancouver": dict(area_note="山岳部時間(夏時間なし)", kunibetsu=8),
    "America/Dawson_Creek": dict(genzone="America/Vancouver"),
    "America/Fort_Nelson": dict(genzone="America/Vancouver"),
}
# 略称と名前の直し(data/timezones.json は旧サイトの DB のままなので、決まりが変わった所を上書きする)
TZ_NAMES = {
    # 2026年、時計の切り替えをやめた(1年中同じ時刻)
    **{z: dict(std="MST", std_name="山岳部時間", dst="", dst_name="") for z in ["America/Vancouver"]},
    **{z: dict(std="CST", std_name="中部時間", dst="", dst_name="")
       for z in ["America/Edmonton", "America/Yellowknife", "America/Inuvik"]},
    **{z: dict(std="EST", std_name="東部時間", dst="", dst_name="")
       for z in ["America/Winnipeg", "America/Rainy_River"]},
    **{z: dict(std="WET", std_name="西ヨーロッパ時間", dst="", dst_name="")
       for z in ["Africa/Casablanca", "Africa/El_Aaiun"]},
    "America/Asuncion": dict(std="PYT", std_name="パラグアイ時間", dst="", dst_name=""),
    "America/Havana": dict(std="CST", std_name="キューバ時間", dst="CDT", dst_name="キューバ夏時間"),
}

# 広告の組合せ(templates/_ads.html.j2)。旧サイトのページ種別ごとの配置に合わせる
#   detail: 300x250 x2 + 970x90(広い画面のみ)+ 関連コンテンツ
#   home  : 336x280 x2(2 つ目は広い画面のみ)+ 関連コンテンツ
#   list  : 336x280 x2(既定。地域・一覧など)
AD_KIND = {
    "location.html.j2": "detail",
    "country.html.j2": "detail",
    "newyear.html.j2": "detail",
    "meeting.html.j2": "detail",
    "home.html.j2": "home",
    "page.html.j2": "detail",
}
# The one article whose old page has the units of the top page
UC_AD_KIND = {"Dst": "home"}

# 旧サイトでは地域ページではなく国ページへ転送していた地域(302 も旧サイトどおり)
AREA_TO_COUNTRY = {"Antarctica": "AQ", "Australia": "AU"}

# 旧サイトの小文字 URL → 静的版の正式パス(_redirects へ 301)
LEGACY_LOWERCASE = [
    ("/about", "About"),
    ("/privacypolicy", "PrivacyPolicy"),
    ("/uc", "Uc"),
    ("/uc/dst", "Uc/Dst"),
    ("/uc/gmt-utc", "Uc/GmtUtc"),
    ("/uc/newyear", "Uc/NewYear"),
    ("/uc/news", "Uc/News"),
    ("/uc/world-countries", "Uc/WorldCountries"),
    ("/uc/link", "Uc/Link"),
    ("/Uc/Gmt-Utc", "Uc/GmtUtc"),
    ("/Uc/World-Countries", "Uc/WorldCountries"),
]

# 旧サイトのスマホ用「世界の現在時刻」(静的版には無い)→ トップへ 301。
# 世界時計アプリのリンク(deep_link_service.dart)もこの URL を使う
LEGACY_TO_HOME = ["/WorldTime/Now", "/WorldTime/now", "/worldtime/now",
                  # 旧サイトはこれらもトップを返していた(301 または 200。2026-12-30 の検査で確認)
                  "/WorldTime", "/WorldTime/Home", "/Home"]

# 旧サイトの前方一致の URL(_redirects の * と :splat。2026-12-30 の検査で確認)
LEGACY_PREFIX = [
    ("/WorldTime/Place/*", "/WorldTime/Location/:splat"),      # 都市ページの別名(アプリも使う形)
    ("/WorldTime/LocationIndex/x*", "/WorldTime/LocationIndex"),  # 旧スマホ用の50音別ページ
    ("/WorldTime/ListOfCountries/x*", "/WorldTime/ListOfCountries"),
]

AIUEO_ROWS = [
    ("あ行", "あいうえお"), ("か行", "かきくけこ"), ("さ行", "さしすせそ"),
    ("た行", "たちつてと"), ("な行", "なにぬねの"), ("は行", "はひふへほ"),
    ("ま行", "まみむめも"), ("や行", "やゆよ"), ("ら行", "らりるれろ"),
    ("わ行", "わをん"),
]

# ホーム「世界の都市の一覧」抜粋(旧サイトのまま、4列)
CITY_COLS = [
    ["America/New_York", "America/Los_Angeles", "America/Montreal",
     "America/Mexico_City", "Europe/Madrid"],
    ["Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Rome",
     "Europe/Istanbul"],
    ["Europe/Moscow", "Africa/Johannesburg", "Australia/Sydney",
     "America/Sao_Paulo", "America/Argentina/Buenos_Aires"],
    ["Asia/Shanghai", "Asia/Seoul", "Asia/Delhi", "Asia/Jakarta", "Asia/Riyadh"],
]


def _tz_links():
    """tzdata の古い名前 → 今の名前(Antarctica/South_Pole など、Debian が別のパッケージに分けた名前のため)"""
    links = {}
    zi = Path("/usr/share/zoneinfo/tzdata.zi")
    for line in zi.read_text(encoding="utf-8").splitlines():
        if line.startswith("L "):
            _, target, link = line.split()
            links[link] = target
    return links


def tzdata_version():
    first = Path("/usr/share/zoneinfo/tzdata.zi").read_text(encoding="utf-8").splitlines()[0]
    return first.removeprefix("# version ").strip()


def build_tzdb(zones):
    """各地点の UTC からのずれの切り替えの表(分単位)。同じ表は 1 つにまとめる。
    戻り値: (JSON 文字列, {地点: 今日から 2 年の間に切り替えがあるか})"""
    links = _tz_links()
    manual = {}
    for m in TZ_MANUAL:
        sign = -1 if m["offset"].startswith("-") else 1
        hh, mm = m["offset"].lstrip("+-").split(":")
        parse = lambda v: int(dt.datetime.fromisoformat(v.replace("Z", "+00:00")).timestamp())
        manual.setdefault(m["tz"], []).append(
            (parse(m["start"]), parse(m["end"]) if m.get("end") else 1 << 40, sign * (int(hh) * 3600 + int(mm) * 60)))
    start, end = int(TZDB_FROM.timestamp()), int(TZDB_TO.timestamp())
    now = int(dt.datetime.now(dt.timezone.utc).timestamp())
    uniq, ids, table, changes = [], {}, {}, {}
    for name in zones:
        try:
            zi = zoneinfo.ZoneInfo(name)
        except zoneinfo.ZoneInfoNotFoundError:
            zi = zoneinfo.ZoneInfo(links[name])
        rules = manual.get(name, [])

        def off(t):
            for a, b, o in rules:
                if a <= t < b:
                    return o
            return int(dt.datetime.fromtimestamp(t, zi).utcoffset().total_seconds())

        t, o = start, off(start)
        first, trans = o, []
        while t < end:
            n = min(t + 86400, end)
            on = off(n)
            if on != o:
                lo, hi = t, n
                while hi - lo > 1:
                    mid = (lo + hi) // 2
                    if off(mid) == o:
                        lo = mid
                    else:
                        hi = mid
                trans.append([hi // 60, on // 60])
                o = on
            t = n
        changes[name] = any(now // 60 < tt < (now + 2 * 366 * 86400) // 60 for tt, _ in trans)
        key = json.dumps([first // 60, trans], separators=(",", ":"))
        if key not in ids:
            ids[key] = len(uniq)
            uniq.append([first // 60, trans])
        table[name] = ids[key]
    data = {"v": tzdata_version() + ("+手作業" if TZ_MANUAL else ""),
            "from": start // 60, "to": end // 60, "s": uniq, "z": table}
    return json.dumps(data, separators=(",", ":")), changes


def load(name):
    with open(DATA / name, encoding="utf-8") as f:
        return json.load(f)


def wikipedia_link(s):
    """旧 WikipediaLink 相当: [[記事名|表示]] 形式から記事名を取り出す"""
    i = s.find("[[")
    if i >= 0:
        ends = [e for e in (s.find("]]"), s.find("|")) if e > 0]
        if not ends:
            return ""
        s = s[i + 2:min(ends)]
    return s.replace(" ", "_")


def out(path, html):
    p = PUBLIC / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(html, encoding="utf-8")


def main():
    locations = load("locations.json")
    for l in locations:
        l.update(LOC_FIX.get(l["id"], {}))
    timezones = load("timezones.json")
    climate = load("climate.json")
    countries = load("countries.json")
    by_id = {l["id"]: l for l in locations}

    # タイムゾーンの決まりの表(K34)。名前を直し、サマータイムの有無は表から決める
    tzdb_json, tz_changes = build_tzdb(sorted({l["tz"] for l in locations} | {"Asia/Tokyo"}))
    tzdb_url = f"/assets/tzdb/tzdb.{hashlib.md5(tzdb_json.encode()).hexdigest()[:8]}.json"
    for z, names in TZ_NAMES.items():
        if z in timezones:
            timezones[z].update(names)
    for z, tzn in timezones.items():
        if z in tz_changes:
            tzn["has_dst"] = 1 if tz_changes[z] else 0

    env = Environment(
        loader=FileSystemLoader(ROOT / "templates"),
        autoescape=select_autoescape(["html", "j2"]),
        trim_blocks=True,
        lstrip_blocks=True,
    )

    def side_city(pid):
        loc = by_id[pid]
        tzn = timezones.get(loc["tz"]) or {}
        return {"id": loc["id"], "name": loc["name"], "tz": loc["tz"],
                "std": tzn.get("std", ""), "dst": tzn.get("dst", "")}
    side_cities = [side_city(i) for i in SIDE_CITY_IDS]

    def render(template, path, **ctx):
        ctx.setdefault("asset_ver", ASSET_VER)
        ctx.setdefault("tzdb_url", tzdb_url)
        ctx.setdefault("ad_kind", AD_KIND.get(template, "list"))
        ctx.setdefault("ads_enabled", ADS_ENABLED)
        ctx.setdefault("discord_invite", DISCORD_INVITE)
        ctx.setdefault("testflight_url", TESTFLIGHT_URL)
        ctx.setdefault("play_test_url", PLAY_TEST_URL)
        ctx.setdefault("android_group_url", ANDROID_GROUP_URL)
        ctx.setdefault("side_cities", side_cities)
        ctx.setdefault("apk", APK)
        ctx.setdefault("apk_install_notes", APK_INSTALL_NOTES)
        url = "https://www.time-j.net/" + path.removesuffix("index.html").rstrip("/")
        ctx.setdefault("canonical", url)
        out(path, env.get_template(template).render(**ctx))

    if PUBLIC.exists():
        shutil.rmtree(PUBLIC)

    n_pages = 0

    # ---- Location(都市)ページ ----
    for loc in locations:
        tzn = timezones.get(loc["tz"]) or {
            "std": "", "std_name": "", "dst": "", "dst_name": "", "has_dst": 0}
        if loc["city_state"] == 1:
            title_base = f'{loc["country"]}の時差と現在時刻'
            crumb_tail = [{"label": loc["country"], "url": None}]
        else:
            title_base = f'{loc["country"]} / {loc["name"]}の時差と現在時刻'
            crumb_tail = [
                {"label": loc["country"], "url": f'/WorldTime/Country/{loc["alpha2"]}'},
                {"label": loc["name"], "url": None},
            ]
        breadcrumb = [
            {"label": "世界時計", "url": "/"},
            {"label": AREA_NAMES.get(loc["area"], loc["area"]),
             "url": f'/WorldTime/Area/{loc["area"]}'},
        ] + crumb_tail
        place_json = json.dumps({
            "tz": loc["tz"], "name": loc["name"],
            "lat": loc["lat"], "lng": loc["lng"],
            "tzn": tzn,
        }, ensure_ascii=False, separators=(",", ":"))
        render(
            "location.html.j2",
            f'WorldTime/Location/{loc["id"]}/index.html',
            title=f"{title_base} - {SITE}",
            header=title_base,
            description=(
                f'{loc["name"]}({loc["country"]})の現在時刻・日本との時差・'
                "サマータイム情報・日の出日の入りの時間。"
                "現地時間と日本時間の変換計算もできます。"),
            breadcrumb=breadcrumb,
            place=loc,
            place_json=place_json,
            tz_static_label=(tzn["std"] + " " + tzn["std_name"]).strip(),
            climate=climate.get(loc["wmo"]) if loc["wmo"] else None,
        )
        n_pages += 1

    # ---- Area(地域)ページ ----
    for area_id, area_name in AREA_ORDER:
        rows = []
        for loc in locations:
            if loc["area"] != area_id or loc["area_show"] <= 0:
                continue
            tzn = timezones.get(loc["tz"]) or {}
            rows.append({
                "id": loc["id"], "name": loc["name"], "tz": loc["tz"],
                "alpha2": loc["alpha2"], "country": loc["country"],
                "area_note": loc["area_note"],
                "std": tzn.get("std", ""), "dst": tzn.get("dst", ""),
                "has_dst": tzn.get("has_dst", 0),
                "_aiueo": countries.get(loc["alpha2"], {}).get("aiueo", ""),
                "_ord": loc["area_show"],
            })
        rows.sort(key=lambda r: (r["_aiueo"], r["_ord"]))
        title = f"{area_name}の現在時刻と時差一覧"
        render(
            "area.html.j2",
            f"WorldTime/Area/{area_id}/index.html",
            title=f"{title} - {SITE}",
            header=title,
            description=f"{area_name}の国と地域の現在時刻・UTCとの時差・サマータイム実施状況の一覧。",
            breadcrumb=[{"label": "世界時計", "url": "/"},
                        {"label": area_name, "url": None}],
            area_name=area_name,
            rows=rows,
        )
        n_pages += 1

    # ---- ホーム ----
    def pick(pid):
        loc = by_id[pid]
        tzn = timezones.get(loc["tz"]) or {}
        return {
            "id": loc["id"], "name": loc["name"], "tz": loc["tz"],
            "country": loc["country"],
            "std": tzn.get("std", ""), "dst": tzn.get("dst", ""),
            "lat": loc.get("lat"), "lng": loc.get("lng"),
        }

    render(
        "home.html.j2",
        "index.html",
        title=f"世界時計 - 世界の時間と時差 - {SITE}",
        header="世界時計 - 世界の時間と時差",
        description=("世界の各都市の現在時刻・日本との時差・サマータイム情報を表示する世界時計。"
                     "現地時間と日本時間の変換や日の出日の入りの計算もできます。"),
        breadcrumb=None,
        featured=[pick(i) for i in FEATURED_IDS],
        areas=[{"id": a, "name": n} for a, n in AREA_ORDER],
        popular=[{"label": label,
                  "cities": [{"id": i, "name": by_id[i]["name"]} for i in ids]}
                 for label, ids in POPULAR],
        city_cols=[[{"id": i, "name": by_id[i]["name"]} for i in col]
                   for col in CITY_COLS],
        featured_countries=[
            {"alpha2": a2, "name": countries[a2]["name"]}
            for a2 in ["US", "CN", "KR", "TW", "TH", "SG", "IN", "AE", "GB",
                       "FR", "DE", "IT", "ES", "RU", "TR", "CA", "MX", "BR",
                       "AU", "NZ", "EG", "ZA"]
        ],
    )
    n_pages += 1

    # ---- 都市一覧 ----
    sections = []
    for area_id, area_name in AREA_ORDER:
        cities = sorted(
            (l for l in locations if l["area"] == area_id),
            key=lambda l: l["aiueo"])
        if cities:
            sections.append({"name": area_name, "cities": cities})
    render(
        "location_index.html.j2",
        "WorldTime/LocationIndex/index.html",
        title=f"世界の都市の一覧 - {SITE}",
        header="世界の都市の一覧",
        description="世界時計に掲載している世界の都市の一覧です。地域ごとに50音順に並んでいます。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "都市一覧", "url": None}],
        sections=sections,
    )
    n_pages += 1

    # ---- 検索 ----
    render(
        "search.html.j2",
        "Search/index.html",
        title=f"都市の検索 - {SITE}",
        header="都市の検索",
        description="世界時計の都市を日本語名・ふりがな・英語名・国名で検索できます。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "検索", "url": None}],
    )
    n_pages += 1

    # ---- Country(国)ページ ----
    redirects = []
    country_urls = {}  # alpha2 -> URL(一覧ページのリンク用)
    by_alpha2 = {}
    for l in locations:
        by_alpha2.setdefault(l["alpha2"], []).append(l)

    n_country = 0
    for a2, locs in sorted(by_alpha2.items()):
        c = countries.get(a2)
        if not c or a2 == "EU":
            continue
        zone_rows = sorted(
            (l for l in locs if 0 < l["kunibetsu"] < 30),
            key=lambda l: l["kunibetsu"])
        if not zone_rows:
            continue
        if zone_rows[0]["city_state"] == 1:
            target = f'/WorldTime/Location/{zone_rows[0]["id"]}'
            redirects.append(f"/WorldTime/Country/{a2} {target} 301")
            country_urls[a2] = target
            continue
        city_rows = sorted(
            (l for l in locs if 0 < l["kunibetsu"] < 200),
            key=lambda l: l["kunibetsu"])
        zones = []
        for z in zone_rows:
            tzn = timezones.get(z["tz"]) or {}
            zones.append({
                "id": z["id"], "tz": z["tz"],
                "heading": z["area_note"] or z["name"],
                "std": tzn.get("std", ""), "dst": tzn.get("dst", ""),
                "cities": [],
            })
        for cr in city_rows:
            key = cr["genzone"] or cr["tz"]
            if len(zones) == 1:
                zones[0]["cities"].append({"id": cr["id"], "name": cr["name"]})
                continue
            for zn in zones:
                if zn["id"] == key or zn["tz"] == key:
                    zn["cities"].append({"id": cr["id"], "name": cr["name"]})
                    break
        featured = zones[0]
        tzn0 = timezones.get(featured["tz"]) or {
            "std": "", "std_name": "", "dst": "", "dst_name": "", "has_dst": 0}
        title = f'{c["name"]}の時差と現在時刻'
        area = zone_rows[0]["area"]
        c_ctx = dict(c)
        c_ctx["wikipedia_link"] = wikipedia_link(c["wikipedia"])
        render(
            "country.html.j2",
            f"WorldTime/Country/{a2}/index.html",
            title=f"{title} - {SITE}",
            header=title,
            description=(
                f'{c["name"]}の現在時刻・日本との時差・サマータイム情報。'
                "現地時間と日本時間の変換計算もできます。"),
            breadcrumb=[
                {"label": "世界時計", "url": "/"},
                {"label": AREA_NAMES.get(area, area), "url": f"/WorldTime/Area/{area}"},
                {"label": c["name"], "url": None},
            ],
            country=c_ctx,
            zones=zones,
            featured=featured,
            multi=len(zones) > 1,
            place_json=json.dumps({
                "tz": featured["tz"], "name": c["name"],
                # 緯度経度は代表の場所(アナログ時計の昼・夜の色だけに使う。国ページに日の出の欄は無い)
                "lat": zone_rows[0].get("lat"), "lng": zone_rows[0].get("lng"), "tzn": tzn0,
            }, ensure_ascii=False, separators=(",", ":")),
        )
        country_urls[a2] = f"/WorldTime/Country/{a2}"
        n_country += 1
    n_pages += n_country
    print(f"Country: {n_country} ページ + citystate リダイレクト {len(redirects)} 件")

    # ---- Country/EU(EU加盟国一覧) ----
    eu_rows = []
    for a2, c in countries.items():
        if c.get("eu") != 1:
            continue
        rep = next((l for l in by_alpha2.get(a2, []) if l["kunibetsu"] == 1), None)
        if not rep:
            continue
        tzn = timezones.get(rep["tz"]) or {}
        eu_rows.append({
            "alpha2": a2, "country": c["name"], "id": rep["id"],
            "name": rep["name"], "tz": rep["tz"],
            "std": tzn.get("std", ""), "dst": tzn.get("dst", ""),
            "_aiueo": c["aiueo"],
        })
    eu_rows.sort(key=lambda r: r["_aiueo"])
    render(
        "eu.html.j2",
        "WorldTime/Country/EU/index.html",
        title=f"EU加盟国の現在時刻と時差一覧 - {SITE}",
        header="EU加盟国の現在時刻と時差一覧",
        description="EU(欧州連合)加盟国の現在時刻・UTCとの時差・サマータイム実施状況の一覧。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "ヨーロッパ", "url": "/WorldTime/Area/Europe"},
                    {"label": "EU", "url": None}],
        rows=eu_rows,
    )
    n_pages += 1

    # ---- 国の一覧 ----
    sections = []
    listed = [
        (a2, c) for a2, c in countries.items()
        if not a2.startswith("X") and c["aiueo"]
    ]
    for row_name, kana_chars in AIUEO_ROWS:
        cs = sorted(
            ((a2, c) for a2, c in listed if c["aiueo"][0] in kana_chars),
            key=lambda x: x[1]["aiueo"])
        if not cs:
            continue
        sections.append({
            "kana": row_name,
            "countries": [
                {"name": c["name"], "url": country_urls.get(a2)}
                for a2, c in cs
            ],
        })
    render(
        "list_of_countries.html.j2",
        "WorldTime/ListOfCountries/index.html",
        title=f"世界の国と地域の一覧 - {SITE}",
        header="世界の国と地域の一覧",
        description="世界の国と地域の一覧です。国名から時差と現在時刻のページを探せます。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "国と地域の一覧", "url": None}],
        sections=sections,
    )
    n_pages += 1

    # ---- カウントダウン ニューイヤー ----
    ny_areas = []
    for area_name, ids in NEWYEAR_AREAS:
        cities = []
        for i in ids:
            loc = by_id.get(i)
            if not loc:
                print(f"警告: NewYear の都市 {i} が見つかりません")
                continue
            tzn = timezones.get(loc["tz"]) or {}
            cities.append({
                "id": loc["id"], "name": loc["name"], "tz": loc["tz"],
                "lat": loc["lat"], "lng": loc["lng"],
                "std": tzn.get("std", ""), "dst": tzn.get("dst", ""),
            })
        ny_areas.append({"name": area_name, "cities": cities})
    render(
        "newyear.html.j2",
        "WorldTime/Home/NewYear/index.html",
        title=f"カウントダウン ニューイヤー 世界の新年と初日の出 - {SITE}",
        header="カウントダウン ニューイヤー 世界の新年と初日の出",
        description="世界の主要都市の新年へのカウントダウンと初日の出の時間。サマータイムを考慮しています。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "カウントダウン ニューイヤー", "url": None}],
        areas=ny_areas,
    )
    n_pages += 1

    # ---- 会議時間計算 ----
    render(
        "meeting.html.j2",
        "WorldTime/Meeting/index.html",
        title=f"世界の会議時間の計算 - {SITE}",
        header="世界の会議時間の計算",
        description="海外との会議・オンライン通話の時間調整ツール。複数都市の対応する時刻の一覧表を表示します。",
        breadcrumb=[{"label": "世界時計", "url": "/"},
                    {"label": "会議時間の計算", "url": None}],
    )
    n_pages += 1
    # トップの「世界時計」(都市を選んで並べる、K35)の都市の一覧: [id, 名前, ふりがな, 国名, tz, 略称(標準), 略称(夏), 緯度, 経度]
    (PUBLIC / "data").mkdir(parents=True, exist_ok=True)
    (PUBLIC / "data" / "cities.json").write_text(
        json.dumps(
            [[l["id"], l["name"], l["aiueo"], l["country"], l["tz"],
              (timezones.get(l["tz"]) or {}).get("std", ""), (timezones.get(l["tz"]) or {}).get("dst", ""),
              l.get("lat"), l.get("lng")] for l in sorted(locations, key=lambda l: l["aiueo"])],
            ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")
    meeting = sorted(locations, key=lambda l: l["aiueo"])
    (PUBLIC / "data").mkdir(parents=True, exist_ok=True)
    (PUBLIC / "data" / "meeting.json").write_text(
        json.dumps(
            [[f'{l["name"]}({l["country"]})', l["id"], l["tz"]] for l in meeting],
            ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")

    # ---- Uc 記事 ----
    for tmpl_name, url_path, title in UC_PAGES:
        body = (ROOT / "templates" / "pages" / "uc" / f"{tmpl_name}.html").read_text(encoding="utf-8")
        render(
            "page.html.j2",
            f"{url_path}/index.html",
            ad_kind=UC_AD_KIND.get(tmpl_name, "detail"),
            title=f"{title} - {SITE}",
            header=title,
            description=title,
            breadcrumb=[{"label": "世界時計", "url": "/"},
                        {"label": title, "url": None}],
            body=body,
        )
        n_pages += 1

    # ---- _redirects ----
    for a2, target in SPECIAL_COUNTRY_REDIRECTS.items():
        redirects.append(f"/WorldTime/Country/{a2} /WorldTime/Location/{target} 301")
    for a2 in COUNTRY_SHORTCUTS:
        redirects.append(f"/WorldTime/{a2} /WorldTime/Country/{a2} 301")
    for area, a2 in AREA_TO_COUNTRY.items():
        redirects.append(f"/WorldTime/Area/{area} /WorldTime/Country/{a2} 302")
        redirects.append(f"/WorldTime/Area/{area}/ /WorldTime/Country/{a2} 302")
    redirects.append("/Region/* /WorldTime/Area/:splat 301")
    # 旧サイト(ASP.NET)は URL の大文字小文字を区別せず、ナビは小文字で張っていた
    # (/about/、/uc/dst/ 等。2026-10-22 のクロールで確認)。Pages の _redirects は
    # 大文字小文字を区別するので、正式パスと衝突せずループもしない(実測済み)
    for old_path, new_path in LEGACY_LOWERCASE:
        for variant in (old_path, old_path + "/"):
            redirects.append(f"{variant} /{new_path} 301")
    for old_path in LEGACY_TO_HOME:
        for variant in (old_path, old_path + "/"):
            redirects.append(f"{variant} / 301")
    for src, dst in LEGACY_PREFIX:
        redirects.append(f"{src} {dst} 301")
    # 旧サイトは転送元の末尾に / が付いても転送した(/WorldTime/Country/SG/、/WorldTime/US/ など)
    sources = {r.split()[0] for r in redirects}
    for r in list(redirects):
        src, dst, code = r.split()
        if "*" not in src and not src.endswith("/") and src + "/" not in sources:
            redirects.append(f"{src}/ {dst} {code}")
    (PUBLIC / "_redirects").write_text("\n".join(redirects) + "\n", encoding="utf-8")

    # ---- 静的ページ ----
    for name, title, header in [
        ("About", "このサイトについて", "このサイトについて"),
        ("PrivacyPolicy", "免責事項・プライバシーポリシー", "免責事項・プライバシーポリシー"),
    ]:
        body = (ROOT / "templates" / "pages" / f"{name}.html").read_text(encoding="utf-8")
        # プライバシーポリシーの広告の記述は広告の有無に合わせる
        body = env.from_string(body).render(ads_enabled=ADS_ENABLED)
        render(
            "page.html.j2",
            f"{name}/index.html",
            title=f"{title} - {SITE}",
            header=header,
            description=title,
            breadcrumb=[{"label": "世界時計", "url": "/"},
                        {"label": header, "url": None}],
            body=body,
        )
        n_pages += 1

    # ---- 404(廃止ページの案内を兼ねる。Cloudflare Pages が自動で使用) ----
    render(
        "page.html.j2",
        "404.html",
        ad_kind=None,
        title=f"ページが見つかりません - {SITE}",
        header="ページが見つかりません",
        description="お探しのページは見つかりませんでした。",
        breadcrumb=None,
        canonical=None,
        body=(
            "<p>お探しのページは、移動したか、サイトのリニューアル(2026年)で廃止された可能性があります。"
            "ブログ(/wp)、お問い合わせフォーム、ブログパーツ、METAR/TAF のページは廃止しました。</p>"
            '<ul><li><a href="/">世界時計 トップ</a></li>'
            '<li><a href="/Search">都市の検索</a></li>'
            '<li><a href="/WorldTime/LocationIndex">都市一覧</a> / '
            '<a href="/WorldTime/ListOfCountries">国一覧</a></li></ul>'),
    )
    # /404.html は sitemap から除外するため n_pages に数えない

    # ---- アプリの紹介とプライバシーポリシー(worldtime アプリのストアからリンクされる) ----
    render("app_index.html.j2", "app/index.html", ad_kind=None,
           title="世界時計 - 世界の時間と時差(スマホアプリ) - Time-j.net",
           description="世界時計 - 世界の時間と時差。複数のタイムゾーンを一目で確認、時差計算、リマインダー機能を搭載したシンプルな世界時計アプリ。",
           breadcrumb=[{"label": "世界時計", "url": "/"}, {"label": "アプリ", "url": None}])
    render("app_privacy.html.j2", "app/privacy/index.html", ad_kind=None,
           app_privacy_revised=APP_PRIVACY_REVISED,
           title="「世界時計 - 世界の時間と時差」プライバシーポリシー - Time-j.net",
           description="スマホアプリ「世界時計 - 世界の時間と時差」のプライバシーポリシー",
           breadcrumb=[{"label": "世界時計", "url": "/"}, {"label": "アプリ", "url": "/app"},
                       {"label": "プライバシーポリシー", "url": None}])
    render("app_test.html.j2", "app/test/index.html", ad_kind=None,
           header="世界時計アプリを試してくれる方を募集しています",
           title="世界時計アプリのテスター募集 - Time-j.net",
           description="スマホアプリ「世界時計 - 世界の時間と時差」の公開前の版を試してくれる方を募集しています。",
           breadcrumb=[{"label": "世界時計", "url": "/"}, {"label": "アプリ", "url": "/app"},
                       {"label": "テスター募集", "url": None}])
    n_pages += 3

    # ---- app.time-j.net の都市の URL で返す案内(D6、K22)。index.html ではないので sitemap に入らない ----
    render("app_open.html.j2", "app-open.html", ad_kind=None, canonical=None,
           title=f"アプリで開く - {SITE}", description="世界時計アプリで都市を開く",
           breadcrumb=None)

    # ---- sitemap.xml / robots.txt ----
    redirected = {f"WorldTime/Area/{a}/" for a in AREA_TO_COUNTRY}
    urls = sorted(
        "https://www.time-j.net/" + rel
        for p in PUBLIC.rglob("index.html")
        if (rel := str(p.relative_to(PUBLIC)).removesuffix("index.html")) not in redirected)
    sm = ['<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    # the old site has no slash at the end; keep its addresses
    sm += [f"<url><loc>{u if u.count('/') == 3 else u.rstrip('/')}</loc></url>" for u in urls]
    sm.append("</urlset>")
    (PUBLIC / "sitemap.xml").write_text("\n".join(sm), encoding="utf-8")
    (PUBLIC / "robots.txt").write_text(
        "User-agent: *\nAllow: /\nSitemap: https://www.time-j.net/sitemap.xml\n",
        encoding="utf-8")
    print(f"sitemap.xml: {len(urls)} URL")
    (PUBLIC / "ads.txt").write_text(
        "google.com, pub-1546885182692889, DIRECT, f08c47fec0942fa0\n", encoding="utf-8")

    # ---- 検索用データ ----
    search = [[l["name"], l["aiueo"], l["country"], l["id"]] for l in locations]
    (PUBLIC / "data").mkdir(parents=True, exist_ok=True)
    (PUBLIC / "data" / "search.json").write_text(
        json.dumps(search, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")

    # ---- アセット ----
    shutil.copytree(ROOT / "assets", PUBLIC / "assets")
    (PUBLIC / "assets" / "tzdb").mkdir()
    (PUBLIC / tzdb_url.lstrip("/")).write_text(tzdb_json, encoding="utf-8")
    # JS モジュール内の相互 import にもバージョンを付ける(キャッシュ更新のため)
    for js in (PUBLIC / "assets" / "js").glob("*.js"):
        code = js.read_text(encoding="utf-8")
        code = re.sub(r'(from\s+"/assets/js/\w+\.js)"', rf'\1?v={ASSET_VER}"', code)
        code = code.replace('"/assets/vendor/temporal-polyfill.global.min.js"',
                            f'"/assets/vendor/temporal-polyfill.global.min.js?v={ASSET_VER}"')
        js.write_text(code, encoding="utf-8")
    shutil.copy(ASSETS_IMG / "favicon.ico", PUBLIC / "favicon.ico")
    # 世界時計アプリのリンク用ファイル(assetlinks.json、apple-app-site-association)。
    # アプリのリンク用ファイル(DESIGN.md K22)。well-known/ を作ればそのまま /.well-known/ に出る(3 ホストとも)
    if (ROOT / "well-known").is_dir():
        shutil.copytree(ROOT / "well-known", PUBLIC / ".well-known")
    # app.time-j.net だけに先に出す分: /_app/.well-known/ に置き、app.time-j.net の Caddy が
    # /.well-known/ をここへ読み替える。time-j.net と www の /.well-known/ には出ない
    pend = ROOT / "app-links-pending"
    if pend.is_dir():
        shutil.copytree(pend, PUBLIC / "_app" / ".well-known",
                        ignore=shutil.ignore_patterns("README.md"))
    for img in ["uc/earth.png",
                "DaylightSaving-World-Subdivisions7.png",
                "DaylightSaving-World-Subdivisions5.png"]:
        dst = PUBLIC / "Images" / img
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ASSETS_IMG / "img" / img, dst)

    total = sum(1 for _ in PUBLIC.rglob("*") if _.is_file())
    print(f"ページ {n_pages} / 総ファイル {total} → public/")


if __name__ == "__main__":
    main()
