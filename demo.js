/* Nord Center 戰情室 · 展示版的「假伺服器」（demo_build.py 會把這支複製成 demo_site/demo.js）
   頁面本來每 5 秒向 Nord 拿 center／live／now.json、每 30 秒拿 darkbloom-widget.json；
   這裡把 fetch 接走，改由 demo-data.js 的快照（已換成假名字、假金額）回答：
   - 開頁時把快照裡所有時間平移到「現在」，日期標籤一起往後推；
   - 之後每次被問就往前模擬：接單心跳、正在跑的排程、硬體負荷、流量、收入都會自己動；
   - Sppot 也會自己演：每分鐘巡一次；一打開幾秒就有一支排程沒跑成（變紅），它去查、重跑（或停掉、交給代理）的時候那條線會呼吸、有光點衝過去，修好變暗金；頭幾次接得比較快；
   - 按鈕（移除、手動跑、停止、套用設定）只在頁面上演，不連任何機器。 */
(() => {
"use strict";
const D = window.DEMO; if (!D) return;
const T0 = D.ts, SHIFT = Date.now() / 1000 - T0, TZ = 8 * 3600;      // 快照是台北時間拍的
const WIN0 = T0 - 400 * 86400, WIN1 = T0 + 400 * 86400;
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), two = (n) => String(n).padStart(2, "0");
const now = () => Date.now() / 1000;
const walk = (v, lo, hi, step) => clamp(v + (Math.random() - 0.5) * 2 * step, lo, hi);
const poisson = (lam) => { let n = 0, p = Math.exp(-lam), s = p, u = Math.random(); while (u > s && n < 50) { n++; p *= lam / n; s += p; } return n; };
const WK = "日一二三四五六";
const EN = D.lang === "en";
const TX = EN ? { gen: "Model generating", doing: ["Model generating", "Model generating", "Tool: execute_code", "Tool: web_search", "Tool: read_file", "Waiting on tool", "API call #N completed"],
    act: "Demo: applied on screen only — no real settings were changed", nope: "Not available in the demo", badge: "Demo · fake data",
    tip: "This is a demo of the Nord Center war room: the data is fake and updates itself every 5 seconds. Buttons only act on this page and never reach a real machine.",
    sp: { c: ": ", saw: "Noticed it", good: "Fixed", told: "Reported back", look: "checking why", see: "noticed it, on it now", look1: "Looked up why it failed", ok: "All good", work: "Handling 1 issue", done: "Just fixed", none: "Nothing has gone wrong today",
      day: (n, h) => `Fixed ${n} today, latest ${h}`, alert: "Cron failures 1", err: ["Connection timed out", "The site answered 502", "No reply from the model"], left: (p) => `${p}% left`, brief: "Find out why it failed and fix the cause; don't post twice",
      rerun: { s: "run", up: "Rerunning", x: () => "rerunning it", d: (n) => "Rerunning " + n, step: () => "Reran it once", how: () => "one rerun fixed it" },
      stop: { s: "chk", up: "Fixing", x: () => "stopped the stuck run; watching the next one", d: (n) => "Stopping " + n, step: () => "Stopped this run", how: () => "stopped the stuck run; fine since" },
      card: { s: "fix", up: "Fixing", x: (w) => w + " is on it", d: (n, w) => `Handing ${n} to ${w}`, step: (w) => "Handed to " + w, how: (w) => w + " fixed it" }, up: "Checking", lookD: (n) => "Checking " + n,
      boost: [["Cover images: check the cache first", "on"], ["Inventory watch: every 15 → 30 min", "wait"]] } }
  : { gen: "模型輸出中", doing: ["模型輸出中", "模型輸出中", "跑工具 execute_code", "跑工具 web_search", "跑工具 read_file", "等工具回應", "API call #N completed"],
    act: "展示版：只在畫面上套用，不會真的改設定", nope: "展示版沒有這個動作", badge: "展示版 · 假資料",
    tip: "這是 Nord Center 戰情室的展示版：資料是假的，畫面每 5 秒自己更新；按鈕只在這頁演，不會連到任何機器。",
    sp: { c: "：", saw: "看到了", good: "好了", told: "回報你了", look: "在查原因", see: "看到了，馬上處理", look1: "查了沒跑成的原因", ok: "一切正常", work: "正在處理 1 件", done: "剛處理好", none: "今天還沒出過事",
      day: (n, h) => `今天處理好 ${n} 件，最近 ${h}`, alert: "排程出錯 1", err: ["連線逾時", "網站回 502", "模型沒有回應"], left: (p) => `只剩 ${p}%`, brief: "查為什麼沒跑成，修根因、不要重複發",
      rerun: { s: "run", up: "重跑中", x: () => "正在重跑", d: (n) => "重跑 " + n, step: () => "重跑一次", how: () => "重跑一次就好了" },
      stop: { s: "chk", up: "處理中", x: () => "停掉卡住那次，等下一班", d: (n) => "停掉 " + n, step: () => "停掉這一次", how: () => "停掉卡住那次，後面正常" },
      card: { s: "fix", up: "處理中", x: (w) => w + " 正在處理", d: (n, w) => `把 ${n} 交給 ${w}`, step: (w) => "交給 " + w, how: (w) => w + " 處理好了" }, up: "在查", lookD: (n) => "正在查 " + n,
      boost: [["封面補圖：先查快取", "on"], ["庫存監看：每 15 分改 30 分", "wait"]] } };

/* ── 時間平移：數字時間戳、ISO、各種日期／時刻標籤 ── */
const tpe = (t) => new Date((t + TZ) * 1000);                         // 台北牆上時間（用 UTC 欄位讀）
const loc = (t) => new Date(t * 1000);                                // 看的人的本地時間
const fromTpe = (y, mo, d, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) / 1000 - TZ;
const Y0 = tpe(T0).getUTCFullYear();
const dayIdx = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const DSH = dayIdx(loc(T0 + SHIFT)) - Math.floor(Date.UTC(tpe(T0).getUTCFullYear(), tpe(T0).getUTCMonth(), tpe(T0).getUTCDate()) / 864e5);
const HSH = Math.round(SHIFT / 3600);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const isoLocal = (t, frac) => { const d = loc(t), o = -d.getTimezoneOffset(), sg = o >= 0 ? "+" : "-";
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}${frac ? "." + String(d.getMilliseconds()).padStart(3, "0") + "000" : ""}${sg}${two(Math.floor(Math.abs(o) / 60))}:${two(Math.abs(o) % 60)}`; };
const dayShift = (mo, d) => { const x = new Date(Date.UTC(Y0, mo - 1, d) + DSH * 864e5); return [x.getUTCMonth() + 1, x.getUTCDate(), x.getUTCDay()]; };
function shiftStr(s, key) {
  let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?\+08:00$/))) return isoLocal(fromTpe(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0)) + SHIFT, !!m[7]);
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/))) { const d = loc(fromTpe(+m[1], +m[2], +m[3], +m[4], +m[5]) + SHIFT); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; }
  if ((m = s.match(/^(\d{2})-(\d{2}) (\d{2}):(\d{2})$/))) { const d = loc(fromTpe(Y0, +m[1], +m[2], +m[3], +m[4]) + SHIFT); return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; }
  if ((m = s.match(/^(\d{2})-(\d{2})$/)) && +m[1] <= 12) { const [mo, d] = dayShift(+m[1], +m[2]); return `${two(mo)}-${two(d)}`; }
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})( 週[日一二三四五六])?$/))) { const [mo, d, w] = dayShift(+m[1], +m[2]); return `${mo}/${d}` + (m[3] ? " 週" + WK[w] : ""); }
  if (/^(今天 |Today |本週 |This week )?\d{1,2}\/\d{1,2}(–\d{1,2}\/\d{1,2})?( 週[日一二三四五六])?$/.test(s))     // 「今天 12/16 週三」「本週 12/14–12/20」「11/30–12/6」
    return s.replace(/(\d{1,2})\/(\d{1,2})/g, (x, a, b) => { const [mo, d] = dayShift(+a, +b); return `${mo}/${d}`; }).replace(/週[日一二三四五六]$/, () => "週" + WK[dayShift(+s.match(/(\d{1,2})\/(\d{1,2})/)[1], +s.match(/(\d{1,2})\/(\d{1,2})/)[2])[2]]);
  if ((m = s.match(/^(\d{2}):(\d{2})$/)) && key !== "sched") { const b = tpe(T0), d = loc(fromTpe(b.getUTCFullYear(), b.getUTCMonth() + 1, b.getUTCDate(), +m[1], +m[2]) + SHIFT); return `${two(d.getHours())}:${two(d.getMinutes())}`; }
  if (key === "hours" && /^\d{2}$/.test(s)) return two((((+s + HSH) % 24) + 24) % 24);
  if ((m = s.match(/^(.*) · (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}) (\d{2}):(\d{2})$/))) {
    const d = loc(fromTpe(Y0, MON.indexOf(m[2]) + 1, +m[3], +m[4], +m[5]) + SHIFT); return `${m[1]} · ${MON[d.getMonth()]} ${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`; }
  return s;
}
function shiftAll(x, key) {
  if (Array.isArray(x)) return x.map((v) => shiftAll(v, key));
  if (x && typeof x === "object") { const o = {}; for (const k in x) o[k] = shiftAll(x[k], k); return o; }
  if (typeof x === "number" && x > WIN0 && x < WIN1) return x + SHIFT;
  if (typeof x === "string" && /\d/.test(x)) return shiftStr(x, key);
  return x;
}
const S = {};
["center", "live", "now", "darkbloom-widget", "settings", "hcron"].forEach((k) => (S[k] = shiftAll(D[k])));
const HCFG = shiftAll(D.hcfg || {}), HSCHEMA = D.hschema;
const C = S.center, L = S.live, N = S.now, W = S["darkbloom-widget"];
const POOL = (D.pool || []).slice(), KG = shiftAll(D.kgraph || { at: 0, agents: [], folders: [], nodes: [], e: [], s: [] });

/* ── 排程的倒數：每支照自己的頻率往前走，到點就開跑（球上的刻線、「下一個」都靠它） ── */
const cnt = (x, a, b) => { let n = 0; for (let v = a; v <= b; v++) if (x.split(",").some((q) => { const [r, s] = q.split("/"), [lo, hi] = r === "*" ? [a, b] : r.split("-").map(Number), h = hi === undefined ? (s ? b : lo) : hi; return v >= lo && v <= h && (v - lo) % (+s || 1) === 0; })) n++; return n; };
const every = (s) => { s = String(s || "").toLowerCase().trim(); const m = /^every (\d+)\s*([mhd])/.exec(s); if (m) return m[1] * { m: 60, h: 3600, d: 86400 }[m[2]]; const f = s.split(/\s+/); if (f.length !== 5) return 604800;
  const n = cnt(f[0], 0, 59) * cnt(f[1], 0, 23) || 1, w = f[4] === "*" ? 7 : cnt(f[4], 0, 7) || 1; return (86400 / n) * (7 / Math.min(7, w)); };
const NAME = new Map(POOL.map((p) => [p[2], p])), DUE = [], JOBS = ((C.hermes || {}).agents || []).flatMap((a) => (a.jobs || []).map((j) => ({ a, j, at: j.next ? Date.parse(j.next) / 1000 : 0, per: Math.max(60, every(j.sched)) })));
function simNext(t) {
  JOBS.forEach((x) => { if (!x.at) return; let hit = false; while (x.at <= t) { x.at += x.per; hit = true; } if (hit) { x.j.next = isoLocal(x.at); if (NAME.has(x.j.id) && x.per > 90) DUE.push(NAME.get(x.j.id)); } });
  while (DUE.length > 6) DUE.shift();
  const q = JOBS.filter((x) => x.at).sort((p, r) => p.at - r.at), cr = C.hermes && C.hermes.cron, row = (x) => ({ who: x.a.name, name: (NAME.get(x.j.id) || [0, x.j.name])[1], at: isoLocal(x.at) });
  if (cr) { cr.next = q.slice(0, 4).map(row); (C.hermes.agents || []).forEach((a) => { if (a.cron) a.cron.next = q.filter((x) => x.a === a).slice(0, 3).map(row); }); }
}

/* ── 今天每小時收入：補到現在這個小時（快照只到拍照那一刻） ── */
(function fillHours() {
  if (!Array.isArray(W.hours) || !W.hours.length) return;
  const hr = loc(now()).getHours(), src = W.hours.filter((h) => !h.partial), base = src.length ? src : W.hours;
  const out = [];
  for (let h = 0; h <= hr; h++) {
    const o = W.hours.find((x) => x.h === h) || JSON.parse(JSON.stringify(pick(base)));
    o.h = h; o.partial = h === hr;
    if (h === hr) { const f = loc(now()).getMinutes() / 60 || 0.05; o.usd = +(o.usd * f).toFixed(5); if (o.parts) for (const k in o.parts) o.parts[k] = +(o.parts[k] * f).toFixed(5); }
    out.push(o);
  }
  W.hours = out;
  W.today_usd = +out.reduce((a, h) => a + (h.usd || 0), 0).toFixed(4);
})();

/* ── 模擬：接單心跳（now.json） ── */
const BWIN = (() => { const all = (N.models || []).flatMap((m) => m.beats || []); return all.length ? clamp(N.now - Math.min(...all), 60, 600) : 180; })();
const RATE = {};
(N.models || []).forEach((m) => { RATE[m.model] = Math.max(0.01, (m.n10m || 0) / 600); m._run = m.state === "running"; });
let lastSim = N.now, newBeats = 0, dollars = 0;
const USD_PER_JOB = (W.today_usd && W.today_jobs) ? W.today_usd / W.today_jobs : 0.0012;
function simBeats(t) {
  const dt = clamp(t - lastSim, 0, 120); if (dt <= 0) return;
  let born = 0;
  (N.models || []).forEach((m) => {
    if (!m.warm) return;
    const r = RATE[m.model] * (0.7 + 0.6 * Math.random()), n = poisson(r * dt);
    for (let i = 0; i < n; i++) m.beats.push(+(lastSim + Math.random() * dt).toFixed(2));
    m.beats.sort((a, b) => a - b); m.beats = m.beats.filter((b) => b > t - BWIN);
    m.n1m = m.beats.filter((b) => b > t - 60).length;
    m.n10m = Math.max(m.n1m, Math.round(walk(m.n10m || 0, RATE[m.model] * 400, RATE[m.model] * 800, 4)));
    if (m.beats.length) m.last = m.beats[m.beats.length - 1];
    m._run = Math.random() < clamp(r * 6, 0.15, 0.85);
    m.state = m._run ? "running" : "idle"; m.running = m._run ? 1 : 0; m.waiting = m._run && Math.random() < 0.2 ? 1 : 0;
    m.tps = m._run ? +rnd(90, 190).toFixed(1) : 0;
    born += n;
  });
  newBeats += born; dollars += born * USD_PER_JOB * rnd(0.8, 1.2);
  lastSim = t; N.now = t;
}

/* ── 模擬：正在跑的排程（live.json） ── */
const DOING = TX.doing;
L.running = L.running || []; L.work = L.work || [];
L.running.forEach((j) => (j._len = (j.elapsed || 60) + rnd(120, 600)));
const svcOf = (m) => (/claude/.test(m) ? "claude" : /inkling|press-/.test(m) ? "jaipc" : /local|flash-next|omlx/i.test(m) ? "omlx" : "ollama");
function startJob(t, from) {
  const p = from || pick(POOL); if (!p) return null;
  const busy = new Set(L.running.map((j) => j.job_id)); if (busy.has(p[2]) && !from) return null;
  const model = String(p[3] || "deepseek-v4.1-flash").replace(/:.*$/, "");
  return { agent: p[0], job: p[1], job_id: p[2], kind: "cron", started: t, elapsed: 0, idle: 0, doing: TX.gen, wait: null, model, svc: svcOf(model), out: 0, calls: 0, _len: rnd(90, 720) };
}
let firstFill = true;
function simJobs(t) {
  L.running = L.running.filter((j) => t - j.started < j._len);
  while (DUE.length && L.running.length < 5) { const j = startJob(t, DUE.shift()); if (j && !L.running.some((r) => r.job_id === j.job_id)) { j._len = rnd(35, 200); L.running.push(j); } }   // 到點的先跑
  const want = 2 + (Math.floor(t / 97) % 3);       // 2～4 個同時跑，慢慢換
  while (L.running.length < want) { const j = startJob(t); if (!j) break; if (firstFill) { j.started -= rnd(20, 300); j.calls = Math.floor(rnd(3, 40)); j.out = Math.floor(rnd(800, 9000)); } L.running.push(j); }
  firstFill = false;
  L.running.forEach((j) => {
    j.elapsed = Math.round(t - j.started); j.idle = Math.floor(Math.random() * 12);
    if (Math.random() < 0.7) { j.calls += 1 + Math.floor(Math.random() * 2); j.out += Math.floor(rnd(80, 900)); }
    if (Math.random() < 0.4) j.doing = pick(DOING).replace("#N", "#" + j.calls);
  });
  const extra = L.work.filter((j) => j.kind !== "cron" && !L.running.some((r) => r.job_id === j.job_id));
  extra.forEach((j) => { j.elapsed = Math.round(t - j.started); j.idle = Math.floor(Math.random() * 30); });
  L.work = L.running.concat(extra); L.stuck = []; L.done = (L.done || []).filter((d) => t - d.at < 43200).slice(0, 6); L.jw = L.jw || {};
  L.ts = t;
  const db = L.eng && L.eng.darkbloom;
  if (db) { const n1 = (N.models || []).reduce((a, m) => a + (m.n1m || 0), 0); db.n1m = n1; db.out1m = Math.round(n1 * rnd(90, 130)); db.run = (N.models || []).filter((m) => m._run).length;
    db.tps = db.run ? Math.round(rnd(110, 190)) : 0; db.last = Math.max(...(N.models || []).map((m) => m.last || 0), db.last || 0); }
}

/* ── 模擬：硬體、裝置、引擎、收入（center.json／darkbloom-widget.json） ── */
let lastHist = 0, lastHist24 = 0, lastDev = 0;
function simCenter(t) {
  C.ts = t;
  const hw = C.hw || {}, busy = (N.models || []).filter((m) => m._run).length;
  const H = C.hist || [], last = H[H.length - 1] || { cpu: 0.1, gpu: 0.5, ram: 120, rx: 2e5, tx: 3e5 };
  if (t - lastHist >= 4.5) {
    const g = clamp(walk(last.gpu, 0.25, 0.95, 0.07) * 0.7 + (0.35 + busy * 0.18) * 0.3, 0.15, 0.97);
    H.push({ t: Math.round(t), cpu: +walk(last.cpu, 0.04, 0.35, 0.03).toFixed(3), gpu: +g.toFixed(3), ram: +walk(last.ram, (hw.ram_total || 256) * 0.4, (hw.ram_total || 256) * 0.6, 0.6).toFixed(1),
      rx: Math.round(clamp(last.rx * rnd(0.6, 1.5), 4e4, 2e6)), tx: Math.round(clamp(last.tx * rnd(0.6, 1.5), 4e4, 2e6)) });
    while (H.length > 180) H.shift();
    lastHist = t;
  }
  const p = H[H.length - 1], avg = H.slice(-3).reduce((a, x) => a + x.gpu, 0) / Math.min(3, H.length);
  Object.assign(hw, { cpu: p.cpu, gpu: +avg.toFixed(3), gpu_now: +clamp(p.gpu + rnd(-0.2, 0.2), 0, 1).toFixed(2), ram_used: p.ram, ram_free: +((hw.ram_total || 256) - p.ram).toFixed(1),
    rx: p.rx, tx: p.tx, load: +walk(hw.load || 4, 1.5, 9, 0.4).toFixed(2) });
  if (C.hist24 && t - lastHist24 >= 300) { const q = C.hist24[C.hist24.length - 1]; if (!q || t - q.t >= 300) { C.hist24.push({ t: Math.round(t), cpu: p.cpu, gpu: hw.gpu, ram: p.ram, own: (q && q.own) || undefined }); C.hist24.shift(); } lastHist24 = t; }
  if (C.load) {
    C.load.ts = Math.round(t); C.load.gpu = hw.gpu;
    C.load.db5 = (N.models || []).reduce((a, m) => a + m.beats.filter((b) => b > t - 300).length, 0) || C.load.db5;
    (C.load.items || []).forEach((it) => {
      if (it.k === "gpu") { it.t = it.t.replace(/(顯卡|GPU) \d+%/, (x, a) => a + " " + Math.round(hw.gpu * 100) + "%"); it.d = it.d.replace(/做完 \d+ 單/, "做完 " + C.load.db5 + " 單").replace(/^\d+ jobs done/, C.load.db5 + " jobs done");
        (it.own || []).forEach((o, i) => (o.pct = +clamp(i === 0 ? hw.gpu * rnd(0.75, 0.9) : o.pct * rnd(0.8, 1.2), 0, 1).toFixed(3))); }
      if (it.k === "cpu") it.t = it.t.replace(/(處理器|CPU) \d+%/, (x, a) => a + " " + Math.round(hw.cpu * 100) + "%");
      if (it.k === "mem") it.t = it.t.replace(/剩 \d+ GB/, "剩 " + Math.round(hw.ram_free) + " GB").replace(/\d+ GB free/, Math.round(hw.ram_free) + " GB free");
    });
  }
  if (C.outcome) { C.outcome.ts = Math.round(t); C.outcome.t0 = Math.floor(t / 3600) * 3600 - 23 * 3600; }
  (C.procs || []).forEach((pr) => { pr._b = pr._b || clamp(pr.cpu, 3, 160); pr.cpu = Math.max(1, Math.round(pr._b * rnd(0.85, 1.18))); }); (C.procs || []).sort((a, b) => b.cpu - a.cpu);   // 頁面拿第一名當滿格
  const E = C.engines && C.engines.darkbloom;
  if (E) { (E.models || []).forEach((m) => { const n = (N.models || []).find((x) => x.model === m.name); if (n) { m.state = n.state; m.run = n.running; m.wait = n.waiting; } });
    E.running = (E.models || []).filter((m) => m.state === "running").length; E.tps = E.running ? Math.round(rnd(110, 190)) : 0; E.age = Math.floor(rnd(0, 4)); }
  const dv = C.dev;
  if (dv && t - lastDev >= 9.5) {
    dv.ts = Math.round(t);
    (dv.devs || []).forEach((d) => { if (d.rx != null) d.rx = clamp(d.rx * rnd(0.6, 1.5), 5, 5e4); if (d.tx != null) d.tx = clamp(d.tx * rnd(0.6, 1.5), 5, 5e4); if (d.ms != null) d.ms = +clamp(d.ms * rnd(0.8, 1.25), 0.3, 30).toFixed(1); });
    const jn = dv.jnuc; if (jn && jn.hist) { const q = jn.hist[jn.hist.length - 1]; const n = { t: Math.round(t), cpu: +walk(q.cpu, 0.01, 0.4, 0.02).toFixed(3), ram: +walk(q.ram, 6, 20, 0.2).toFixed(1), temp: Math.round(walk(q.temp, 45, 80, 2)), rx: Math.round(clamp(q.rx * rnd(0.6, 1.5), 2e4, 1e6)), tx: Math.round(clamp(q.tx * rnd(0.6, 1.5), 1e4, 5e5)) };
      jn.hist.push(n); jn.hist.shift(); Object.assign(jn, { cpu: n.cpu, ram_used: n.ram, temp: n.temp, rx: n.rx, tx: n.tx });
      const dk = jn.docker; if (dk && dk.hist) { dk.hist.push({ t: Math.round(t), run: dk.run, cpu: +rnd(4, 30).toFixed(1) }); dk.hist.shift(); dk.cpu = +rnd(3, 9).toFixed(1); (dk.cs || []).forEach((c) => { if (c.s === "running") c.cpu = +clamp(c.cpu * rnd(0.6, 1.5) + rnd(0, 0.02), 0, 40).toFixed(2); }); } }
    const jp = dv.jaipc; if (jp && jp.hist) { const q = jp.hist[jp.hist.length - 1]; const g = Math.random() < 0.3 ? rnd(0.4, 0.98) : rnd(0.01, 0.12); const n = { t: Math.round(t), gpu: +g.toFixed(2), cpu: +walk(q.cpu, 0.02, 0.4, 0.03).toFixed(2), vram: q.vram };
      jp.hist.push(n); jp.hist.shift(); jp.cpu = n.cpu; if (jp.gpu) { jp.gpu.util = n.gpu; jp.gpu.temp = Math.round(clamp(38 + g * 30 + rnd(-2, 2), 35, 80)); jp.gpu.watt = Math.round(14 + g * 160); } }
    lastDev = t;
  }
  if (E && dollars) { E.usd = +((E.usd || 0) + dollars).toFixed(4); E.jobs = (E.jobs || 0) + newBeats; }
}
function simWidget(t) {
  W.gen_ts = Math.round(t); W.as_of_ts = t; const d = loc(t);
  W.as_of = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; W.last_request_at = W.as_of;
  if (newBeats) { W.today_jobs = (W.today_jobs || 0) + newBeats; W.today_usd = +((W.today_usd || 0) + dollars).toFixed(4);
    const cur = (W.hours || []).find((h) => h.partial) || (W.hours || [])[W.hours.length - 1]; if (cur) { cur.usd = +((cur.usd || 0) + dollars).toFixed(5); if (cur.parts) { const ks = Object.keys(cur.parts); if (ks.length) cur.parts[ks[0]] = +(cur.parts[ks[0]] + dollars).toFixed(5); } } }
  (W.beats || []).forEach((b) => { const n = (N.models || []).find((x) => x.model === b.model); if (!n) return; b.state = n.state; b.running = n.running; b.waiting = n.waiting; b.tps = n.tps; b.n10m = n.n10m;
    if (b.bins && b.bins.length) { b._acc = (b._acc || 0); const k = Math.floor(t / 60); if (b._k == null) b._k = k; if (k !== b._k) { b.bins.push(n.beats.filter((x) => x > t - 60).length); b.bins.shift(); b._k = k; } }
    if (n.last) { const x = loc(n.last); b.last_hm = `${two(x.getHours())}:${two(x.getMinutes())}`; } });
  if (W.live && W.live.sys) { const s = W.live.sys; s.gpu_pct = Math.round((C.hw || {}).gpu * 100 || 0); s.free_gb = +((C.hw || {}).ram_free || s.free_gb).toFixed(1); }
  newBeats = 0; dollars = 0;
}

/* ── 模擬：Sppot（now.json 的 desk，形狀跟真的一樣） ── */
const P = TX.sp, bare = (n) => String(n).replace(/ ?[（(].*?[）)]/g, "").trim(), hm = (t) => { const d = loc(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; }, keyOf = (p) => (p[0] + ":" + p[2]).toLowerCase();
const SP = { t: now() - 21, cur: null, next: now() + 4, turn: 0, fixed: [], selfs: [], calm: 0, sum: 0 };
const some = (k) => { const ok = POOL.filter((p) => p[0] !== "Sppot"), big_ = ok.filter((p) => (C.hermes.agents || []).some((a) => a.name === p[0] && (a.jobs || []).length > 5)); return (big_.length ? big_ : ok)[Math.floor(k * (big_.length || ok.length))]; };
const gone = (p, t, e, how) => { const w = P[how]; return { k: `run:${keyOf(p)}:${Math.round(t)}`, j: keyOf(p), n: bare(p[1]), s: "ok", x: w.how(p[0]), t: Math.round(t), e: Math.round(e), tl: [[Math.round(t), P.saw, ""], [Math.round(t + 25), w.step(p[0]), how === "card" ? P.brief : ""], [Math.round(e), P.good, ""], [Math.round(e + 3), P.told, ""]] }; };
if (POOL.length > 6) { const t = now(), d0 = loc(t); d0.setHours(0, 0, 0, 0); const z = Math.min(1, (t - d0 / 1000) * .9 / 14900); [["rerun", 4100, 210], ["card", 9800, 1500], ["stop", 14900, 640]].forEach(([how, a, d], i) => SP.fixed.push(gone(some((i * .29 + .13) % 1), t - a * z, t - (a - d) * z, how))); SP.sum = 3;
  [2600, 7400, 12100].forEach((a, i) => { const p = some((i * .31 + .4) % 1); SP.selfs.push({ k: `run:${keyOf(p)}:${Math.round(t - a * z)}`, j: keyOf(p), n: bare(p[1]), t: Math.round(t - a * z), e: Math.round(t - (a - 300 - i * 120) * z) }); }); }
const LEN = { rerun: [9, 21, 54], stop: [9, 21, 47], card: [9, 21, 62] };   // 幾秒後：開始查（在那之前是紅的）、動手、修好
function failing(c, on, t) {   /* 沒跑成的那支：排程變紅、上面出現提醒；修好就收掉 */
  const cr = C.hermes.cron, a = (C.hermes.agents || []).find((x) => x.name === c.p[0]), b = { who: c.p[0], id: c.p[2], dk: "demo:" + c.p[2], name: c.p[1], n: 1, at: isoLocal(c.t0), st: "error", why: c.err };
  cr.bad = on ? [b] : []; if (a && a.cron) a.cron.bad = on ? [b] : []; const tr = C.atrack || (C.atrack = { on: [], done: [] }); C.alerts = on ? [[P.alert, "warn"]] : [];
  tr.on = on ? [{ k: P.alert, t: P.alert, lv: "warn", since: Math.round(c.t0), n: 1, n0: 0, pts: [] }] : []; if (!on) tr.done = [{ t: P.alert, lv: "warn", since: Math.round(c.t0), end: Math.round(t) }].concat(tr.done || []).slice(0, 12);
}
function simDesk(t) {
  if (t - SP.t >= 60) SP.t += 60 * Math.floor((t - SP.t) / 60);
  let c = SP.cur, doing = null, up = null;
  if (!c && t >= SP.next && POOL.length > 6) { const how = ["rerun", "card", "rerun", "stop"][SP.turn++ % 4]; let p = some(Math.random()); for (let i = 0; i < 9 && L.running.some((r) => r.job_id === p[2]); i++) p = some(Math.random()); c = SP.cur = { p, how, t0: t, err: pick(P.err), st: 0 }; SP.t = t; failing(c, true, t); }
  if (c) {
    const q = t - c.t0, W_ = P[c.how], [a, b, e] = LEN[c.how], n = bare(c.p[1]);
    if (c.st < 1 && q >= a) { c.st = 1; c.t1 = t; SP.t = t; }
    if (c.st < 2 && q >= b) { c.st = 2; c.t2 = t; if (c.how === "stop") L.running = L.running.filter((r) => r.job_id !== c.p[2]); else { const j = startJob(t, c.p); if (j && !L.running.some((r) => r.job_id === j.job_id)) { j._len = e - b; L.running.push(j); } } }
    if (c.st >= 1) doing = c.st === 1 ? { x: P.lookD(n), t: Math.round(c.t1), on: 1 } : { x: W_.d(n, c.p[0]), t: Math.round(c.t2), on: 1 };
    if (q >= e || c.hand) { const f = gone(c.p, c.t0, t, c.how); f.tl[1][0] = Math.round(c.t2 || t); SP.fixed.unshift(f); SP.fixed = SP.fixed.slice(0, 8); SP.sum++; L.done = [{ agent: c.p[0], id: c.p[2], name: c.p[1], st: c.how === "stop" ? "stop" : "ok", at: t, by: c.how === "card" ? "auto" : "rerun" }].concat(L.done || []); delete L.jw[c.p[0] + ":" + c.p[2]]; failing(c, false, t); SP.cur = c = null; doing = null; SP.t = t; SP.calm = t + 45; SP.next = t + (SP.turn < 4 ? rnd(22, 34) : rnd(80, 130)); }
  }
  const open = c ? [{ k: `run:${keyOf(c.p)}:${Math.round(c.t0)}`, j: keyOf(c.p), n: bare(c.p[1]), s: ["see", "look", P[c.how].s][c.st], x: [P.see, P.look, P[c.how].x(c.p[0])][c.st], w: c.st === 2 && c.how === "card" ? c.p[0] : "", t: Math.round(c.t0), tl: [[Math.round(c.t0), P.saw, c.err]].concat(c.st === 2 ? [[Math.round(c.t2), P[c.how].step(c.p[0]), c.how === "card" ? P.brief : ""]] : []) }] : [];
  if (open.length) up = { id: "stk", why: c.st < 2 ? P.up : P[c.how].up, lv: "w", k: open[0].k };
  const F = SP.fixed, nas = (C.dev || {}).nas || {}, low = nas.total ? Math.round((nas.free / nas.total) * 100) : 99, mood = open.length ? "work" : t < SP.calm ? "done" : "ok";
  N.desk = { v: 1, t: Math.round(SP.t), mood, h: mood === "work" ? P.work : mood === "done" ? P.done : P.ok, s: open.length ? open[0].n + P.c + open[0].x : mood === "done" ? F[0].n + P.c + F[0].x : F.length ? P.day(SP.sum, hm(F[0].e)) : P.none,
    n: { done: SP.sum, self: SP.selfs.length, open: open.length, you: 0 }, open, fixed: F, selfs: SP.selfs, up: [up, low < 20 ? { id: "nas", why: P.left(low), lv: "", k: null } : null].filter(Boolean), kpi: ["spend", "local", "earn", "cron"], boost: P.boost.map(([n, s]) => ({ n, s })) };
  if (doing) N.desk.doing = doing;
}
function step() { const t = now(); simNext(t); simBeats(t); simJobs(t); simCenter(t); simDesk(t); }

/* ── 按鈕：只在這頁演 ── */
const HIDE = new Set();
function onPost(path, body) {
  if (path === "dismiss") { if (body.undo) HIDE.delete(body.dk); else HIDE.add(body.dk); return { ok: true }; }
  if (path === "cron-act") {
    const t = now();
    if (body.act === "run") { const ag = (S.hcron.agents || []).find((a) => a.name === body.agent), jb = ag && (ag.jobs || []).find((j) => j.id === body.job);
      if (jb && !L.running.some((j) => j.job_id === jb.id)) L.running.push(startJob(t, [ag.name, jb.name, jb.id, jb.model || "deepseek-v4.1-flash"])); if (SP.cur && SP.cur.p[2] === body.job) { L.jw[body.agent + ":" + body.job] = { st: "run", t }; setTimeout(() => { if (SP.cur) SP.cur.hand = true; }, 15000); } }
    if (body.act === "cancel") L.running = L.running.filter((j) => j.job_id !== body.job);
    return { ok: true };
  }
  if (path === "act") return { ok: true, msg: TX.act };
  return { ok: false, error: TX.nope };
}

/* ── 接走 fetch ── */
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json; charset=utf-8" } });
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k[0] === "_" ? undefined : v)));
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url, u = new URL(url, location.href);
  if (u.origin !== location.origin) return realFetch(input, init);
  const path = u.pathname.split("/").pop(), method = ((init && init.method) || "GET").toUpperCase();
  await new Promise((r) => setTimeout(r, rnd(40, 160)));           // 像真的連線一樣有一點延遲
  if (method === "POST") { let b = {}; try { b = JSON.parse((init && init.body) || "{}"); } catch (e) { /* 空的就算了 */ } return json(onPost(path, b)); }
  switch (path) {
    case "center.json": step(); return json(strip(C));
    case "live.json": step(); return json(strip(L));
    case "now.json": step(); return json(strip(N));
    case "darkbloom-widget.json": step(); simWidget(now()); return json(strip(W));
    case "settings.json": S.settings.ts = now(); return json(strip(S.settings));
    case "hschema.json": return json(HSCHEMA);
    case "kgraph.json": return json(KG);
    case "note.json": return json({}, 404);                          // 筆記內文：展示版沒有，那一塊就不出現
    case "hcron.json": return json(strip(S.hcron));
    case "hcfg.json": { const a = u.searchParams.get("a"); const v = HCFG[a] || Object.values(HCFG)[0]; return v ? json(Object.assign({}, v, { agent: a })) : json({ ok: false, error: "沒有這個代理" }); }
    default: return realFetch(input, init);
  }
};

/* ── 角落的「展示版」標籤 ── */
addEventListener("DOMContentLoaded", () => {
  const b = document.createElement("div"); b.className = "demo-badge"; b.textContent = TX.badge; b.title = TX.tip;
  const st = document.createElement("style");
  st.textContent = "body.arr .demo-badge{opacity:0}.demo-badge{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;padding:5px 12px;border-radius:999px;background:rgba(20,22,26,.78);color:#fff;font:600 12px/1.2 -apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;letter-spacing:.04em;pointer-events:none;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}@media (max-width:1079px){.demo-badge{bottom:calc(74px + env(safe-area-inset-bottom));transition:opacity .2s}body.sh-open .demo-badge{opacity:0}}";
  document.head.appendChild(st); document.body.appendChild(b);
});
})();
