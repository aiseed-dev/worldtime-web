// Location(都市詳細)ページの動的部分
// ページに埋め込まれた #placeData(DATA_CONTRACT.md §7)と Temporal のみで動く。
import {
  ready, pad2, wday, fmtHMS, fmtDateJa, fmtMDJa, fmtHM,
  offsetString, spanJa, zoneMeta, zoneAbbr, nextTransition, jstDiffNs, everySecond, markSeason,
  nowIn, nowMs, inZone, localToZoned,
} from "/assets/js/timej.js";
import { checkClock } from "/assets/js/clockcheck.js";
import { sunTimes } from "/assets/js/sun.js";

await ready;

const place = JSON.parse(document.getElementById("placeData").textContent);
const TZ = place.tz;
const tzn = place.tzn;
const $ = (id) => document.getElementById(id);

// ---- アナログ時計(_now.html.j2 の SVG) ----
const analog = $("analog");
const hands = analog && {
  h: analog.querySelector(".a-hour"), m: analog.querySelector(".a-min"), s: analog.querySelector(".a-sec"),
};
function drawAnalog(zdt) {
  if (!analog) return;
  const s = zdt.second, m = zdt.minute + s / 60, h = (zdt.hour % 12) + m / 60;
  hands.h.setAttribute("transform", `rotate(${h * 30} 50 50)`);
  hands.m.setAttribute("transform", `rotate(${m * 6} 50 50)`);
  hands.s.setAttribute("transform", `rotate(${s * 6} 50 50)`);
  analog.removeAttribute("hidden");  // SVG 要素には .hidden が無いので属性で外す
}
// 日の出前・日の入り後は文字盤を夜の色に(緯度経度のある都市ページだけ)
function markNight() {
  if (!analog || place.lat == null || place.lng == null) return;
  const now = nowIn(TZ);
  const r = sunTimes(now.toPlainDate(), place.lat, place.lng, TZ);
  let night;
  if (r.polar) night = r.polar === "night";
  else if (r.rise && r.set) {
    night = Temporal.ZonedDateTime.compare(now, r.rise) < 0 || Temporal.ZonedDateTime.compare(now, r.set) >= 0;
  } else return;
  analog.classList.toggle("is-night", night);
}
// 今日の日の出・日の入り(現在時刻の下に。緯度経度のある都市ページだけ)
function renderNowSun() {
  const el = $("nowSun");
  if (!el || place.lat == null || place.lng == null) return;
  const r = sunTimes(nowIn(TZ).toPlainDate(), place.lat, place.lng, TZ);
  if (r.polar) el.textContent = r.polar === "day" ? "今日は白夜です" : "今日は極夜です";
  else if (r.rise && r.set) {
    const len = r.rise.until(r.set);
    el.innerHTML = `<span class="nw">日の出 ${fmtHM(r.rise)}</span> <span class="nw">日の入り ${fmtHM(r.set)}</span> <span class="nw">昼の長さ ${len.hours}時間${len.minutes}分</span>`;
  } else return;
  el.hidden = false;
}
// 現在時刻の欄を全画面に(掛け時計の代わりに)
function setupFull() {
  const b = $("nowFull"), box = document.querySelector("section.now");
  if (!b || !box || !box.requestFullscreen) return;
  b.hidden = false;
  b.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen();
  });
  document.addEventListener("fullscreenchange", () => {
    b.textContent = document.fullscreenElement ? "全画面をやめる" : "全画面";
  });
}

// ---- 現在時刻(毎秒) ----
function tick() {
  const zdt = nowIn(TZ);
  drawAnalog(zdt);
  $("currentTime").textContent = fmtHMS(zdt);
  $("currentDate").textContent = fmtDateJa(zdt);
  $("tzname").textContent = zoneAbbr(zdt, tzn.std, tzn.dst);
  markSeason($("tzname"), zdt);
  const dst = zoneMeta(TZ).isDst(zdt);
  $("isdst").textContent = dst ? "サマータイム中" : "";
  $("isdst").hidden = !dst;
  const jst = inZone(zdt, "Asia/Tokyo");
  $("currentTimej").textContent = `${fmtMDJa(jst)} ${fmtHM(jst)}`;
}

