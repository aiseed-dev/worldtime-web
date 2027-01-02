// 天気欄(現在の天気=METAR実測、予報=met.no)の描画。
// データは weather.time-j.net の /data/world/ から fetch する。
// 取得失敗・データ無しの場合は欄ごと非表示のまま(時計機能に影響しない)。
// weather 側の URL は小文字にそろっているので、取りに行くパスだけ小文字にする。
import { ready, pad2, wday, fmtHM } from "/assets/js/timej.js";
import { sunTimes } from "/assets/js/sun.js";

await ready;

const BASE = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "" : "https://weather.time-j.net";

const place = JSON.parse(document.getElementById("placeData").textContent);

// met.no symbol_code → 日本語(_day/_night/_polartwilight を除いた基本コード)
const SYM_JA = {
  clearsky: "快晴", fair: "晴れ", partlycloudy: "晴れ時々曇り", cloudy: "曇り",
  fog: "霧", lightrain: "小雨", rain: "雨", heavyrain: "大雨",
  lightrainshowers: "にわか雨(弱)", rainshowers: "にわか雨", heavyrainshowers: "激しいにわか雨",
  lightrainandthunder: "雷雨(弱)", rainandthunder: "雷雨", heavyrainandthunder: "激しい雷雨",
  lightrainshowersandthunder: "にわか雷雨", rainshowersandthunder: "にわか雷雨",
  heavyrainshowersandthunder: "激しいにわか雷雨",
  sleet: "みぞれ", lightsleet: "みぞれ(弱)", heavysleet: "強いみぞれ",
  sleetshowers: "にわかみぞれ", lightsleetshowers: "にわかみぞれ", heavysleetshowers: "強いにわかみぞれ",
  sleetandthunder: "みぞれと雷", sleetshowersandthunder: "にわかみぞれと雷",
  lightssleetshowersandthunder: "にわかみぞれと雷", heavysleetshowersandthunder: "強いにわかみぞれと雷",
  snow: "雪", lightsnow: "小雪", heavysnow: "大雪",
  snowshowers: "にわか雪", lightsnowshowers: "にわか雪(弱)", heavysnowshowers: "強いにわか雪",
  snowandthunder: "雪と雷", snowshowersandthunder: "にわか雪と雷",
  lightssnowshowersandthunder: "にわか雪と雷", heavysnowshowersandthunder: "強いにわか雪と雷",
};

const METAR_MAX_AGE_H = 3;   // これより古い観測は出さない(通報の無い局は前回の値が残るため)

