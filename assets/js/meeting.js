// 会議時間の計算(DESIGN.md K36): 都市ごとに 24 時間を横一列に並べるタイムライン
// ・いちばん上の都市(基準)の、選んだ日の 0 時から 24 時間を 1 時間ずつの列にする
// ・列を押すと、全員のその時刻を下にまとめて出す(文章でコピーもできる)
// ・業務時間(9〜18 時)は色付き、全員の業務時間に入る列には ✓
// ・都市の並びは localStorage に保存、?c=id,id&d=YYYY-MM-DD で同じ表を開ける
// ・時刻の決まりはサイトの tzdata の表(timej.js、K34)
import {
  ready, pad2, wday, offsetString, zoneAbbr, markSeason, nowIn, nowInstant, inZone, localToZoned,
} from "/assets/js/timej.js";

await ready;

const $ = (id) => document.getElementById(id);
const out = $("meetingout");
const MAX = 10;
const KEY = "tj.mt.cities";
const DEFAULT_IDS = ["Asia/Tokyo", "America/New_York", "Europe/London"];

let cities = null; // id → {id, name, country, tz, std, dst, key}
let list = [];
let sel = null;    // 選んだ列(0〜23)

const kata2hira = (s) =>
  s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[ぁぃぅぇぉっゃゅょゎ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmtHM = (z) => `${z.hour}:${pad2(z.minute)}`;
const fmtMD = (z) => `${z.month}/${z.day}(${wday(z)})`;
const fmtMDJa = (z) => `${z.month}月${z.day}日(${wday(z)})`;

const msg = (t) => {
  $("m-msg").textContent = t;
  clearTimeout(msg.timer);
  msg.timer = setTimeout(() => { $("m-msg").textContent = ""; }, 4000);
};

async function loadCities() {
  const rows = await (await fetch("/data/cities.json")).json();
  cities = new Map(rows.map(([id, name, kana, country, tz, std, dst]) => [id, {
    id, name, country, tz, std, dst,
    key: [kata2hira(name.toLowerCase()), kana, kata2hira(country.toLowerCase()), id.toLowerCase()],
  }]));
}

function readState() {
  const p = new URLSearchParams(location.search);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { /* 使わない */ }
  const ids = p.get("c") ? p.get("c").split(",").map(decodeURIComponent) : (saved || DEFAULT_IDS);
  list = ids.filter((id) => cities.has(id)).slice(0, MAX);
  if (!list.length) list = [...DEFAULT_IDS];
  const d = p.get("d");
  $("m-date").value = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : nowIn(list[0] ? cities.get(list[0]).tz : "Asia/Tokyo").toPlainDate().toString();
}
const save = () => localStorage.setItem(KEY, JSON.stringify(list));

// 基準の都市の、選んだ日の 0 時(Instant)
function baseStart() {
  const c = cities.get(list[0]);
  try {
    return localToZoned(Temporal.PlainDate.from($("m-date").value).toPlainDateTime({ hour: 0 }), c.tz).toInstant();
  } catch {
    return null;
  }
}
const kind = (h) => (h >= 9 && h < 18 ? "mt-work" : (h >= 7 && h < 22 ? "mt-awake" : "mt-night"));

function render(scroll = true) {
  const start = baseStart();
  if (!start) { out.innerHTML = "<p>日付が正しくありません。</p>"; $("m-picked").innerHTML = ""; return; }
  const cols = [...Array(24).keys()].map((h) => start.add({ hours: h }));
  const zs = list.map((id) => cols.map((i) => inZone(i, cities.get(id).tz)));
  const allWork = cols.map((_, h) => zs.every((row) => row[h].hour >= 9 && row[h].hour < 18));
  const now = nowInstant();
  const nowCol = cols.findIndex((i) => Temporal.Instant.compare(now, i) >= 0
    && Temporal.Instant.compare(now, i.add({ hours: 1 })) < 0);
  if (sel == null) sel = nowCol >= 0 ? nowCol : Math.max(0, allWork.indexOf(true));

  let html = '<div class="scroll-x mt-scroll"><table class="mt-table"><thead><tr><th scope="col" class="mt-name">都市</th>';
  for (let h = 0; h < 24; h++) {
    const label = `${zs[0][h].hour}時${allWork[h] ? "、全員の業務時間" : ""}${h === nowCol ? "、今" : ""}`;
    html += `<th scope="col" data-col="${h}"><button type="button" data-col="${h}" aria-label="${label}">${allWork[h] ? "✓" : ""}${h === nowCol ? '<span class="mt-now">今</span>' : ""}</button></th>`;
  }
  html += "</tr></thead><tbody>";
  list.forEach((id, r) => {
    const c = cities.get(id);
    const z0 = zs[r][sel];
    html += `<tr data-id="${esc(id)}"><th scope="row" class="mt-name">
      <span class="mt-city"><a href="/WorldTime/Location/${esc(id)}">${esc(c.name)}</a></span>
      <span class="mt-sub"><span class="mt-abbr">${esc(zoneAbbr(z0, c.std, c.dst))}</span> UTC${offsetString(z0.offsetNanoseconds)}</span>
      <span class="mt-ops">${r > 0 ? `<button type="button" class="mt-top" title="いちばん上(基準)にする" aria-label="${esc(c.name)}を基準にする">基準に</button>` : '<span class="mt-base">基準</span>'}
      <button type="button" class="wc-del ico ico-close" title="外す" aria-label="${esc(c.name)}を外す"></button></span>
    </th>`;
    for (let h = 0; h < 24; h++) {
      const z = zs[r][h];
      const first = h === 0 || zs[r][h - 1].day !== z.day;
      html += `<td data-col="${h}" class="${kind(z.hour)}${first ? " mt-newday" : ""}">`
        + (first ? `<span class="mt-date">${z.month}/${z.day}</span>` : "")
        + `<span class="mt-h">${z.hour}</span>${z.minute ? `<span class="mt-m">:${pad2(z.minute)}</span>` : ""}</td>`;
    }
    html += "</tr>";
  });
  html += "</tbody></table></div>";
  out.innerHTML = html;
  // 略称の季節の色
  list.forEach((id, r) => markSeason(out.querySelector(`tr[data-id="${CSS.escape(id)}"] .mt-abbr`), zs[r][sel]));
  markSel(scroll);
  renderPicked(zs, allWork);
}

function markSel(scroll) {
  for (const el of out.querySelectorAll("[data-col]")) el.classList.toggle("is-sel", Number(el.dataset.col) === sel);
  const th = out.querySelector(`thead th[data-col="${sel}"]`);
  if (scroll && th) {
    const box = out.querySelector(".mt-scroll");
    box.scrollLeft = th.offsetLeft - box.clientWidth / 2 + th.offsetWidth / 2;
  }
}

let pickedText = "";
function renderPicked(zs, allWork) {
  const lines = list.map((id, r) => {
    const c = cities.get(id), z = zs[r][sel];
    return { c, z, abbr: zoneAbbr(z, c.std, c.dst) };
  });
  pickedText = "【会議の時刻】\n" + lines.map(({ c, z, abbr }) => `${c.name} ${fmtMDJa(z)} ${fmtHM(z)}(${abbr})`).join("\n");
  $("m-picked").innerHTML = `<h2 class="ico ico-clock">選んだ時刻${allWork[sel] ? ' <span class="mt-ok">全員の業務時間</span>' : ""}</h2><ul>`
    + lines.map(({ c, z, abbr }) => `<li class="${kind(z.hour)}"><span class="mt-pc">${esc(c.name)}</span> <span class="mt-pt">${fmtHM(z)}</span> <span class="mt-pd">${fmtMD(z)} ${esc(abbr)}</span></li>`).join("")
    + "</ul>";
}

// ---- 操作 ----
out.addEventListener("click", (e) => {
  const del = e.target.closest(".wc-del");
  if (del) {
    if (list.length <= 1) { msg("1 都市は残してください。"); return; }
    const id = del.closest("tr").dataset.id;
    list = list.filter((x) => x !== id);
    save(); render();
    msg(`${cities.get(id).name}を外しました。`);
    return;
  }
  const top = e.target.closest(".mt-top");
  if (top) {
    const id = top.closest("tr").dataset.id;
    list = [id, ...list.filter((x) => x !== id)];
    sel = null;
    save(); render();
    msg(`${cities.get(id).name}を基準にしました。`);
    return;
  }
  if (e.target.closest("a")) return;
  const cell = e.target.closest("[data-col]");
  if (cell) {
    sel = Number(cell.dataset.col);
    render();
  }
});
$("m-date").addEventListener("input", () => { sel = null; render(); });
$("m-today").addEventListener("click", () => {
  $("m-date").value = nowIn(cities.get(list[0]).tz).toPlainDate().toString();
  sel = null; render();
});
const q = $("m-q"), cand = $("m-cand");
q.addEventListener("input", () => {
  const s = kata2hira(q.value.trim().toLowerCase());
  if (!s) { cand.innerHTML = ""; return; }
  const hits = [...cities.values()].filter((c) => !list.includes(c.id) && c.key.some((k) => k.includes(s))).slice(0, 12);
  cand.innerHTML = hits.length
    ? hits.map((c) => `<li><button type="button" data-id="${esc(c.id)}">${esc(c.name)} <span class="muted">${esc(c.country)}</span></button></li>`).join("")
    : '<li class="muted">見つかりませんでした。</li>';
});
cand.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-id]");
  if (!b) return;
  if (list.length >= MAX) { msg(`並べられるのは ${MAX} 都市までです。`); return; }
  list.push(b.dataset.id);
  save(); render();
  q.value = ""; cand.innerHTML = "";
  msg(`${cities.get(b.dataset.id).name}を足しました。`);
});
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); msg(done); } catch { prompt("コピーしてください", text); }
}
$("m-copy").addEventListener("click", () => copy(pickedText, "選んだ時刻を文章でコピーしました。"));
$("m-share").addEventListener("click", () => copy(
  `${location.origin}/WorldTime/Meeting?c=${list.map(encodeURIComponent).join(",")}&d=${$("m-date").value}`,
  "リンクをコピーしました。開いた人には同じ表が出ます。"));
$("m-reset").addEventListener("click", () => {
  list = [...DEFAULT_IDS];
  localStorage.removeItem(KEY);
  sel = null; render();
  msg("最初の都市に戻しました。");
});

await loadCities();
readState();
render();
// 「今」の印を動かす(1 分ごと)
setInterval(() => { if (!document.hidden) render(false); }, 60_000);