// ---- タイムゾーン情報(初期化時) ----
function renderZoneInfo() {
  const zdt = nowIn(TZ);
  const isDst = zoneMeta(TZ).isDst(zdt);
  const abbr = zoneAbbr(zdt, tzn.std, tzn.dst);
  const longName = (isDst ? tzn.dst_name : tzn.std_name) || "";
  $("zname").textContent = `${abbr} ${longName}`.trim();
  $("zutc").textContent = "UTC" + offsetString(zdt.offsetNanoseconds);
  const dj = jstDiffNs(zdt);
  $("zjst").textContent = "JST" + offsetString(dj);
  for (const id of ["zname", "zutc", "zjst"]) markSeason($(id), zdt);
  $("zdiffHead").textContent = dj === 0
    ? "日本と同じ時刻です"
    : `日本より ${spanJa(dj)}${dj > 0 ? "進んでいます" : "遅れています"}`;
  let s;
  if (dj === 0) {
    s = `現在の日本と${place.name}との時差はありません。日本と同じ時刻です。`;
  } else {
    const rel = dj > 0
      ? `${place.name}の方が日本より${spanJa(dj)}進んでいます`
      : `日本の方が${place.name}より${spanJa(dj)}進んでいます`;
    s = `現在の日本と${place.name}との時差は${spanJa(dj)}です。${rel}。`;
  }
  $("zdesc").textContent = s;
}

// ---- サマータイム情報 ----
function renderDstInfo() {
  const el = $("dstinfo");
  const zdt = nowIn(TZ);
  const meta = zoneMeta(TZ);
  if (!tzn.has_dst && !meta.variable) {
    el.textContent = "サマータイム(夏時間)は実施していません。";
    return null;
  }
  const tr = nextTransition(TZ, zdt);
  if (!tr) {
    el.textContent = "サマータイム(夏時間)の切替予定はありません。";
    return null;
  }
  const isDstNow = meta.isDst(zdt);
  const after = tr; // 切替後の壁時計時刻
  const abbrAfter = zoneAbbr(after, tzn.std, tzn.dst);
  const what = meta.isDst(after) ? "サマータイムが開始します" : "サマータイムが終了します";
  const state = isDstNow ? "現在サマータイム期間中です。" : "現在は標準時間です。";
  el.textContent = `${state}${fmtDateJa(after)} ${fmtHM(after)} (${abbrAfter}) に${what}。`;
  return tr;
}

