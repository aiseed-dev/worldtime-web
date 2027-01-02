// Temporal ブートストラップと時刻計算の共通ヘルパー
// Temporal 未対応ブラウザ(Safari 等)ではポリフィルを動的に読み込む。
// 各ページのモジュールは `await ready` してから Temporal を使うこと。
//
// タイムゾーンの決まり(いつ何時間ずれるか)は、ブラウザのデータではなく、サイトを作るときに
// debpc の tzdata から書き出した表(<meta name="tzdb">、DESIGN.md K34)を使う。ブラウザのデータは
// 更新が遅れ、見る人によって答えが変わるため。表は各地点を UTC からのずれの固定のタイムゾーン
// ("-04:00" など)に置き換えて Temporal に渡す。表に無い地点・期間だけブラウザのデータを使う。
// 時刻の計算は必ず nowIn / inZone / localToZoned を通すこと(Temporal.Now.zonedDateTimeISO(tz) や
// withTimeZone(tz) を直接使うと、ブラウザのデータになる)。

let DB = null; // { v, from, to(epoch 分), s: [[最初のずれ(分), [[切替(epoch 分), ずれ(分)], ...]], ...], z: { tz: s の番号 } }

const loadTemporal = (async () => {
  if (typeof globalThis.Temporal !== "undefined") return;
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/assets/vendor/temporal-polyfill.global.min.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Temporal polyfill の読み込みに失敗しました"));
    document.head.appendChild(s);
  });
})();
const loadTzdb = (async () => {
  const url = document.querySelector('meta[name="tzdb"]')?.content;
  if (!url) return;
  try {
    const r = await fetch(url);
    if (r.ok) DB = await r.json();
  } catch { /* 読めなければブラウザのデータで計算する */ }
})();
export const ready = Promise.all([loadTemporal, loadTzdb]);

// 使っている tzdata の版(表が読めなかったときは null)
export const tzdbVersion = () => (DB ? DB.v : null);

const MIN_MS = 60_000;
function sched(tz) {
  if (!DB) return null;
  const i = DB.z[tz];
  return i == null ? null : DB.s[i];
}
// epoch ミリ秒 ms における tz のずれ(分)。表で分かれば表、無ければブラウザ
function offsetMinAt(tz, ms) {
  const s = sched(tz);
  const m = Math.floor(ms / MIN_MS);
  if (s && m >= DB.from && m < DB.to) {
    let o = s[0];
    for (const [t, off] of s[1]) {
      if (t <= m) o = off; else break;
    }
    return o;
  }
  const ns = Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(tz).offsetNanoseconds;
  return Math.round(ns / 60e9);
}
const hasTable = (tz, ms) => {
  const m = Math.floor(ms / MIN_MS);
  return !!sched(tz) && m >= DB.from && m < DB.to;
};
function offsetId(min) {
  const a = Math.abs(min);
  return (min < 0 ? "-" : "+") + pad2(Math.floor(a / 60)) + ":" + pad2(a % 60);
}

const TZ_OF = new WeakMap(); // 作った ZonedDateTime → 元の地点名(America/Havana など)
// 元の地点名。inZone などで作ったものでなければ timeZoneId
export const tzOf = (zdt) => TZ_OF.get(zdt) || zdt.timeZoneId;

// Instant または ZonedDateTime を tz の壁時計の ZonedDateTime に
export function inZone(x, tz) {
  const inst = typeof x.toInstant === "function" ? x.toInstant() : x;
  const ms = inst.epochMilliseconds;
  const z = hasTable(tz, ms)
    ? inst.toZonedDateTimeISO(offsetId(offsetMinAt(tz, ms)))
    : inst.toZonedDateTimeISO(tz);
  TZ_OF.set(z, tz);
  return z;
}
// 端末の時計のずれ(ミリ秒、正しい時刻 − 端末の時刻)。clockcheck.js が測って入れる。
// 測ったことがあれば(このタブで 30 分以内)それを使い、表示する時刻を正しい時刻に直す
const OFFSET_KEY = "tj.clock";
let OFFSET = 0;
try {
  const o = JSON.parse(sessionStorage.getItem(OFFSET_KEY) || "null");
  if (o && Date.now() - o.at < 30 * 60_000) OFFSET = o.off;
} catch { /* 使わない */ }
export function setClockOffset(ms) {
  OFFSET = ms;
  try { sessionStorage.setItem(OFFSET_KEY, JSON.stringify({ off: ms, at: Date.now() })); } catch { /* 保存できなくてもよい */ }
}
export const clockOffsetMs = () => OFFSET;
export const nowMs = () => Date.now() + OFFSET;
export const nowInstant = () => Temporal.Instant.fromEpochMilliseconds(Math.round(nowMs()));
export const nowIn = (tz) => inZone(nowInstant(), tz);

// tz の壁時計の PlainDateTime を ZonedDateTime に。存在しない時刻(サマータイムで飛ぶ時刻)は後ろにずらし、
// 2 回ある時刻は早い方(Temporal の disambiguation: "compatible" と同じ)
export function localToZoned(pdt, tz) {
  const L = pdt.toZonedDateTime("UTC").epochMilliseconds; // 壁時計を UTC とみなした値
  if (!hasTable(tz, L)) {
    const z = pdt.toZonedDateTime(tz, { disambiguation: "compatible" });
    TZ_OF.set(z, tz);
    return z;
  }
  const before = offsetMinAt(tz, L - 86400_000), after = offsetMinAt(tz, L + 86400_000);
  const valid = [...new Set([before, after])].filter((o) => offsetMinAt(tz, L - o * MIN_MS) === o);
  const o = valid.length ? Math.max(...valid) : before;
  return inZone(Temporal.Instant.fromEpochMilliseconds(L - o * MIN_MS), tz);
}

