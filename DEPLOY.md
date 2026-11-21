# wlbr小助手 · 生产部署指南

面向「大量学生同时使用」的稳定部署方案。本仓库已预制 **Dockerfile**（多阶段、含判题沙箱系统依赖），可直接构建运行。

> ⚠️ **平台约束**：本系统**必须跑在常驻 Node 服务**上（判题沙箱需要 `spawn` 子进程、`g++`、`python3`）。
> ❌ **不能**部署到 Vercel / Netlify / Cloudflare Pages 等无服务器（Serverless）平台。

---

## 一、部署前必知

| 项 | 说明 |
|---|---|
| 运行时 | Node.js 24（Dockerfile 已用 `node:24-slim`） |
| 判题沙箱 | 需要 `g++`(build-essential) + `python3`（Dockerfile 已内置） |
| 包管理器 | 仅 **pnpm**（禁止 npm/yarn） |
| 数据库 | **PostgreSQL**，外部提供（表结构首次启动自动建 + 播种，无需手动建表） |
| 服务端口 | 读 `DEPLOY_RUN_PORT` → `PORT` → `5000`，三选一即可 |
| 无持久化 | 所有数据都在 Postgres；LLM 走 `LLM_*` 环境变量，无平台锁死 |

---

## 二、环境变量清单（部署平台后台配置）

**必需：**
- `PGDATABASE_URL` — Postgres 连接串，例：`postgres://user:pass@host:5432/dbname?sslmode=require`
- `LLM_BASE_URL` — OpenAI 兼容接口地址（AI 出题 / 助教）
- `LLM_API_KEY` — LLM 密钥
- `LLM_MODEL` — 模型名（如 `deepseek-ai/DeepSeek-V4-Flash`）

**可选：**
- `ADMIN_PASSWORD` — 管理员初始密码（缺省 `admin123`；仅首次播种生效，登录后请修改）
- `DEMO_TEACHER_PASSWORD` — 演示教师 demo 的初始密码（缺省 `demo123`）
- `APP_PORT` — 宿主机对外端口（docker compose 方式，缺省 `8080`）
- `DEPLOY_RUN_PORT` / `PORT` — 服务监听端口（平台会注入 `PORT` 时无需设置）
- `NODE_ENV=production`（Dockerfile 已固定）

> 缺失 `LLM_*`：AI 出题与助教不可用，但登录 / 做题 / 判题 / 题库 / 统计不受影响。
> 缺失 `PGDATABASE_URL`：应用无法启动（所有功能依赖数据库）。

---

## 三、推荐平台与部署命令

### 方案 0：一键 Docker Compose（最省事，自带 Postgres，推荐首次部署）
仓库已提供 `docker-compose.yml` + `.env.example` + `deploy.sh`。在一台装了 Docker 的 Linux 服务器上：
```bash
# 1) 配置环境变量（填 LLM_API_KEY 和数据库密码）
cp .env.example .env
vi .env

# 2) 一键构建 + 启动 + 健康探活
bash deploy.sh
# 或手动： docker compose up -d --build
```
完成后访问 `http://<服务器IP>:8080`。数据库数据持久化在 Docker 卷 `oj_pgdata`，重启不丢数据。
> 用外部托管数据库（Supabase/RDS）时：在 `.env` 里填 `PGDATABASE_URL=...`，并把 `docker-compose.yml` 里的 `db` 服务整段注释/删除即可。

### 方案 A：单容器 + 外部数据库（已自备 Postgres）
```bash
# 1) 构建镜像
docker build -t wlbr-oj .

# 2) 运行（-p 宿主端口:容器端口；容器内服务读 PORT，默认 3000）
docker run -d --name wlbr-oj --restart unless-stopped -p 8080:3000 \
  -e PGDATABASE_URL="postgres://user:pass@host:5432/dbname?sslmode=require" \
  -e LLM_BASE_URL="https://api.deepseek.com/v1" \
  -e LLM_API_KEY="sk-xxx" \
  -e LLM_MODEL="deepseek-chat" \
  -e ADMIN_PASSWORD="改成强密码" \
  wlbr-oj
```
*端口说明：服务端读 `DEPLOY_RUN_PORT || PORT || 5000`，Dockerfile 内固定 `PORT=3000`，用 `-p 宿主端口:3000` 映射即可。*

