// トップの世界時計(DESIGN.md K35)
// 現在地の時刻を秒まで大きく出し、その下に選んだ都市(最大 24)を並べる。
// ・都市の追加・削除はこのブラウザ(localStorage)に保存。?c=id,id で同じ並びを開ける(共有のリンク)
// ・スライダーで前後 24 時間を 15 分刻みで動かせる
// ・昼・夜はその都市の日の出・日の入りで決める(6〜18時の決め打ちではない)
// ・時刻の決まりはサイトの tzdata の表(timej.js、K34)
import {
  ready, pad2, wday, offsetString, spanJa, zoneAbbr, markSeason, nowIn, nowInstant, inZone, everySecond,
} from "/assets/js/timej.js";
import { sunTimes } from "/assets/js/sun.js";
import { checkClock } from "/assets/js/clockcheck.js";

await ready;

const $ = (id) => document.getElementById(id);
const grid = $("wc-grid");
if (!grid) throw new Error("no world clock");

const MAX = 24;
const KEY_CITIES = "tj.wc.cities";
const KEY_HOURS = "tj.wc.hours";
const DEFAULT_IDS = [...grid.querySelectorAll("li[data-id]")].map((li) => li.dataset.id);

let cities = null; // id → {id, name, kana, country, tz, std, dst, lat, lng}
let list = [];     // 並べる都市の id
let shiftMin = 0;  // スライダーで動かした分
let hours = localStorage.getItem(KEY_HOURS) === "12" ? 12 : 24;

const kata2hira = (s) =>
  s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[ぁぃぅぇぉっゃゅょゎ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function loadCities() {
  const res = await fetch("/data/cities.json");
  const rows = await res.json();
  cities = new Map(rows.map(([id, name, kana, country, tz, std, dst, lat, lng]) => [id, {
    id, name, kana, country, tz, std, dst, lat, lng,
    key: [kata2hira(name.toLowerCase()), kana, kata2hira(country.toLowerCase()), id.toLowerCase()],
  }]));
}

function readList() {
  const q = new URLSearchParams(location.search).get("c");
  const fromUrl = q ? q.split(",").map(decodeURIComponent) : null;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY_CITIES) || "null"); } catch { /* 壊れていたら使わない */ }
  const ids = fromUrl || saved || DEFAULT_IDS;
  return ids.filter((id) => cities.has(id)).slice(0, MAX);
}
function saveList() {
  localStorage.setItem(KEY_CITIES, JSON.stringify(list));
}

// ---- 表示の書式 ----
function fmtTime(z, sec) {
  const s = sec ? ":" + pad2(z.second) : "";
  if (hours === 24) return `${pad2(z.hour)}:${pad2(z.minute)}${s}`;
  const h = z.hour % 12 || 12;
  return `${z.hour < 12 ? "午前" : "午後"}${h}:${pad2(z.minute)}${s}`;
}
const fmtDate = (z) => `${z.month}/${z.day}(${wday(z)})`;

// 昼か夜か(日の出・日の入り)。日付ごとに覚えておく
const sunCache = new Map();
function isNight(c, z) {
  if (c.lat == null || c.lng == null) return z.hour < 6 || z.hour >= 18;
  const d = z.toPlainDate();
  const k = c.id + d.toString();
  let r = sunCache.get(k);
  if (!r) { r = sunTimes(d, c.lat, c.lng, c.tz); sunCache.set(k, r); }
  if (r.polar) return r.polar === "night";
  if (!r.rise || !r.set) return false;
  return Temporal.ZonedDateTime.compare(z, r.rise) < 0 || Temporal.ZonedDateTime.compare(z, r.set) >= 0;
}

// ---- 現在地 ----
const hereTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tokyo";
let here = null;
function findHere() {
  here = cities.get(hereTz) || [...cities.values()].find((c) => c.tz === hereTz)
    || { id: hereTz, name: hereTz, tz: hereTz, std: "", dst: "", lat: null, lng: null };
  $("wc-here-name").textContent = here.name;
}
function renderHere(inst) {
  const z = inZone(inst, here.tz);
  $("wc-here-time").textContent = fmtTime(z, true);
  $("wc-here-date").textContent = `${z.year}年${z.month}月${z.day}日(${wday(z)})`;
  const abbr = $("wc-here-abbr");
  abbr.textContent = zoneAbbr(z, here.std, here.dst);
  markSeason(abbr, z);
  $("wc-here-utc").textContent = "UTC" + offsetString(z.offsetNanoseconds);
}
function renderHereSun() {
  const el = $("wc-here-sun");
  if (here.lat == null) { el.textContent = ""; return; }
  const z = nowIn(here.tz);
  const r = sunTimes(z.toPlainDate(), here.lat, here.lng, here.tz);
  if (r.polar) { el.textContent = r.polar === "day" ? "白夜" : "極夜"; return; }
  if (!r.rise || !r.set) { el.textContent = ""; return; }
  const len = r.rise.until(r.set);
  el.innerHTML = `<span class="nw">日の出 ${pad2(r.rise.hour)}:${pad2(r.rise.minute)}</span> <span class="nw">日の入り ${pad2(r.set.hour)}:${pad2(r.set.minute)}</span> <span class="nw">昼の長さ ${len.hours}時間${len.minutes}分</span>`;
}

