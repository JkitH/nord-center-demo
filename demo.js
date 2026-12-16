/* Nord Center 戰情室 · 展示版的「假伺服器」（demo_build.py 會把這支複製成 demo_site/demo.js）
   頁面本來每 5 秒向 Nord 拿 center／live／now.json、每 30 秒拿 darkbloom-widget.json；
   這裡把 fetch 接走，改由 demo-data.js 的快照（已換成假名字、假金額）回答：
   - 開頁時把快照裡所有時間平移到「現在」，日期標籤一起往後推；
   - 之後每次被問就往前模擬：接單心跳、正在跑的排程、硬體負荷、流量、收入都會自己動；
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
    tip: "This is a demo of the Nord Center war room: the data is fake and updates itself every 5 seconds. Buttons only act on this page and never reach a real machine." }
  : { gen: "模型輸出中", doing: ["模型輸出中", "模型輸出中", "跑工具 execute_code", "跑工具 web_search", "跑工具 read_file", "等工具回應", "API call #N completed"],
    act: "展示版：只在畫面上套用，不會真的改設定", nope: "展示版沒有這個動作", badge: "展示版 · 假資料",
    tip: "這是 Nord Center 戰情室的展示版：資料是假的，畫面每 5 秒自己更新；按鈕只在這頁演，不會連到任何機器。" };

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
const POOL = (D.pool || []).slice();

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
  L.work = L.running.concat(extra); L.stuck = [];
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
  if (C.hist24 && t - lastHist24 >= 300) { const q = C.hist24[C.hist24.length - 1]; if (!q || t - q.t >= 300) { C.hist24.push({ t: Math.round(t), cpu: p.cpu, gpu: hw.gpu, ram: p.ram }); C.hist24.shift(); } lastHist24 = t; }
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
  (C.procs || []).forEach((pr) => (pr.cpu = Math.round(clamp(pr.cpu * rnd(0.75, 1.3), 1, 95))));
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
function step() { const t = now(); simBeats(t); simJobs(t); simCenter(t); }

/* ── 按鈕：只在這頁演 ── */
const HIDE = new Set();
function onPost(path, body) {
  if (path === "dismiss") { if (body.undo) HIDE.delete(body.dk); else HIDE.add(body.dk); return { ok: true }; }
  if (path === "cron-act") {
    const t = now();
    if (body.act === "run") { const ag = (S.hcron.agents || []).find((a) => a.name === body.agent), jb = ag && (ag.jobs || []).find((j) => j.id === body.job);
      if (jb && !L.running.some((j) => j.job_id === jb.id)) L.running.push(startJob(t, [ag.name, jb.name, jb.id, jb.model || "deepseek-v4.1-flash"])); }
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
    case "hcron.json": return json(strip(S.hcron));
    case "hcfg.json": { const a = u.searchParams.get("a"); const v = HCFG[a] || Object.values(HCFG)[0]; return v ? json(Object.assign({}, v, { agent: a })) : json({ ok: false, error: "沒有這個代理" }); }
    default: return realFetch(input, init);
  }
};

/* ── 角落的「展示版」標籤 ── */
addEventListener("DOMContentLoaded", () => {
  const b = document.createElement("div"); b.className = "demo-badge"; b.textContent = TX.badge; b.title = TX.tip;
  const st = document.createElement("style");
  st.textContent = ".demo-badge{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;padding:5px 12px;border-radius:999px;background:rgba(20,22,26,.78);color:#fff;font:600 12px/1.2 -apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;letter-spacing:.04em;pointer-events:none;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}@media (max-width:1079px){.demo-badge{bottom:calc(74px + env(safe-area-inset-bottom))}}";
  document.head.appendChild(st); document.body.appendChild(b);
});
})();
