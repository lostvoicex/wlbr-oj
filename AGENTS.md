# AGENTS.md

## 项目概览
少儿编程培训机构 OJ 在线刷题系统（全栈 Next.js 应用）。品牌名「瓦力贝尔成长智学平台」。三角色：
- **学生端**：从班级名单选名字 + 密码登录；题库（单选/多选/判断/编程）刷题、记录、统计；整卷作答（任务/试卷）；答题页面单题作答、编程题浏览器内编辑器 + 判题；AI 助教四层渐进引导悬浮窗。
- **老师端**（独立密码）：班级与学生管理（批量导入）；AI 出题引擎（LLM 生成→自动验证→入库，自定义题型与题量，支持多选题）；AI 结果一键组卷并发布（立即/定时）；题库管理（知识点索引筛选）；课表 CSV 导入→预览纠错→自动定时发布；班级数据统计。
- **家长端**（只读）：学生专属 10 位报告码进入，查看整体进度、知识点掌握、近期作答记录和任务完成情况，不展示其他学生信息。

## 技术栈
- Next.js 16 (App Router) / React 19 / TypeScript 5 / Tailwind CSS 4 / shadcn-ui 风格。
- 数据库：**PostgreSQL**（平台托管 Supabase Postgres，`node-postgres` 异步连接池）。连接信息（`PGDATABASE_URL` / `PG*` 或 `COZE_SUPABASE_*`）通过 `coze_workload_identity` 注入，见 `src/lib/db.ts`（单例 `getStore`）。运行时幂等建表（`CREATE TABLE IF NOT EXISTS`）+ 首次 getStore 播种。连接强制 `ssl:{rejectUnauthorized:false}`、`keepAlive:true`、`connectionTimeoutMillis:8000`。
- **双数据层文件（重要）**：`src/lib/db.ts` 是**本地开发 Mock 实现**（内存、重启即重置，`getStore()` 返回 `MockStore`）；`src/lib/db.ts.pg` 才是**生产 PostgreSQL 实现**（`Pool`/`PGDATABASE_URL`）。二者独立、需手动保持同步：**修改数据层逻辑（学生密码、班级码、学情统计、生成任务等）时，必须同时评估并同步到 `db.ts.pg`**，否则生产不生效；也绝不能用 Mock `db.ts` 覆盖生产 PG 数据层。本地 Mock 的 generation-job 方法（`createGenerationJob/appendJobLog/finishGenerationJob`）目前是不完整的占位实现，AI 出题的真实端到端验证应在生产 PG 环境或补齐 Mock 后进行。
- AI 出题防卡死约定：`src/lib/llm.ts` 的 `chat()` 必须带超时（`AbortSignal.timeout`，默认 120s，可用 `LLM_TIMEOUT_MS` 覆盖），否则上游 hang 会让出题 job 永远 `running`、前端无限转圈；`src/lib/generator.ts` 按题型小批量分批调用（选择/判断每批 5 道、编程每批 1 道）并限制 `maxTokens`，避免单次生成几十道题导致长时间无响应。
- AI 出题健壮性与可观测性（2026-12 修复"一直验证但零入库"）：`chat()` 的 `maxTokens` **固定 8192**（此前按 `count*系数` 动态算，编程单题仅 2048、选择 5 题仅 3500，会截断 JSON 使 `extractJson` 抛"未闭合"、整批重试后零入库）；`chat()` 已兼容上游**强制 SSE**（部分聚合网关忽略 `stream:false` 仍返回 `text/event-stream`），按 `data:` 行累加 `delta.content`、忽略思考链；上游业务错误（`ErrBalanceOverdue` 欠费、模型不存在、限流等，常以 HTTP200+SSE `{"error":...}` 返回）会被识别并以真实原因抛 `LlmError`(billing/other)，不再吞成"无正文"；`generateQuestions()` 对 `billing`/`unavailable` 类不可恢复错误**立即失败不重试**，把真实原因写入 failures 供教师端展示。排查注意：平台托管 LLM 有**账号级免费额度**，连续大 token 测试会耗尽转为 `ErrBalanceOverdue`。
- 判题沙箱：`src/lib/judge.ts`，Node 直接 spawn 独立进程组（setsid 整组回收）、自己计时自己 kill；g++ 编译 C++、python3 运行 Python。超时杀整组判 TLE、非零退出/信号判 RE、编译/语法错误判 CE；各状态返回真实 timeUsedMs。Python 运行前先 `py_compile` 语法预检，SyntaxError 翻译为少儿化中文并保留行号。预留 Docker 判题机替换接口（`judge-docker.ts`）。
- 生产模式：`src/server.ts` 以 `NODE_ENV === 'production'` 判断 dev/prod（不再用 COZE_PROJECT_ENV）；`scripts/start.sh` 启动时强制 `NODE_ENV=production`，避免生产误跑 turbopack dev/HMR 导致周期性崩溃。另有 `src/app/global-error.tsx` 根错误边界兜底。
- LLM：`src/lib/llm.ts` 统一封装，**仅走 OpenAI 兼容接口**（`LLM_BASE_URL/LLM_API_KEY/LLM_MODEL`，已完全去除平台 SDK 依赖，可自托管）。未配置时 `isLLMConfigured()` 返回 false、调用抛 `LlmError("unavailable")`；`probeLLM()` 轻量真实探测（发 ping 请求），`LlmError` 归一化上游错误（kind=billing 欠费402 / unavailable 未配置 / other）；`/api/teacher/llm-status` 返回 available/billingIssue 供老师端红字预警；`/api/tutor` 捕获 LlmError 返回结构化友好文案而非裸 500。`src/lib/forward.ts` 仅保留兼容签名（返回空 headers），不再做任何平台鉴权转发。
- 教案上传：`/api/teacher/lesson-upload` **完全本地解析**（无对象存储/平台 Fetch 依赖）：pdf→`pdf-parse`、docx→`mammoth`、pptx→`jszip` 提取 `<a:t>`、txt/md 直接读；老二进制 `.doc/.ppt` 返回 422 提示另存新格式；20MB 上限、文本截断 8000 字。
- 外部化部署：仓库已含 `Dockerfile`（node24 + build-essential/python3 判题依赖）、`docker-compose.yml`（内置 Postgres）、`.env.example`、`deploy.sh`、`DEPLOY.md`。仅需 `PGDATABASE_URL` + `LLM_*` 环境变量即可脱离平台独立运行，数据全在 Postgres。
- **生产部署目标（用户指定，务必遵守）**：云服务器 **`8.137.161.219`**（阿里云，`walibeier.online` 解析至此，SSH 22 开放）。**以后的部署直接部署到这台云服务器，不走沙箱；沙箱（dev.coze.site）仅用于本地测试**。上线流程：代码 push 到 GitHub → 服务器 `git pull` → 按需改 `.env`（如 `LLM_API_KEY`）→ `bash deploy.sh`（Docker Compose 重建并重启；数据在 Postgres 数据卷，**不动数据卷、不重置库**）。任何代码/AI 出题修改必须部署到该机才对线上生效。部署需要该机 SSH 凭据（向用户获取，勿硬编码进仓库）。

