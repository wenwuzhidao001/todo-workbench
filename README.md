# 待办工作台 · Supabase + GitHub Actions

单账号自用待办工作台。前端（GitHub Pages）直连 Supabase 读写待办，多设备实时同步；GitHub Actions 每天定时扫描 Supabase，把临期/逾期未完成事项聚合推送到 Server酱（微信）。

## 文件结构

| 文件 | 作用 |
|---|---|
| `index.html` | 工作台前端，直连 Supabase（publishable key），本机 localStorage 仅作离线兜底 |
| `scripts/notify.js` | 定时扫描 Supabase `todos` 表、筛选临期/逾期、去重、推送并回写 `notified`（Node 原生，无依赖） |
| `.github/workflows/notify.yml` | 定时任务：UTC 00:50（北京时间 08:50）；支持手动 `workflow_dispatch` 触发 |
| `supabase/schema.sql` | Supabase 建表、索引、RLS 与读写策略脚本 |
| `todos.json` | 离线备份快照，不再是推送数据源 |

## 待办字段

`id, title, level1, level2, created, due, plan, importance, urgency, progress, status, lead, note, notified, subs`

- `status`：`未完成` / `已完成`
- `due`/`plan`：要求完成时间 / 计划完成时间（生效日期取 `plan || due`）
- `lead`：提醒提前期（天）；`left <= lead` 视为临期，`left < 0` 视为逾期
- `notified`：去重标记，格式 `id@YYYY-MM-DD`（北京时间），推送成功后由脚本回写
- `subs`：子事项 `[{ text, done }]`

## 仓库 Secret（Settings → Secrets and variables → Actions）

| Name | 说明 |
|---|---|
| `SERVERCHAN_SENDKEY` | Server酱 Turbo 的 SendKey |
| `SUPABASE_URL` | Supabase 项目地址（`https://xxxx.supabase.co`） |
| `SUPABASE_SERVICE_KEY` | Supabase secret key（后台高权限，仅 Actions 用，不进前端） |

> publishable（anon）key 写在 `index.html` 前端，配合 RLS 策略使用；secret key 只存 Secret，不入库、不上前端。

## 本地测试推送脚本

```bash
SUPABASE_URL=... SUPABASE_SERVICE_KEY=... SERVERCHAN_SENDKEY=... node scripts/notify.js
```

脚本从 Supabase 读取待办，命中推送成功后逐条回写 `notified` 去重标记。

## 去重逻辑

同一天同一事项只推一次；次日标记自动失效（`notified` 按日期区分）。

## 多设备说明

前端打开页面即从 Supabase 拉取最新数据；新增、编辑、勾选、子事项进度实时写入 Supabase，各设备看到同一份数据。本机 localStorage 仅在 Supabase 不可达时兜底。