// ---- 都市のカード ----
function cardHtml(c) {
  return `<li data-id="${esc(c.id)}">
    <span class="city"><a href="/WorldTime/Location/${esc(c.id)}">${esc(c.name)}</a><span class="cc">${esc(c.country)}</span></span>
    <button type="button" class="wc-del ico ico-close" aria-label="${esc(c.name)}を外す" title="外す"></button>
    <time class="wc-t"></time>
    <span class="wc-d"></span> <span class="wc-a"></span>
    <span class="wc-j"></span>
  </li>`;
}
function renderGrid() {
  grid.innerHTML = list.map((id) => cardHtml(cities.get(id))).join("");
  grid.classList.toggle("is-empty", list.length === 0);
  renderTimes(true);
}
let lastMinute = "";
function renderTimes(force) {
  const inst = nowInstant().add({ minutes: shiftMin });
  renderHere(nowInstant());
  const minuteKey = `${Math.floor(inst.epochMilliseconds / 60000)}|${hours}`;
  if (!force && minuteKey === lastMinute) return;
  lastMinute = minuteKey;
  const jst = inZone(inst, "Asia/Tokyo");
  for (const li of grid.children) {
    const c = cities.get(li.dataset.id);
    const z = inZone(inst, c.tz);
    li.querySelector(".wc-t").textContent = fmtTime(z, false);
    li.querySelector(".wc-d").textContent = fmtDate(z);
    const a = li.querySelector(".wc-a");
    a.textContent = zoneAbbr(z, c.std, c.dst);
    markSeason(a, z);
    const dj = z.offsetNanoseconds - jst.offsetNanoseconds;
    li.querySelector(".wc-j").textContent = dj === 0 ? "日本と同じ" : `日本${dj > 0 ? "+" : "−"}${spanJa(dj)}`;
    const night = isNight(c, z);
    li.classList.toggle("is-night", night);
    li.title = night ? "夜" : "昼";
  }
}

// ---- スライダー ----
function renderShift() {
  const out = $("wc-shift-out");
  $("wc-now").hidden = shiftMin === 0;
  grid.classList.toggle("is-shifted", shiftMin !== 0);
  if (shiftMin === 0) { out.textContent = "現在"; return; }
  const a = Math.abs(shiftMin), h = Math.floor(a / 60), m = a % 60;
  const span = (h ? `${h}時間` : "") + (m ? `${m}分` : "");
  const jst = inZone(nowInstant().add({ minutes: shiftMin }), "Asia/Tokyo");
  out.textContent = `${span}${shiftMin > 0 ? "後" : "前"}(日本 ${fmtDate(jst)} ${fmtTime(jst, false)})`;
}
$("wc-shift").addEventListener("input", (e) => {
  shiftMin = Number(e.target.value) * 15;
  renderShift();
  renderTimes(true);
});
$("wc-now").addEventListener("click", () => {
  shiftMin = 0;
  $("wc-shift").value = "0";
  renderShift();
  renderTimes(true);
});

// ---- 12 / 24 時間 ----
function renderHoursButtons() {
  for (const b of document.querySelectorAll(".wc-seg button")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.hours) === hours));
  }
}
for (const b of document.querySelectorAll(".wc-seg button")) {
  b.addEventListener("click", () => {
    hours = Number(b.dataset.hours);
    localStorage.setItem(KEY_HOURS, String(hours));
    renderHoursButtons();
    renderShift();
    renderTimes(true);
  });
}

// ---- 全画面 ----
const wc = $("wc");
$("wc-full").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (wc.requestFullscreen) wc.requestFullscreen();
});
document.addEventListener("fullscreenchange", () => {
  $("wc-full").textContent = document.fullscreenElement ? "全画面をやめる" : "全画面";
});
if (!wc.requestFullscreen) $("wc-full").hidden = true;

// ---- 追加・削除・共有・元に戻す ----
const msg = (t) => {
  $("wc-msg").textContent = t;
  clearTimeout(msg.timer);
  msg.timer = setTimeout(() => { $("wc-msg").textContent = ""; }, 4000);
};
grid.addEventListener("click", (e) => {
  const b = e.target.closest(".wc-del");
  if (!b) return;
  const id = b.closest("li").dataset.id;
  list = list.filter((x) => x !== id);
  saveList();
  renderGrid();
  msg(`${cities.get(id).name}を外しました。`);
});
const q = $("wc-q"), cand = $("wc-cand");
function renderCand() {
  const s = kata2hira(q.value.trim().toLowerCase());
  if (!s) { cand.innerHTML = ""; return; }
  const hits = [...cities.values()].filter((c) => !list.includes(c.id) && c.key.some((k) => k.includes(s))).slice(0, 12);
  cand.innerHTML = hits.length
    ? hits.map((c) => `<li><button type="button" data-id="${esc(c.id)}">${esc(c.name)} <span class="muted">${esc(c.country)}</span></button></li>`).join("")
    : '<li class="muted">見つかりませんでした。</li>';
}
q.addEventListener("input", renderCand);
cand.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-id]");
  if (!b) return;
  if (list.length >= MAX) { msg(`並べられるのは ${MAX} 都市までです。`); return; }
  list.push(b.dataset.id);
  saveList();
  renderGrid();
  q.value = "";
  cand.innerHTML = "";
  msg(`${cities.get(b.dataset.id).name}を足しました。`);
});
$("wc-share").addEventListener("click", async () => {
  const url = `${location.origin}/?c=${list.map(encodeURIComponent).join(",")}`;
  try {
    await navigator.clipboard.writeText(url);
    msg("リンクをコピーしました。開いた人には同じ都市が並びます。");
  } catch {
    prompt("このリンクをコピーしてください", url);
  }
});
$("wc-reset").addEventListener("click", () => {
  list = [...DEFAULT_IDS];
  localStorage.removeItem(KEY_CITIES);
  renderGrid();
  msg("最初の都市に戻しました。");
});

// ---- 始める ----
await loadCities();
list = readList();
findHere();
renderHereSun();
renderHoursButtons();
renderShift();
renderGrid();
everySecond(() => renderTimes(false));
checkClock($("wc-check"), () => renderTimes(true));
setInterval(() => { renderHereSun(); if (shiftMin) renderShift(); }, 60_000);