// ---- 時差早見表 ----
function reckonerTable(offsetNs, caption) {
  const diffJstMin = Number(BigInt(offsetNs - 9 * 3.6e12) / 60_000_000_000n);
  const diffUtcMin = Number(BigInt(offsetNs) / 60_000_000_000n);
  const rows = [
    ["現地時間", (n) => n, true],
    // 現地 n 時ちょうどの時刻の「時」。30 分・45 分の差は切り捨て、分は表の下に書く(旧サイトと同じ)
    ["日本時間", (n) => ((Math.floor((n * 60 - diffJstMin) / 60) % 24) + 24) % 24, true],
    ["UTC", (n) => ((Math.floor((n * 60 - diffUtcMin) / 60) % 24) + 24) % 24, false],
  ];
  let html = caption ? `<div class="next">${caption}</div>` : "";
  html += '<div class="scroll-x"><table class="wtable"><tbody>';
  for (const [label, f, work] of rows) {
    html += `<tr><th>${label}</th>`;
    for (let n = 0; n < 24; n++) {
      const v = f(n);
      const cls = work && v > 8 && v < 18 ? ' class="working"' : "";
      html += `<td${cls}>${v}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody></table></div>";
  const m = (((-diffJstMin) % 60) + 60) % 60;
  if (m !== 0) {
    html += `<p>日本時間と UTC の欄の時刻には ${m} 分を加えてください。正確な変換には上の「日本時間との変換」を使ってください。</p>`;
  }
  return html;
}

function renderReckoner(tr) {
  const zdt = nowIn(TZ);
  let html = reckonerTable(zdt.offsetNanoseconds, "");
  if (tr && tr.offsetNanoseconds !== zdt.offsetNanoseconds) {
    // 300日以内に切替がある場合は切替後の表も表示(旧サイト同等)
    const untilMs = tr.toInstant().epochMilliseconds - nowMs();
    if (untilMs < 300 * 86400_000) {
      html += reckonerTable(
        tr.offsetNanoseconds,
        `${fmtMDJa(tr)} ${fmtHM(tr)} (${zoneAbbr(tr, tzn.std, tzn.dst)}) 以降`,
      );
    }
  }
  $("reckoner").innerHTML = html;
}

// ---- 日本時間との変換(_convert.html.j2) ----
// 片方の日付・時刻を変えると、もう片方を計算して入れる。存在しない時刻(サマータイムで飛ぶ時刻)は
// "compatible"(後ろにずらす)で扱い、そのことを下に書く。
const dateStr = (z) => z.toPlainDate().toString();
const timeStr = (z) => `${pad2(z.hour)}:${pad2(z.minute)}`;
function readSide(side) {
  const d = $(`conv-${side}-date`).value, t = $(`conv-${side}-time`).value;
  if (!d || !t) return null;
  try { return Temporal.PlainDateTime.from(`${d}T${t}`); } catch { return null; }
}
function writeSide(side, zdt) {
  $(`conv-${side}-date`).value = dateStr(zdt);
  $(`conv-${side}-time`).value = timeStr(zdt);
}
// 右側の相手。ふつうは日本時間、日本の場所では選んだもの(UTC や主な都市)
const otherSel = $("conv-other");
function otherZone() {
  if (!otherSel) return { tz: "Asia/Tokyo" };
  const o = otherSel.selectedOptions[0];
  return { tz: o.value, std: o.dataset.std, dst: o.dataset.dst };
}
function abbrOf(side, zdt) {
  if (side === "l") return zoneAbbr(zdt, tzn.std, tzn.dst) + (zoneMeta(TZ).isDst(zdt) ? "・サマータイム" : "");
  const o = otherZone();
  if (o.tz === "Asia/Tokyo") return "JST(日本時間)";
  if (o.tz === "UTC") return "UTC(協定世界時)";
  return zoneAbbr(zdt, o.std, o.dst) + (zoneMeta(o.tz).isDst(zdt) ? "・サマータイム" : "");
}
function convertFrom(side) {
  const other = side === "l" ? "j" : "l";
  const fromTz = side === "l" ? TZ : otherZone().tz;
  const toTz = side === "l" ? otherZone().tz : TZ;
  const pdt = readSide(side);
  if (!pdt) return;
  const src = localToZoned(pdt, fromTz);
  const dst = inZone(src, toTz);
  writeSide(other, dst);
  $(`conv-${side}-abbr`).textContent = abbrOf(side, src);
  $(`conv-${other}-abbr`).textContent = abbrOf(other, dst);
  markSeason($(`conv-${side}-abbr`), src);
  markSeason($(`conv-${other}-abbr`), dst);
  const shifted = src.toPlainDateTime().toString() !== pdt.toString();
  $("conv-msg").textContent = shifted
    ? `${timeStr(pdt)} はサマータイムの切り替えで存在しない時刻なので、${timeStr(src)} として計算しました。`
    : "";
}
function setConvNow() {
  const now = nowIn(TZ).round({ smallestUnit: "minute", roundingMode: "floor" });
  writeSide("l", now);
  convertFrom("l");
}
function setupConverters() {
  if (!$("conv")) return;
  for (const side of ["l", "j"]) {
    for (const k of ["date", "time"]) $(`conv-${side}-${k}`).addEventListener("input", () => convertFrom(side));
  }
  $("conv-now").addEventListener("click", setConvNow);
  otherSel?.addEventListener("change", () => convertFrom("l"));
  setConvNow();
}

// ---- 日の出・日の入り ----
function renderSun(date) {
  const out = $("suncontent");
  if (place.lat == null || place.lng == null) {
    out.textContent = "";
    return;
  }
  const r = sunTimes(date, place.lat, place.lng, TZ);
  const d = `${date.month}月${date.day}日(${wday(date)})`;
  if (r.polar || !r.rise || !r.set) {
    const t = r.polar === "day" ? "白夜 — 一日中、太陽が沈みません"
      : r.polar === "night" ? "極夜 — 一日中、太陽が昇りません" : "日の出・日の入りを計算できませんでした";
    out.innerHTML = `<p class="sun-head">${d}</p><p class="sun-polar ${r.polar === "night" ? "is-night" : ""}">${t}</p>`;
    return;
  }
  const len = r.rise.until(r.set);
  const mins = (z) => z.hour * 60 + z.minute;
  // 前の日と比べて昼が何分長い・短いか
  const p = sunTimes(date.subtract({ days: 1 }), place.lat, place.lng, TZ);
  let diff = "";
  if (p.rise && p.set) {
    const dm = Math.round(len.total("minutes") - p.rise.until(p.set).total("minutes"));
    diff = dm === 0 ? "前日と同じ" : `前日より${Math.abs(dm)}分${dm > 0 ? "長い" : "短い"}`;
  }
  const a = mins(r.rise) / 14.4, b = mins(r.set) / 14.4; // 1440 分を 100% に
  const today = nowIn(TZ);
  const nowMark = today.toPlainDate().equals(date)
    ? `<span class="sun-now" style="left:${(mins(today) / 14.4).toFixed(2)}%" title="今 ${fmtHM(today)}"></span>` : "";
  const bar = b > a
    ? `<span class="sun-day" style="left:${a.toFixed(2)}%;width:${(b - a).toFixed(2)}%"></span>`
    : `<span class="sun-day" style="left:0;width:${b.toFixed(2)}%"></span><span class="sun-day" style="left:${a.toFixed(2)}%;right:0"></span>`;
  out.innerHTML = `<p class="sun-head">${d}</p>
    <div class="sun-tiles">
      <p class="sun-tile"><span class="sun-k ico ico-sunrise">日の出</span><span class="sun-v">${fmtHM(r.rise)}</span></p>
      <p class="sun-tile"><span class="sun-k ico ico-sunset">日の入り</span><span class="sun-v">${fmtHM(r.set)}</span></p>
      <p class="sun-tile"><span class="sun-k">昼の長さ</span><span class="sun-v">${len.hours}<small>時間</small>${len.minutes}<small>分</small></span><span class="sun-s">${diff}</span></p>
    </div>
    <div class="sun-bar" role="img" aria-label="昼は${fmtHM(r.rise)}から${fmtHM(r.set)}まで">${bar}${nowMark}</div>
    <div class="sun-scale" aria-hidden="true"><span>0時</span><span>6時</span><span>12時</span><span>18時</span><span>24時</span></div>`;
}

function setupSun() {
  const input = $("sun-date");
  if (!input) return;
  const today = nowIn(TZ).toPlainDate();
  input.value = today.toString();
  renderSun(today);
  input.addEventListener("input", () => {
    try {
      renderSun(Temporal.PlainDate.from(input.value));
    } catch {
      $("suncontent").textContent = "日付が正しくありません。";
    }
  });
}

// ---- 初期化 ----
renderZoneInfo();
const tr = renderDstInfo();
renderReckoner(tr);
setupConverters();
setupSun();
everySecond(tick);
markNight();
renderNowSun();
if (TZ === "Asia/Tokyo" && $("currentTimej")) $("currentTimej").parentElement.hidden = true; // 日本の場所では「日本 …」は同じなので出さない
setupFull();
checkClock($("clockCheck"));
setInterval(() => { markNight(); renderNowSun(); }, 60_000);
// オフセットが変わった時(サマータイム切替)に静的部分を作り直す
let lastOffset = nowIn(TZ).offsetNanoseconds;
setInterval(() => {
  const o = nowIn(TZ).offsetNanoseconds;
  if (o !== lastOffset) {
    lastOffset = o;
    renderZoneInfo();
    renderReckoner(renderDstInfo());
  }
}, 60_000);