// ---- 天気のアイコン(自分で描いた SVG。色は CSS の .wxi-*) ----
const CLOUD = "M7 19h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7 11.5 3.75 3.75 0 0 0 7 19z";
const SUN_RAYS = (cx, cy, r1, r2) => [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
  const t = (a * Math.PI) / 180;
  const f = (n) => Math.round(n * 100) / 100;
  return `M${f(cx + r1 * Math.cos(t))} ${f(cy + r1 * Math.sin(t))}L${f(cx + r2 * Math.cos(t))} ${f(cy + r2 * Math.sin(t))}`;
}).join("");
const WX_SVG = {
  sun: `<circle class="wxi-sun" cx="12" cy="12" r="4.6"/><path class="wxi-ray" d="${SUN_RAYS(12, 12, 7, 9.5)}"/>`,
  moon: `<path class="wxi-moon" d="M14.5 3.5a8.5 8.5 0 1 0 6 14.2A7 7 0 0 1 14.5 3.5z"/>`,
  sunCloud: `<circle class="wxi-sun" cx="8.5" cy="8.5" r="3.6"/><path class="wxi-ray" d="${SUN_RAYS(8.5, 8.5, 5.4, 7.2)}"/>` +
    `<path class="wxi-cloud" d="${CLOUD}" transform="translate(2.5 1.5) scale(.9)"/>`,
  moonCloud: `<path class="wxi-moon" d="M9.5 2.5a6 6 0 1 0 5 9.8A5 5 0 0 1 9.5 2.5z"/>` +
    `<path class="wxi-cloud" d="${CLOUD}" transform="translate(2.5 1.5) scale(.9)"/>`,
  cloud: `<path class="wxi-cloud" d="${CLOUD}" transform="translate(0 -1)"/>`,
  rain: `<path class="wxi-cloud" d="${CLOUD}" transform="translate(0 -4)"/><path class="wxi-rain" d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3"/>`,
  thunder: `<path class="wxi-cloud" d="${CLOUD}" transform="translate(0 -4)"/><path class="wxi-bolt" d="M12.5 14.5 9.5 19h3l-1 3.5 3.5-5h-3l1-3z"/>`,
  sleet: `<path class="wxi-cloud" d="${CLOUD}" transform="translate(0 -4)"/><path class="wxi-rain" d="M8 17.5l-1 3M16 17.5l-1 3"/><circle class="wxi-snow" cx="12" cy="19.2" r="1.2"/>`,
  snow: `<path class="wxi-cloud" d="${CLOUD}" transform="translate(0 -4)"/><circle class="wxi-snow" cx="7.5" cy="18.5" r="1.2"/><circle class="wxi-snow" cx="12" cy="20" r="1.2"/><circle class="wxi-snow" cx="16.5" cy="18.5" r="1.2"/>`,
  fog: `<path class="wxi-fog" d="M4 9h16M3 13h18M5 17h14"/>`,
};
function wxIcon(kind, night, label) {
  if (night && kind === "sun") kind = "moon";
  if (night && kind === "sunCloud") kind = "moonCloud";
  const svg = WX_SVG[kind];
  return svg ? `<svg class="wxi" viewBox="0 0 24 24" role="img" aria-label="${label}">${svg}</svg>` : "";
}
// met.no の記号 → アイコンの種類
function symKind(code) {
  const c = (code || "").replace(/_(day|night|polartwilight)$/, "");
  if (!c) return "";
  if (c.includes("thunder")) return "thunder";
  if (c.includes("sleet")) return "sleet";
  if (c.includes("snow")) return "snow";
  if (c.includes("rain")) return "rain";
  if (c === "fog") return "fog";
  if (c === "cloudy") return "cloud";
  if (c === "partlycloudy" || c === "fair") return "sunCloud";
  if (c === "clearsky") return "sun";
  return "";
}
// METAR → アイコンの種類
function metarKind(wx, clouds) {
  const s = wx || "";
  if (s.includes("TS")) return "thunder";
  if (/SN|SG|GR|GS/.test(s) && /RA|DZ/.test(s)) return "sleet";
  if (/SN|SG/.test(s)) return "snow";
  if (/RA|DZ|GR|GS/.test(s)) return "rain";
  if (/FG|BR|HZ|FU/.test(s)) return "fog";
  const order = { FEW: 1, SCT: 2, BKN: 3, OVC: 4 };
  let worst = 0;
  for (const c of clouds || []) worst = Math.max(worst, order[c.cover] ?? 0);
  return ["sun", "sun", "sunCloud", "cloud", "cloud"][worst];
}
// 観測時刻が夜か(日の出前・日の入り後)
function isNight(iso) {
  if (place.lat == null || place.lng == null) return false;
  const zdt = Temporal.Instant.from(iso).toZonedDateTimeISO(place.tz);
  const r = sunTimes(zdt.toPlainDate(), place.lat, place.lng, place.tz);
  if (r.polar) return r.polar === "night";
  if (!r.rise || !r.set) return false;
  return Temporal.ZonedDateTime.compare(zdt, r.rise) < 0 || Temporal.ZonedDateTime.compare(zdt, r.set) >= 0;
}

const symJa = (code) => SYM_JA[(code || "").replace(/_(day|night|polartwilight)$/, "")] || "";

// METAR の天気コード → 日本語
const WX_JA = [
  ["TS", "雷"], ["FZ", "着氷性"], ["SH", "にわか"],
  ["DZ", "霧雨"], ["RA", "雨"], ["SN", "雪"], ["SG", "霧雪"], ["GR", "ひょう"], ["GS", "あられ"],
  ["BR", "もや"], ["FG", "霧"], ["FU", "煙"], ["DU", "砂じん"], ["SA", "砂"], ["HZ", "煙霧"],
  ["SQ", "スコール"], ["DS", "砂嵐"], ["SS", "砂嵐"], ["PO", "じん旋風"], ["VC", "近傍で"],
];