### 方案 B：Railway / Render / Fly.io（托管 Docker）
- 直接把本仓库连到平台，平台检测到 `Dockerfile` 自动构建。
- 在后台填好上述环境变量，`PORT` 平台自动注入。
- Fly.io 默认镜像无 g++/python3，需用本仓库 Dockerfile（已内置）。

---

## 四、GitHub Actions 自动构建推送（可选）

在仓库添加 `.github/workflows/build.yml`，推送到 GitHub 即自动构建 Docker 镜像并推送镜像仓库，供服务器拉取。示例配置已随仓库提供，需在 GitHub Secrets 配置镜像仓库 token（如 Docker Hub 的 `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN`）。

---

## 五、上线后验收清单（每项都应通过）
- [ ] `GET /` 学生登录页可访问
- [ ] `POST /api/admin/login`（admin）→ 200
- [ ] `POST /api/teacher/login`（demo / 或你新建的教师）→ 200
- [ ] `GET /api/classes?code=224722` → 返回演示班与 4 名学生（数据库已播种）
- [ ] 编程题提交 **AC**（验证判题沙箱 g++/python3 可用）
- [ ] 学生做题计分、班级统计、管理员看板数据真实
- [ ] 健康检查：`docker compose ps`（或 `docker ps`）显示 running / healthy

> 首次启动会自动建表并播种：管理员 `admin`、演示教师 `demo`、演示班「启蒙一班 · 演示班」与 4 道样例题，开箱即有数据可看。

---

## 六、常见问题
- **Vercel/Netlify 部署跑不起来**：判题需要子进程和 g++/python3，Serverless 环境不允许。请改用支持 Docker 的常驻平台。
- **AI 功能报「未配置/欠费」**：检查 `LLM_*` 三项；老师端顶部会有醒目的红字预警。
- **数据库连不上**：确认 `PGDATABASE_URL` 可达、SSL 参数正确（`?sslmode=require`）。
- **扩容**：数据库用托管 Postgres（如 Supabase/RDS），判题是进程内 CPU 操作，单机可支撑一个班的量；学生量进一步增大时对无状态前端做多副本横向扩展即可（数据全在 Postgres）。

---

## 七、脱离平台后的自主运维（不依赖任何托管平台）

本仓库代码已**完全自托管**：运行时只依赖「Node 常驻服务 + PostgreSQL + 可选的 OpenAI 兼容 LLM 接口」。
- **无平台 SDK**：AI 出题 / AI 助教 / 教案上传全部基于开源库与标准 HTTP 接口实现，移除了一切平台专用 SDK。
- **教案上传本地解析**：pdf(`pdf-parse`) / docx(`mammoth`) / pptx(`jszip`) / txt / md 均在服务进程内解析，不需要对象存储或外部文档服务。
- **数据全部在 Postgres**：换服务器只需迁数据库 + 重新启动容器。

### 日常维护操作
| 需求 | 操作 |
|---|---|
| 更新代码上线 | `git pull && docker compose up -d --build` |
| 查看运行日志 | `docker compose logs -f app`（或 `docker logs -f oj-app`） |
| 重启服务 | `docker compose restart app` |
| 备份数据库 | `docker exec oj-postgres pg_dump -U oj oj > backup-$(date +%F).sql` |
| 恢复数据库 | `cat backup.sql \| docker exec -i oj-postgres psql -U oj oj` |
| 更换 LLM / 密钥 | 改 `.env` 的 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL`，然后 `docker compose up -d app` |
| 修改初始密码 | 登录后在界面修改；初始密码仅首次播种读取 `.env` |
| 调整判题并发 | 在 `.env` 设 `JUDGE_CONCURRENCY`（默认 2），按 CPU/内存调整 |

### 升级依赖
仅使用 pnpm：`pnpm add <pkg>` / `pnpm update`，禁止 npm/yarn。升级后本地 `pnpm build` 通过再构建镜像上线。

> 建议：生产环境把 Postgres 数据卷（`oj_pgdata`）纳入定期备份；LLM 密钥、数据库密码只放在服务器 `.env`，不要提交进 Git。