## 目录结构
```
src/lib/           # db / llm / judge / generator / tutor / auth / session / constants / forward / answers / question-types / schedule / teacher-client
src/app/           # 路由与页面（app router）
  page.tsx         # 学生登录
  student/page.tsx # 学生首页（题库/记录/统计）
  question/[id]/page.tsx  # 单题答题（含 AI 助教）
  assignment/[id]/page.tsx # 学生整卷作答（任务/试卷）
  parent/page.tsx  # 家长只读报告（报告码进入）
  teacher/login/page.tsx  # 老师登录
  teacher/page.tsx        # 老师管理控制台（出题/题库/班级/数据/课表）
  api/             # 全部后端接口
src/components/    # markdown / code-editor / ai-tutor / brand / learning-analytics / teacher (assign-block, generated-paper, schedule-import, archive-tab)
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
- `classes`(id,name,teacher_id,code)、`students`(id,class_id,name,password[scrypt 哈希],parent_code[10位报告码])
- `questions`(type[choice|multi|judge|program], language[cpp|python|both], knowledge_point, difficulty 1-5, title, stem, options(JSON), answer, analysis, reference_code, test_cases(JSON), time_limit_ms, memory_limit_mb, submit_count, correct_count, teacher_id, exam_sys, exam_level)
- `assignments`(id,class_id,title,publish_at,deadline,ended,teacher_id) + `assignment_items`(assignment_id,question_id) + `assignment_progress`(assignment_id,student_id,question_id,is_correct)
- `submissions`(student_id, question_id, type, result[AC/WA/TLE/RE/CE/correct/wrong], is_correct)
- `guidance`(student_id, question_id UNIQUE, level 0-3, stuck_rounds, history(JSON))
- `settings`(teacher_password_hash, teacher_secret)
- 多选题(type=multi)：options 为 JSON 数组，answer 为逗号分隔的字母（如 "A,C"），判分时集合完全匹配才算正确。

## 生成初始数据
`getStore()` 首次调用时 seed：老师密码（环境变量 `TEACHER_PASSWORD`，缺省 `oj2026`；登录页小字标注「初始密码：oj2026（登录后请修改）」）；演示班「启蒙一班 · 演示班」(4 名学生：小阳/小宇/小涵/小艺，密码 `123456`)；4 道样例题（单选/判断/编程·Python/编程·C++）。初始化时调用一次 `curl .../api/classes` 即可触发。

## 数据表（public schema）
`classes` / `students` / `questions` / `submissions` / `assignments` / `assignment_items` / `assignment_progress` / `stats` / `tutor_states` / `settings`（含 `teacher_password_hash`、`teacher_secret`）。

## 多选题与自定义题量
- 题型联合：`choice | multi | judge | program`，类型标签定义在 `src/lib/question-types.ts`，常量在 `src/lib/constants.ts`（TYPE_LABELS）。
- 多选答案格式：逗号分隔字母（如 `"A,C"`），判分逻辑在 `src/lib/answers.ts`（`judgeChoiceAnswer`），集合完全匹配才算正确。
- AI 生成：`src/lib/generator.ts` 支持 `multi` 类型，prompt 和结构化输出独立。教师端可自定义各题型题量（choice/multi 0-20，program 0-10，合计 ≤40）。
- 学生作答：单题页和整卷页均使用方形复选框多选，提交后锁定答案并展示所有正确选项。

## AI 组卷与定时发布
- AI 出题完成后，`src/components/teacher/generated-paper.tsx` 展示组卷面板：自动勾选全部新题，可取消勾选，填写试卷名称，选择班级，立即发布或定时发布。
- 后端 `/api/teacher/assignments` POST 支持 `publishAt` 参数（ISO 时间字符串），存入 `assignments.publish_at`。
- 学生端查询任务时按 `publish_at IS NULL OR publish_at <= now()` 过滤，未到发布时间的任务不可见、不可进入。
- 老师端任务列表展示定时发布状态和计划时间。

## 课表 CSV 导入
- `src/lib/schedule.ts`：CSV 解析（班级/发布时间/上课内容/知识点/题量/截止时间），日期解析支持 `YYYY-MM-DD HH:mm` 格式。
- `/api/teacher/schedule-import` POST：`confirm=false` 返回预览（逐行匹配班级、按知识点抽题、错误提示）；`confirm=true` 批量创建定时任务。
- `src/components/teacher/schedule-import.tsx`：上传 CSV → 预览与纠错 → 确认导入三步流程。

## 家长只读报告
- 学生表 `parent_code` 字段（10 位，`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`，无 0/1/O/I），`ensure()` 时自动补齐历史学生。
- `/api/parent/report?code=XXX` GET：返回学生信息、答题统计、14 天每日趋势、知识点掌握、近期 10 条作答记录、已发布任务进度。
- `src/app/parent/page.tsx`：输入报告码 → 只读展示，不涉及登录体系迁移。

## 前端容错约定（P0-2）
所有接口请求统一走 `src/lib/client.ts` 的 `api()`（包裹 try/catch、校验 `r.ok` 与 content-type、非 JSON 安全、`ApiError` 友好文案）；`layout.tsx` 已包全局 `ErrorBoundary`，页面区分「加载失败（FetchError + 重试）」与「空数据」两种状态，接口 500 不得表述为“没有数据”。

## 判题结果状态
`AC / WA / TLE / RE / CE`，其中 CE 附带编译器原始输出；逐字节比对（统一末尾换行）。编程题通过 `/api/question/program` 提交。

## 工程规范提醒
- Node 包管理仅 pnpm；禁止 npm/yarn。
- 严禁在 JSX 渲染中使用 typeof window / Date.now() / Math.random()（用 'use client' + useEffect/useState）。
- 字体资源在 globals.css 顶部 `@import`（Google Fonts 用 CN 域 `fonts.googleapis.cn`），不用 head。
- 修改任何代码前先读 AGENTS.md / DESIGN.md。

## 生产环境操作约束（用户明确要求，每次优化必须遵守）
- **测试/验证一律登录演示账号**：教师端 `demo / oj2026`。
- **不要改动用户已创建的班级和老师账号**：不在已有班级里添加/删除测试学员，不修改/删除老师账号，不重命名/重建用户班级。
- **验证优先只读**：能用 GET 查询验证的就不要写数据；必须写入验证时，在**本地开发环境**（MockStore 内存数据，重启即重置）做，不在生产库产生测试数据。
- 若历史上曾在生产产生过测试数据，只清理自己刚创建的临时数据，且清理后确认不影响用户真实数据。
- 部署只更新代码与重建容器，不动数据卷 / 不重置数据库 / 不改 `.env` 中除必要的模型名外的配置。