function wxJa(wx) {
  if (!wx) return "";
  let s = wx.split(" ")[0];
  let out = "";
  if (s.startsWith("-")) { out += "弱い"; s = s.slice(1); }
  else if (s.startsWith("+")) { out += "強い"; s = s.slice(1); }
  for (const [code, ja] of WX_JA) {
    if (s.includes(code)) { out += ja; s = s.replace(code, ""); }
  }
  return out || wx;
}

// 雲量から天気(現象が無いとき用)
function cloudJa(clouds) {
  const order = { CAVOK: 0, CLR: 0, SKC: 0, NSC: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 4 };
  let worst = 0;
  for (const c of clouds || []) worst = Math.max(worst, order[c.cover] ?? 0);
  return ["快晴", "晴れ", "晴れ時々曇り", "曇り", "曇り(全天)"][worst];
}

// 相対湿度(Magnus 式)
function humidity(t, td) {
  if (t == null || td == null) return null;
  const e = (x) => Math.exp((17.625 * x) / (243.04 + x));
  return Math.round(100 * e(td) / e(t));
}

const dirJa = (deg) => deg == null ? "" :
  ["北", "北北東", "北東", "東北東", "東", "東南東", "南東", "南南東",
   "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西"][
    Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];

async function getJson(path) {
  try {
    const res = await fetch(BASE + path);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function localTime(iso) {
  const zdt = Temporal.Instant.from(iso).toZonedDateTimeISO(place.tz);
  return `${zdt.month}/${zdt.day}(${wday(zdt)}) ${fmtHM(zdt)}`;
}

async function renderCurrent(section) {
  const d = await getJson(`/data/world/metar/${section.dataset.icao.toLowerCase()}.json`);
  if (!d || d.temp == null || !d.time) return;
  const ageH = Temporal.Now.instant().since(Temporal.Instant.from(d.time)).total("hours");
  if (ageH > METAR_MAX_AGE_H) return;
  const sky = d.wx ? wxJa(d.wx) : cloudJa(d.clouds);
  const items = [];
  const rh = humidity(d.temp, d.dewp);
  if (rh != null) items.push(`湿度 ${rh}%`);
  if (d.wspd_kt != null) {
    items.push(`風 ${dirJa(d.wdir)} ${Math.round(d.wspd_kt * 0.514 * 10) / 10}m/s`);
  }
  section.querySelector(".wx-body").innerHTML =
    `<div class="wx-now">${wxIcon(metarKind(d.wx, d.clouds), isNight(d.time), sky)}
       <div><p class="wx-now-main"><span class="wx-sky">${sky}</span><span class="wx-temp">${d.temp}°C</span></p>
       <p class="wx-now-sub">${items.join("　")}</p></div></div>
     <p class="muted">${localTime(d.time)} の空港の観測(METAR)。出典: aviationweather.gov</p>`;
  section.hidden = false;
}

async function renderForecast(section) {
  const d = await getJson(`/data/world/forecast/${section.dataset.place.toLowerCase()}.json`);
  const today = Temporal.Now.plainDateISO(place.tz);
  const days = (d?.daily || []).filter(
    (day) => Temporal.PlainDate.compare(Temporal.PlainDate.from(day.date), today) >= 0);
  if (!days.length) return;   // 取得が止まって古い予報だけになったら隠す
  // 1 日を 1 枚にして横に並べる(狭い画面は横に送る)
  let html = '<ul class="wx-days">';
  for (const day of days) {
    const pd = Temporal.PlainDate.from(day.date);
    const sky = symJa(day.sym);
    html += `<li><span class="wx-d">${pd.month}/${pd.day}(${wday(pd)})</span>` +
      `${wxIcon(symKind(day.sym), false, sky)}` +
      `<span class="wx-s">${sky || "-"}</span>` +
      `<span class="wx-t"><span class="wx-max">${Math.round(day.tmax)}°</span> / <span class="wx-min">${Math.round(day.tmin)}°</span></span>` +
      `<span class="wx-p">${day.pre > 0 ? day.pre + "mm" : "-"}</span></li>`;
  }
  html += "</ul>" +
    `<p class="muted">最高 / 最低気温(°C)と降水量。予報データ: MET Norway (CC BY 4.0)、発表 ${localTime(d.updated)}(現地時間)</p>`;
  section.querySelector(".wx-body").innerHTML = html;
  section.hidden = false;
}

const cur = document.getElementById("wx-current");
const fc = document.getElementById("wx-forecast");
if (cur) renderCurrent(cur);
if (fc) renderForecast(fc);
