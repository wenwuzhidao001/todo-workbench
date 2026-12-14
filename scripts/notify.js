// GitHub Actions 定时扫描待办，聚合临期/逾期项推送到 Server酱（微信）。
// 无第三方依赖，Node 18+ 原生运行。
// 数据源：Supabase todos 表；命中推送后回写 notified 去重标记。
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const KEY = process.env.SERVERCHAN_SENDKEY;

// ---------- 北京时间工具 ----------
function todayBJ() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
function daysLeftBJ(dateStr) {
  if (!dateStr) return null;
  const today = new Date(Date.now() + 8 * 3600 * 1000);
  today.setUTCHours(0, 0, 0, 0);
  const d = new Date(dateStr + 'T00:00:00+08:00');
  if (isNaN(d.getTime())) return null;
  return Math.round((d - today) / 86400000);
}
function esc(s) { return String(s == null ? '' : s).replace(/[|*_`\n]/g, ' '); }

// ---------- Supabase 读写（service_role，绕过 RLS） ----------
async function sbGet() {
  const r = await fetch(SB_URL + '/rest/v1/todos?select=*', {
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }
  });
  if (!r.ok) throw new Error('Supabase GET ' + r.status);
  return await r.json();
}
async function sbPatch(id, notified) {
  const r = await fetch(SB_URL + '/rest/v1/todos?id=eq.' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: {
      apikey: SB_KEY,
      Authorization: 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({ notified })
  });
  if (!r.ok) throw new Error('Supabase PATCH ' + r.status);
}

function sendServerChan(key, title, desp) {
  return new Promise((resolve) => {
    const url = `https://sctapi.ftqq.com/${key}.send`;
    const body = new URLSearchParams({ title, desp }).toString();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: ctrl.signal,
    })
      .then((res) => res.text().then((text) => {
        clearTimeout(timer);
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        resolve({ status: res.status, json, ok: !!(json && json.code === 0) });
      }))
      .catch((e) => { clearTimeout(timer); resolve({ ok: false, error: String(e && e.message || e) }); });
  });
}

async function main() {
  const report = { today: todayBJ(), hits: 0, pushed: false, written: 0, push: null, skipped: 0 };
  if (!SB_URL || !SB_KEY) { report.error = 'missing SUPABASE_URL / SUPABASE_SERVICE_KEY secret'; console.log(JSON.stringify(report)); return; }
  if (!KEY) { report.error = 'missing SERVERCHAN_SENDKEY secret'; console.log(JSON.stringify(report)); return; }

  let rows;
  try { rows = await sbGet(); }
  catch (e) { report.error = 'read Supabase failed: ' + String(e && e.message || e); console.log(JSON.stringify(report)); return; }

  const today = todayBJ();
  const hits = [];

  rows.forEach((r) => {
    if (r.status === '已完成') return;
    const effDate = r.plan || r.due || '';
    const left = daysLeftBJ(effDate);
    if (left === null) return;
    const lead = Number(r.lead || 0);
    let kind, label;
    if (left < 0) { kind = 'overdue'; label = `已逾期 ${-left} 天`; }
    else if (left <= lead) { kind = 'due'; label = `剩 ${left} 天（提醒中）`; }
    else return;
    const flag = r.id + '@' + today;
    if (r.notified === flag) { report.skipped += 1; return; }
    hits.push({ r, left, kind, label, flag });
  });

  report.hits = hits.length;
  if (!hits.length) { console.log(JSON.stringify(report)); return; }

  hits.sort((a, b) => (a.kind === 'overdue' ? 0 : 1) - (b.kind === 'overdue' ? 0 : 1) || a.left - b.left);

  const overdueN = hits.filter((h) => h.kind === 'overdue').length;
  const title = `⏰ 待办提醒（${hits.length} 项${overdueN ? `，逾期 ${overdueN}` : ''}）`;
  const lines = hits.map((h, i) => {
    const r = h.r;
    const tag = h.kind === 'overdue' ? '🔴 已逾期' : '🟠 临期';
    const iu = r.importance === '高' && r.urgency === '高' ? ' · ⚠️重要紧急' : '';
    const date = r.due || r.plan || '未排期';
    const note = r.note ? `\n  - 备注：${esc(r.note)}` : '';
    return `${i + 1}. ${tag}${iu} **${esc(r.title)}**\n  - ${esc(r.level1)} · ${esc(r.level2)} ｜ ${h.label} ｜ 截止 ${date} ｜ 重要 ${esc(r.importance)} / 紧急 ${esc(r.urgency)}${note}`;
  });
  const desp = `### 待办到期提醒（${today}）\n\n${lines.join('\n\n')}\n\n> 由 GitHub Actions 自动扫描推送。`;

  const pushRes = await sendServerChan(KEY, title, desp);
  report.push = pushRes;

  if (pushRes.ok) {
    report.pushed = true;
    for (const h of hits) { await sbPatch(h.r.id, h.flag); }
    report.written = hits.length;
  }
  console.log(JSON.stringify(report));
  process.exit(0);
}

main().catch((e) => {
  console.log(JSON.stringify({ error: String(e && e.message || e) }));
  process.exit(0); // 推送脚本失败不中断 workflow
});
