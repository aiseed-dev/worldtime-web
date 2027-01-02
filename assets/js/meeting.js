// 会議時間計算: 複数都市の時刻対応表(Temporal でクライアント完結)
import { ready, pad2, wday, offsetString, dstSeason, nowIn, inZone, localToZoned } from "/assets/js/timej.js";

await ready;

const form = document.getElementById("meetingform");
const out = document.getElementById("meetingout");
const DEFAULTS = ["Asia/Tokyo", "America/New_York", "Europe/London", ""];

let cities = []; // [名前, ふりがな, 国名, id] — 検索と同じデータ
const tzOf = new Map(); // id → tz は search.json に無いので locations 由来の meeting.json を使う

async function init() {
  const res = await fetch("/data/meeting.json"); // [[名前, id, tz], ...]
  cities = await res.json();

  const dateInput = document.getElementById("m-date");
  dateInput.value = nowIn("Asia/Tokyo").toPlainDate().toString();
  dateInput.addEventListener("input", render);

  for (const sel of form.querySelectorAll(".m-city")) {
    sel.add(new Option("(選択してください)", ""));
    const def = DEFAULTS[Number(sel.dataset.slot)];
    for (const [name, id, tz] of cities) {
      tzOf.set(id, tz);
      sel.add(new Option(name, id, false, id === def));
    }
  }
  for (const sel of form.querySelectorAll("select")) sel.addEventListener("change", render);
  render();
}

function render() {
  const picked = [...form.querySelectorAll(".m-city")]
    .map((s) => s.value).filter(Boolean);
  if (picked.length < 2) {
    out.innerHTML = '<p class="muted">都市を2つ以上選んでください。</p>';
    return;
  }
  let base;
  try {
    base = localToZoned(Temporal.PlainDate.from(document.getElementById("m-date").value)
      .toPlainDateTime({ hour: 0 }), tzOf.get(picked[0]));
  } catch {
    out.innerHTML = "<p>日付が正しくありません。</p>";
    return;
  }

  const names = new Map(cities.map(([name, id]) => [id, name]));
  let html = '<div class="scroll-x"><table class="wtable meeting"><thead><tr>';
  for (const id of picked) {
    const z = inZone(base.toInstant().add({ hours: 12 }), tzOf.get(id)); // 選んだ日の時差(今日の時差ではなく)
    const season = dstSeason(z);
    html += `<th>${names.get(id)}<br><span class="muted${season ? " is-" + season : ""}">UTC${offsetString(z.offsetNanoseconds)}</span></th>`;
  }
  html += "</tr></thead><tbody>";
  for (let h = 0; h < 24; h++) {
    const i0 = base.toInstant().add({ hours: h });
    const t0 = inZone(i0, tzOf.get(picked[0]));
    html += "<tr>";
    for (const id of picked) {
      const t = inZone(i0, tzOf.get(id));
      const work = t.hour >= 9 && t.hour < 18;
      const dayDiff = Temporal.PlainDate.compare(t.toPlainDate(), t0.toPlainDate());
      const mark = dayDiff > 0 ? " <small>翌日</small>" : dayDiff < 0 ? " <small>前日</small>" : "";
      html += `<td${work ? ' class="working"' : ""}>${pad2(t.hour)}:${pad2(t.minute)}${mark}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody></table></div>";
  html += `<p class="muted">${base.month}月${base.day}日(${wday(base)})の${names.get(picked[0])}の0時から24時間分を表示しています。色付きは業務時間(9時〜18時)です。</p>`;
  out.innerHTML = html;
}

init();
