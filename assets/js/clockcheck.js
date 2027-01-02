// この端末の時計が合っているか(Time.is と同じ考え方、DESIGN.md K38)
// サイトの応答の Date ヘッダー(Cloudflare の時計、1 秒単位)を何回か読む。秒が変わる瞬間を
// 挟むように送る時刻を選んでいくと、ずれが 0.1 秒より細かい幅まで絞れる(往復が短いほど細かい)。
// ずれは 0.1 秒単位で出す(0.1 秒未満は「正確」)。測ったずれで、ページの時刻の表示を正しい時刻に直す。
import { setClockOffset } from "/assets/js/timej.js";

const URL_ = "/favicon.ico"; // Cloudflare のキャッシュから返る小さいファイル(サーバーには届かない)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sample() {
  const l0 = Date.now();
  const res = await fetch(URL_, { method: "HEAD", cache: "no-store" });
  const l1 = Date.now();
  const s = Date.parse(res.headers.get("date") || "");
  if (!Number.isFinite(s)) throw new Error("no date");
  // サーバーが Date を付けた瞬間は送ってから受け取るまでの間。その時のサーバーの時刻は [s, s+1000)
  return { lo: s - l1, hi: s + 1000 - l0, rtt: l1 - l0 };
}

// ずれ(正しい時刻 − 端末の時刻、ミリ秒)と、その幅の半分を返す
export async function measure() {
  let { lo, hi, rtt } = await sample();
  for (let i = 0; i < 12 && hi - lo > Math.max(80, rtt * 1.2); i++) {
    const mid = (lo + hi) / 2;
    // サーバーの秒が変わる瞬間が、往復のちょうど真ん中に来るように送る
    const wait = (((-(Date.now() + rtt / 2 + mid)) % 1000) + 1000) % 1000;
    await sleep(wait);
    const r = await sample();
    rtt = Math.min(rtt, r.rtt);
    const nlo = Math.max(lo, r.lo), nhi = Math.min(hi, r.hi);
    if (nlo <= nhi) { lo = nlo; hi = nhi; } else { ({ lo, hi } = r); } // 食い違ったら測り直し
  }
  return { off: (lo + hi) / 2, err: (hi - lo) / 2 };
}

// el に結果を書く。onChange は表示を直すときに呼ぶ
export async function checkClock(el, onChange) {
  if (!el) return;
  el.hidden = false;
  const run = async () => {
    el.className = "clock-check";
    el.innerHTML = '<span class="cc-main">端末の時計を確かめています…</span>';
    try {
      const { off, err } = await measure();
      setClockOffset(off);
      onChange?.();
      const t = Math.round(Math.abs(off) / 100) / 10; // 0.1 秒単位
      const span = t >= 60 ? `${Math.floor(t / 60)}分${(t % 60).toFixed(1)}秒` : `${t.toFixed(1)}秒`;
      const accuracy = err >= 100 ? `(±${(Math.ceil(err / 100) / 10).toFixed(1)}秒)` : "";
      let text, cls, note = "";
      if (t === 0) {
        text = `端末の時計は正確です(ずれ0.1秒未満)${accuracy}`;
        cls = "is-ok";
      } else {
        text = `端末の時計が ${span}${off < 0 ? "進んで" : "遅れて"}います${accuracy}`;
        if (t >= 1) note = "このページは正しい時刻で表示しています。";
        cls = t < 1 ? "is-ok" : t < 60 ? "is-warn" : "is-bad";
      }
      el.className = `clock-check ${cls}`;
      el.innerHTML = `<span class="cc-main">${text}</span><button type="button" class="clock-again">測り直す</button>`
        + (note ? `<span class="cc-note">${note}</span>` : "");
      el.dataset.err = String(Math.round(err));
    } catch {
      el.className = "clock-check";
      el.innerHTML = '<span class="cc-main">端末の時計を確かめられませんでした</span><button type="button" class="clock-again">測り直す</button>';
    }
    el.querySelector(".clock-again").addEventListener("click", run);
  };
  run();
}