const HOUR_NS = 3_600_000_000_000n;
const JST_OFFSET_NS = 9n * HOUR_NS;

export const WDAYS = ["月", "火", "水", "木", "金", "土", "日"]; // dayOfWeek 1=月..7=日

export const pad2 = (n) => String(n).padStart(2, "0");

export const wday = (zdt) => WDAYS[zdt.dayOfWeek - 1];

export const fmtHMS = (zdt) => `${pad2(zdt.hour)}:${pad2(zdt.minute)}:${pad2(zdt.second)}`;
export const fmtHM = (zdt) => `${pad2(zdt.hour)}:${pad2(zdt.minute)}`;
export const fmtMD = (zdt) => `${zdt.month}/${zdt.day}(${wday(zdt)})`;
export const fmtDateJa = (zdt) => `${zdt.year}年${zdt.month}月${zdt.day}日(${wday(zdt)})`;
export const fmtMDJa = (zdt) => `${zdt.month}月${zdt.day}日(${wday(zdt)})`;

// オフセット(ns)を "+9" "-3:30" "±0" 形式に
export function offsetString(ns) {
  const min = Number(BigInt(ns) / 60_000_000_000n);
  if (min === 0) return "±0";
  const sign = min < 0 ? "-" : "+";
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return sign + h + (m ? ":" + pad2(m) : "");
}

// 時間差(ns)を "2時間30分" 形式に(符号なし)
export function spanJa(ns) {
  const min = Math.abs(Number(BigInt(ns) / 60_000_000_000n));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  return `${h}時間` + (m ? `${m}分` : "");
}

// タイムゾーンのメタ情報。stdNs は今年と来年の 1月/7月のずれの小さい方(標準時)。
// 来年も見るのは、キューバ(2026年11月〜2027年11月は夏時間のまま)のように 1年以上夏時間が続く所のため
const zoneCache = new Map();
export function zoneMeta(tz) {
  let z = zoneCache.get(tz);
  if (z) return z;
  const y = nowIn(tz).year;
  const offs = [y, y + 1].flatMap((yy) => [1, 7].map((mo) =>
    offsetMinAt(tz, Date.UTC(yy, mo - 1, 15)) * 60e9));
  const stdNs = Math.min(...offs);
  z = {
    stdNs,
    variable: offs.some((o) => o !== stdNs),
    isDst(zdt) { return zdt.offsetNanoseconds > this.stdNs; },
  };
  zoneCache.set(tz, z);
  return z;
}

// サマータイムのある所の季節: "summer"(夏時間中)/"winter"(標準時間中)。サマータイムのない所は null
export function dstSeason(zdt) {
  const meta = zoneMeta(tzOf(zdt));
  if (!meta.variable) return null;
  return meta.isDst(zdt) ? "summer" : "winter";
}

// 要素に季節の色のクラスを付ける(サマータイムのない所はどちらも外す)
export function markSeason(el, zdt) {
  const s = dstSeason(zdt);
  el.classList.toggle("is-summer", s === "summer");
  el.classList.toggle("is-winter", s === "winter");
  if (s) el.title = s === "summer" ? "サマータイム(夏時間)中" : "標準時間(冬時間)中";
  else el.removeAttribute("title");
}

// 略称の決定: DST 中なら dst 名、なければ "UTC+9" 形式でフォールバック
export function zoneAbbr(zdt, std, dst) {
  const meta = zoneMeta(tzOf(zdt));
  const name = meta.isDst(zdt) ? dst : std;
  return name || "UTC" + offsetString(zdt.offsetNanoseconds);
}

// zdt の後の、tz のずれの次の切替(切替後の壁時計の ZonedDateTime)。無ければ null
export function nextTransition(tz, zdt) {
  const ms = zdt.epochMilliseconds;
  const s = sched(tz);
  if (s && hasTable(tz, ms)) {
    const m = Math.floor(ms / MIN_MS);
    let cur = offsetMinAt(tz, ms);
    for (const [t, off] of s[1]) {
      if (t > m && off !== cur) return inZone(Temporal.Instant.fromEpochMilliseconds(t * MIN_MS), tz);
    }
    return null;
  }
  const z = zdt.toInstant().toZonedDateTimeISO(tz);
  const tr = typeof z.getTimeZoneTransition === "function" ? z.getTimeZoneTransition("next") : null;
  if (tr) TZ_OF.set(tr, tz);
  return tr;
}

// 日本(JST)との時差 ns
export function jstDiffNs(zdt) {
  return zdt.offsetNanoseconds - Number(JST_OFFSET_NS);
}

// 秒境界に合わせて cb を繰り返し呼ぶ
export function everySecond(cb) {
  const loop = () => {
    cb();
    setTimeout(loop, 1000 - (((nowMs() % 1000) + 1000) % 1000) + 10);
  };
  loop();
}
