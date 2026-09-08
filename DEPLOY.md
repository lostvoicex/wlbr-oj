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
- `TEACHER_PASSWORD` — 管理员初始密码（缺省 `admin123`；登录后建议改掉）
- `DEPLOY_RUN_PORT` / `PORT` — 服务监听端口（平台会注入 `PORT` 时无需设置）
- `NODE_ENV=production`（Dockerfile 已固定）

> 缺失 `LLM_*`：AI 出题与助教不可用，但登录 / 做题 / 判题 / 题库 / 统计不受影响。
> 缺失 `PGDATABASE_URL`：应用无法启动（所有功能依赖数据库）。

---

## 三、推荐平台与部署命令

### 方案 A：任意支持 Docker 的云服务器（最稳，推荐生产）
```bash
# 1) 构建镜像
docker build -t wlbr-oj .

# 2) 运行（端口按需映射；外部用 N 端口访问 → 容器 3000）
docker run -d --name wlbr-oj --restart unless-stopped -p 80:3000 \
  -e PGDATABASE_URL="postgres://..." \
  -e LLM_BASE_URL="..." -e LLM_API_KEY="..." -e LLM_MODEL="..." \
  -e TEACHER_PASSWORD="强密码" \
  wlbr-oj
```
*r名取 `.coze` 配置无关，服务端读 `DEPLOY_RUN_PORT || PORT || 5000`，容器内 3000 或直接默认 5000 均可，`-p` 把宿主端口映射过去即可。*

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
- [ ] 健康检查：`dockek ps` 显示 healthy

> 首次启动会自动建表并播种：管理员 `admin`、演示教师 `demo`、演示班「启蒙一班 · 演示班」与 4 道样例题，开箱即有数据可看。

---

## 六、常见问题
- **Vercel/Netlify 部署跑不起来**：判题需要子进程和 g++/python3，Serverless 环境不允许。请改用支持 Docker 的常驻平台。
- **AI 功能报「未配置/欠费」**：检查 `LLM_*` 三项；老师端顶部会有醒目的红字预警。
- **数据库连不上**：确认 `PGDATABASE_URL` 可达、SSL 参数正确（`?sslmode=require`）。
- **扩容**：数据库用托管 Postgres（如 Supabase/RDS），判题是进程内 CPU 操作，单机可支撑一个班的量；学生量进一步增大时对无状态前端做多副本横向扩展即可（数据全在 Postgres）。