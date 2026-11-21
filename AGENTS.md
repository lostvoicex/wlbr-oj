# AGENTS.md

## 项目概览
少儿编程培训机构 OJ 在线刷题系统（全栈 Next.js 应用）。双角色：
- **学生端**：从班级名单选名字 + 密码登录；题库（单选/判断/编程）刷题、记录、统计；答题页面单题作答、编程题浏览器内编辑器 + 判题；AI 助教四层渐进引导悬浮窗。
- **老师端**（独立密码）：班级与学生管理（批量导入）；AI 出题引擎（LLM 生成→自动验证→入库）；题库管理；班级数据统计。

## 技术栈
- Next.js 16 (App Router) / React 19 / TypeScript 5 / Tailwind CSS 4 / shadcn-ui 风格。
- 数据库：**PostgreSQL**（平台托管 Supabase Postgres，`node-postgres` 异步连接池）。连接信息（`PGDATABASE_URL` / `PG*` 或 `COZE_SUPABASE_*`）通过 `coze_workload_identity` 注入，见 `src/lib/db.ts`（单例 `getStore`）。运行时幂等建表（`CREATE TABLE IF NOT EXISTS`）+ 首次 getStore 播种。连接强制 `ssl:{rejectUnauthorized:false}`、`keepAlive:true`、`connectionTimeoutMillis:8000`。
- 判题沙箱：`src/lib/judge.ts`，Node 直接 spawn 独立进程组（setsid 整组回收）、自己计时自己 kill；g++ 编译 C++、python3 运行 Python。超时杀整组判 TLE、非零退出/信号判 RE、编译/语法错误判 CE；各状态返回真实 timeUsedMs。Python 运行前先 `py_compile` 语法预检，SyntaxError 翻译为少儿化中文并保留行号。预留 Docker 判题机替换接口（`judge-docker.ts`）。
- 生产模式：`src/server.ts` 以 `NODE_ENV === 'production'` 判断 dev/prod（不再用 COZE_PROJECT_ENV）；`scripts/start.sh` 启动时强制 `NODE_ENV=production`，避免生产误跑 turbopack dev/HMR 导致周期性崩溃。另有 `src/app/global-error.tsx` 根错误边界兜底。
- LLM：`src/lib/llm.ts` 统一封装，**仅走 OpenAI 兼容接口**（`LLM_BASE_URL/LLM_API_KEY/LLM_MODEL`，已完全去除平台 SDK 依赖，可自托管）。未配置时 `isLLMConfigured()` 返回 false、调用抛 `LlmError("unavailable")`；`probeLLM()` 轻量真实探测（发 ping 请求），`LlmError` 归一化上游错误（kind=billing 欠费402 / unavailable 未配置 / other）；`/api/teacher/llm-status` 返回 available/billingIssue 供老师端红字预警；`/api/tutor` 捕获 LlmError 返回结构化友好文案而非裸 500。`src/lib/forward.ts` 仅保留兼容签名（返回空 headers），不再做任何平台鉴权转发。
- 教案上传：`/api/teacher/lesson-upload` **完全本地解析**（无对象存储/平台 Fetch 依赖）：pdf→`pdf-parse`、docx→`mammoth`、pptx→`jszip` 提取 `<a:t>`、txt/md 直接读；老二进制 `.doc/.ppt` 返回 422 提示另存新格式；20MB 上限、文本截断 8000 字。
- 外部化部署：仓库已含 `Dockerfile`（node24 + build-essential/python3 判题依赖）、`docker-compose.yml`（内置 Postgres）、`.env.example`、`deploy.sh`、`DEPLOY.md`。仅需 `PGDATABASE_URL` + `LLM_*` 环境变量即可脱离平台独立运行，数据全在 Postgres。

## 目录结构
```
src/lib/           # db / llm / judge / generator / tutor / auth / session / constants / forward
src/app/           # 路由与页面（app router）
  page.tsx         # 学生登录
  student/page.tsx # 学生首页（题库/记录/统计）
  question/[id]/page.tsx  # 单题答题（含 AI 助教）
  teacher/login/page.tsx  # 老师登录
  teacher/page.tsx        # 老师管理控制台
  api/             # 全部后端接口
src/components/    # markdown / code-editor / ai-tutor
src/hooks/         # use-student（学生会话）
src/lib/client.ts  # 前端统一 API 封装（try/catch、ok、content-type、非 JSON 安全）
src/components/error-boundary.tsx  # 全局错误边界 + FetchError 重试块
```

## 构建 / 测试 / 运行命令
- 安装：`pnpm install`（**仅允许 pnpm**）
- 开发：`pnpm dev`（端口读 `DEPLOY_RUN_PORT` / 5000，src/server.ts）
- 静态检查：`pnpm ts-check`、`pnpm lint --quiet`
- 接口验证：通过 `test_run` 对 `localhost:5000/api/*` 冒烟测试。LLM 相关（出题/助教）调用耗时 >10s，不适合在 test_run 的 10s 上限内测，需单独手动验证。

## 关键数据模型（表）
- `classes`(id,name)、`students`(id,class_id,name,password[scrypt 哈希])
- `questions`(type[choice|judge|program], language[cpp|python|both], knowledge_point, difficulty 1-5, title, stem, options(JSON), answer, analysis, reference_code, test_cases(JSON), time_limit_ms, memory_limit_mb, submit_count, correct_count)
- `records`(student_id, question_id, submitted, result[AC/WA/TLE/RE/CE/correct/wrong], is_correct)
- `guidance`(student_id, question_id UNIQUE, level 0-3, stuck_rounds, history(JSON))
- `settings`(teacher_password_hash, teacher_secret)

## 生成初始数据
`getStore()` 首次调用时 seed：老师密码（环境变量 `TEACHER_PASSWORD`，缺省 `oj2026`；登录页小字标注「初始密码：oj2026（登录后请修改）」）；演示班「启蒙一班 · 演示班」(4 名学生：小阳/小宇/小涵/小艺，密码 `123456`)；4 道样例题（单选/判断/编程·Python/编程·C++）。初始化时调用一次 `curl .../api/classes` 即可触发。

## 数据表（public schema）
`classes` / `students` / `questions` / `submissions` / `stats` / `tutor_states` / `settings`（含 `teacher_password_hash`、`teacher_secret`）。

## 前端容错约定（P0-2）
所有接口请求统一走 `src/lib/client.ts` 的 `api()`（包裹 try/catch、校验 `r.ok` 与 content-type、非 JSON 安全、`ApiError` 友好文案）；`layout.tsx` 已包全局 `ErrorBoundary`，页面区分「加载失败（FetchError + 重试）」与「空数据」两种状态，接口 500 不得表述为“没有数据”。

## 判题结果状态
`AC / WA / TLE / RE / CE`，其中 CE 附带编译器原始输出；逐字节比对（统一末尾换行）。编程题通过 `/api/question/program` 提交。

## 工程规范提醒
- Node 包管理仅 pnpm；禁止 npm/yarn。
- 严禁在 JSX 渲染中使用 typeof window / Date.now() / Math.random()（用 'use client' + useEffect/useState）。
- 字体资源在 globals.css 顶部 `@import`（Google Fonts 用 CN 域 `fonts.googleapis.cn`），不用 head。
- 修改任何代码前先读 AGENTS.md / DESIGN.md。