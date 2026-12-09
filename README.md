# 待办工作台 · 定时推送仓库

GitHub Actions 每天定时扫描 `todos.json`，把临期/逾期未完成事项聚合推送到 Server酱（微信）。

## 文件结构

| 文件 | 作用 |
|---|---|
| `todos.json` | 待办清单快照（推送数据源） |
| `scripts/notify.js` | 扫描、筛选、去重、推送并回写标记（Node 原生，无依赖） |
| `.github/workflows/notify.yml` | 定时任务：UTC 00:50（北京时间 08:50）；支持手动 `workflow_dispatch` 触发 |

## 待办字段

`id, title, level1, level2, created, due, plan, importance, urgency, progress, status, lead, note, notified, subs`

- `status`：`未完成` / `已完成`
- `due`/`plan`：要求完成时间 / 计划完成时间（生效日期取 `plan || due`）
- `lead`：提醒提前期（天）；`left <= lead` 视为临期，`left < 0` 视为逾期
- `notified`：去重标记，格式 `id@YYYY-MM-DD`（北京时间），推送成功后由脚本回写
- `subs`：子事项 `[{ text, done }]`

## 配置 Secret

仓库 → Settings → Secrets and variables → Actions → New repository secret：

- Name: `SERVERCHAN_SENDKEY`
- Value: Server酱 Turbo 的 SendKey

> 不要把 SendKey 写进 `todos.json` 或脚本明文。

## 本地测试

```bash
node scripts/notify.js
```

需先在环境变量设置 `SERVERCHAN_SENDKEY`；脚本读取仓库根目录 `todos.json`，推送成功后回写 `notified`。

## 更新推送快照

纯静态前端不能直接提交本仓库。在工作台页面点「导出」得到最新 JSON，替换仓库根目录 `todos.json` 并提交即可；下次定时扫描按新快照推送。

## 去重逻辑

同一天同一事项只推一次；次日标记自动失效（`notified` 按日期区分）。
