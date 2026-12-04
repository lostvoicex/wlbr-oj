# WLBR-OJ 机构版项目全景评价报告与开发任务清单（合并版）

> **评价人/编制人**：SeniorProjectManager (关德豪)  
> **日期**：2026-12-04  
> **项目阶段**：种子用户试用期 → 机构商业化推广前夜  
> **评价范围**：产品定位、核心体验、技术架构、数据模型、扩展规划、交付节奏、详细开发任务拆解

---

## 📊 第一部分：核心结论（TL;DR）

| 维度 | 得分 | 核心判词 |
|------|------|----------|
| **产品定位清晰度** | 9/10 | 四端分工明确，周课制场景闭环 |
| **家长报告可用性** | 8.5/10 | 数据→建议转化最强项，缺横向对比/导出 |
| **学生做题体验** | 7/10 | 核心流通，编程反馈粒度不足、键盘流缺失 |
| **教师工作流完整度** | 7.5/10 | 缺「PDF 导入→入库」关键环，备课看板未上线 |
| **内容生态（书籍/项目/题库）** | 4/10 | 架构就绪，**内容为零**，版权策略待定 → **策略调整：平台预置种子内容** |
| **技术架构可维护性** | 8/10 | Next.js 规范、类型完备、组件复用高 |
| **扩展性** | 8.5/10 | 模块边界清晰，易插拔 |
| **商业化就绪度** | 6.5/10 | 缺多租户、计费、权限细粒度、合规台账 |

**综合：7.6/10** —— **已具备种子用户试用条件，距「区域推广」还差 3 个关键缺口：**
1. **教师侧内容入口缺失**（PDF/Word 导入→结构化入库）→ ZhiTi 联动解决
2. **学生侧编程反馈颗粒度不足**（无测试点明细、无部分分）
3. **家长报告缺「横向对比」与「一键导出」**

---

## 🎯 第二部分：四大核心场景深度评价

### 1. 家长端报告——**侧重点精准，交付差最后一公里**

| 亮点 | 缺口 | 修复建议 |
|------|------|----------|
| ✅ 可视化专业（环形/趋势/难度/知识点进度条） | ❌ 无班级/年级横向对比（家长最想知道的） | 加匿名化均值线，零隐私风险 |
| ✅ 薄弱点自动识别 + 针对性建议库（核心亮点） | ❌ 无时间范围切换（本周/本月/本学期） | 加下拉选择器，复用周快照 |
| ✅ 分层建议体系（正确率分档+练习量阈值+编程专项） | ❌ 无 PDF 导出/分享 | 引入 `@react-pdf/renderer` 或服务端 Puppeteer |
| ✅ 多入口查询（报告码/手机号/绑定流程） | ❌ 无干预记录（家长看完「做了什么」无痕迹） | 加「家长备注/行动计划」输入框 |

> **结论**：报告质量已超同类 SaaS 80%，补齐「横向对比+导出」即达商业化交付线。

---

### 2. 学生做题体验——**核心流通，细节粗糙影响留存**

| 痛点（按严重度） | 场景 | 改进杠杆 |
|------------------|------|----------|
| 🔴 编程题无「测试点明细」 | 提交后只显示 AC/WA/TLE，不知离通过差几个用例 | 返回 `testCases: [{passed, expected, actual}]`，前端逐行绿/红 |
| 🔴 无「题目笔记/标注」 | 做题思路、草稿、重点无处记，复习时丢失 | 右侧抽屉式「我的笔记」，支持 Markdown + 手绘板 |
| 🟠 键盘操作不友好 | 选项题无数字键快捷选答；编程题无 `Ctrl+Enter` 提交 | 全键盘流：数字键选项、快捷键运行/提交/切语言 |
| 🟠 无代码模板/片段 | 每次新题重写 `#include <bits/stdc++.h>` | 预置语言模板 + 用户自定义片段 |
| 🟡 无「限时/模考」模式 | 无法训练考试节奏 | 作业/练习可选「限时模式」，倒计时+自动交卷 |
| 🟡 移动端编程体验差 | 手机写代码极其痛苦 | 移动端仅展示题面+选项，编程题引导「电脑端继续」 |
| 🟢 AI 导师仅作答后可用 | 卡住时想问提示只能死磕 | 做题中随时 `@AI` 提问，流式回复、不遮挡题面 |

> **结论**：**编程题「测试点明细」+「键盘流」+「AI 随时问」是提升留存的三大杠杆**。

---

### 3. 学习资源模块——**策略调整：平台预置种子内容，教师零导入负担**

| 现状 | **新策略** | 风险点与对策 |
|------|----------|------------|
| `ResourcesTab` 仅占位，`/api/student/resources` 返回空 | **平台/运营侧预置种子内容**：20+ 本少儿编程书籍 + 50+ 个分步骤项目教程（游戏/爬虫/可视化/小工具/算法），**教师仅「上架、定价、加入周计划」** | 内容模型 v1 需先定稿（T2.2/T2.5 Schema），再造阅读器（T2.1） |
| 无 PDF/EPUB/视频/交互式项目教程的统一阅读器 | `ContentReader` 四模式：**Markdown 书籍、项目教程（Monaco+运行）、PDF 样章、视频**，仅渲染平台预置内容 | 选型：PDF.js/EPUB.js 前端渲染，Monaco 复用现有编辑器 |
| 无项目教程数据模型 | `ProjectTutorial + ProjectStep`：**分步骤、有代码模板、有标准答案、有检查点、有成品预览链接**，学生「照着做 → 能跑通 → 有成就感」 | 难度分级（1-5）、预估工时、分类标签需教研定稿 |
| 无内容采集管道 | **运营/教研一次性/定期脚本采集**：GitHub awesome-* + 开源书籍 + 自制教程 → 规范化 JSON → 版权台账 → 入库脚本，**教师完全不参与** | 版权合规：每条资源建立 license_proof，仅收录 CC0/MIT/Apache/出版社授权免费分发 |

> **核心原则**：**内容由平台预置好**，教师只管「上架、定价、推荐」；学生「积分解锁 → 站内阅读/照做 → 有成就感」。**教师零导入、零制作、零切章节负担**。

**种子内容清单：**
| 类别 | 目标数量 | 典型例子 |
|------|----------|----------|
| **少儿编程书籍** | 20+ 本 | 《Python 少儿趣味编程》《Scratch 3.0 从入门到精通》《算法童话》《蓝桥杯备赛指南》等 |
| **项目教程** | 50+ 个 | **游戏**：贪吃蛇/打飞机/2048（Pygame）<br>**爬虫**：豆瓣 Top250/天气/图片下载器（Requests+BS4）<br>**可视化**：成绩柱状图/天气地图/词云/K线（ECharts/PyECharts）<br>**小工具**：二维码/PDF工具/图片压缩/定时提醒<br>**算法入门**：迷宫寻路/排序可视化/汉诺塔动画 |

每个教程：**5-10 步、有代码模板、有标准答案、有检查点、有成品预览链接、难度 1-5 分级**。

---

### 4. 教师出题与 ZhiTi 联动——**现有能力够用，缺「PDF→入库」关键环**

| 维度 | WLBR-OJ 现有 | ZhiTi (goodboys155/ZhiTi) | 差距与互补 |
|------|--------------|---------------------------|------------|
| 题目来源 | 手工录入 + AI 生成 | **PDF/Word 试卷导入 → 自动切题 → 结构化入库** | 🔴 巨大缺口，这是教师最痛点 |
| AI 出题 | 知识点/教案 → 批量生成 | 多通道模型（出题/验证/审校）+ 提示词工程化 | 🟡 中等 |
| 题型支持 | 单/多/判/编程 | 单/多/判/填空/案例题 + 跨页合并切题 | 🟡 中等 |
| 导出/组卷 | CSV 导出 | Word 试卷导出 + 排版模板 | 🔴 缺失 |
| 部署形态 | Web SaaS | **Tauri 桌面端 + 移动端** | 互补 |

> **嵌入 ZhiTi 的正确打法（已定型）**：
> **✅ 方案 A 唯一可行路径**：ZhiTi（教师本地 Tauri 桌面端）加「导出 WLBR JSON」按钮 → 教师点击导出 `.json` → WLBR Web 端「批量导入预览页」拖入确认入库。
> 
> **现状锚定**：
> - ZhiTi 已在教师端本地跑通（PDF/Word 导入 → 切题 → 结构化 → 本地 SQLite）
> - **不需要** Electron 共存（ZhiTi 本身就是 Tauri）、**不需要** 微服务化（教师离线用、导出上传、云端入库，单向数据流）
> - 核心联动点：**统一题目 Schema v2（T5.1）+ ZhiTi 导出适配器（T5.2）+ WLBR 批量导入预览页（T5.3）**

---

## 🆕 第三部分：新增需求评价与融合度

### 新需求 1：双语言排行榜（签到页集成）
| 评价 | 设计判断 |
|------|----------|
| **场景契合度** | ⭐⭐⭐⭐⭐ 签到页是日活入口，排行榜是「留存钩子」，周课制天然适配「本周榜」 |
| **技术方案** | 物化视图 + 5 分钟刷新 ✅ **正确**；实时聚合 ❌ 不推荐（高频访问拖垮主库） |
| **数据模型** | 新增 `StudentSession` 表记录会话（语言/题数/时长），物化视图按周/语言聚合排名 ✅ 合理 |
| **优先级** | **P0 立即启动**，与积分引擎并行甚至先行（先跑通数据链路） |

### 新需求 2：练习题四大分类体系
| 分类 | 代码 | 来源/内容 | 版权风险 | 建议上线节奏 |
|------|------|-----------|----------|--------------|
| 周作业 | `weekly_assignment` | 教师每周布置 | 无 | **M1** |
| 历年竞赛真题 | `competition_historical` | 蓝桥杯/CSP/NOI/CCC | 低（官网公开） | **M1+1 周** |
| CES 等级考试真题 | `certification_ces` | 中国电子学会官方样题 | **中（需版权台账）** | **M2**，先不卡主干道 |
| 自主练习池 | `self_study` | 专项/知识点/项目配套题 | 无 | **M1** |

> **核心建议**：**拆两期上线**，CES 真题版权合规走法务/教研确认，**别卡住竞赛题与自主练习的上线**。

### Question Schema 扩展字段（已融入任务清单 T5.1）
```prisma
category         String?  // 四大分类之一
subCategory      String?  // "2024级可视化编程二级"
examYear         Int?     // 2024
examLevel        String?  // "二级"
sourceUrl        String?  // 官方题目链接
isOfficial       Boolean  @default(false)
tags             String[] // 知识点标签，推荐/筛选用
```
✅ **字段设计完备**，前置到 M1 第一周只加字段+索引、不加业务逻辑。

---

## ⚖️ 第四部分：任务清单优先级重排建议（精简版 M1）

| 必做（P0，M1 3 周） | 可延后（P1，M2 以后） |
|---------------------|----------------------|
| T1.1 积分引擎核心表+逻辑 | T1.3 积分商城重构 |
| **T1.5 双语言排行榜（物化视图+签到页嵌入）** | T1.4 周期结算全自动（先手工跑脚本） |
| T5.1 Question 扩展字段迁移 | T5.5 CES 真题导入 |
| T2.1 统一阅读器（Markdown/PDF 只读） | T2.3 步骤运行器 |
| T2.2 ProjectTutorial 模型（只存不跑） | T3.1 雷达图 6 维全量 |
| T3.1 知识点掌握度+周排名快照 | T4.1 拖拽看板 |
| T4.5 教师寄语模板 | T4.2/T4.3/T4.4 互动增强 |

**M1 核心交付**：学生能「签到→看榜→得分→解锁→读教程/做项目→周一看报告」，教师能「发周计划+发寄语、上架平台预置内容并定价」，家长能「看报告含能力版块+教师寄语」。

---

## 🔧 第五部分：关键技术决策记录（ADR 最终版）

| ADR | 决策 | 理由 | 状态 |
|-----|------|------|------|
| ADR-001 | 复用判题服务跑项目步骤代码 | 统一维护、双语言支持、现有沙箱成熟 | ✅ 确定 |
| ADR-002 | PDF.js/EPUB.js 前端渲染 | 无服务端压力、支持离线、CDN 友好 | ✅ 确定 |
| ADR-003 | 积分不衰减+周榜单驱动 | 避免挫败感、正向激励 | ✅ 确定 |
| ADR-004 | ZhiTi（桌面端 Tauri）仅做「导出 WLBR JSON」 | 教师本地离线用、单向数据流、零耦合、不改 ZhiTi 核心逻辑 | ✅ 确定（已落地形态锚定） |
| ADR-005 | 现在加 `org_id` 字段+索引+RLS 策略（先不开启） | 表结构稳定、后续开关平滑 | ✅ 确定 |
| ADR-006 | 排行榜用物化视图+定时刷新 | 签到页高频访问，5 分钟延迟可接受 | ✅ 确定 |
| ADR-007 | 练习题四分类体系 + category 字段 | 业务语义清晰、单表索引足够支撑 | ✅ 确定 |
| ADR-008 | CES 真题仅收录官方公开样题 + 版权台账 | 合规底线、避免侵权风险、可追溯 | ✅ 确定 |

---

## 📅 第六部分：里程碑与交付节奏（调整后）

| 里程碑 | 目标 | 核心交付 | 验收方式 |
|--------|------|----------|----------|
| **M1: MVP 闭环** | Week 3 末 | T1.1, **T1.5**, T2.1-2.2(只读), T2.4-T2.5(种子数据入库), T3.1(简), T4.5, **T5.1(仅字段)** | 学生：签到→看榜→解锁项目/书籍→按步骤做项目→看能力雷达；家长：报告含能力+寄语；教师：发周计划+寄语、**上架平台预置内容并定价** |
| **M2: 内容与互动丰富** | Week 6 末 | T1.3-1.4, T2.3-2.5, T3.3-3.4, T4.2-4.4, **T5.1, T5.5**, T5.2-5.3 | 50+ 种子项目上架；书籍导入可用；推荐系统跑通；家长能提工单；教师有热力图/漏斗；**四大题库分类上线（竞赛/自主练习 M2 上线，CES M3）**，ZhiTi「导出 JSON→WLBR 导入」跨端链路跑通 |
| **M3: 生产级就绪** | Week 9 末 | T2.3(全), T5.4, T6.1-6.5 | 多租户隔离生效；通知中心三渠道；对象存储直传；审计+导出合规；E2E 全绿 |

---

## 🗣️ 第七部分：给团队的统一口径（一句话版）

> **「先跑通：签到→看榜→得分→解锁→读教程/做项目→周一看报告」这条主干道；**学习资源 = 平台预置种子内容（20+ 本少儿编程书 + 50+ 个分步骤项目教程），教师仅「上架、定价、加入周计划」，学生「积分解锁 → 站内照做 → 有成就感」；榜单 5 分钟刷新够用，别搞实时；CES 真题版权先不碰，竞赛题先上；ZhiTi（教师桌面端 Tauri）仅加「导出 WLBR JSON」按钮 → Web 端批量导入预览页，单向数据流零耦合；Question 表加字段要趁早，别等业务用到再改。」**

---

## 📋 第八部分：详细开发任务清单（完整版）

### Batch 1：积分体系与解锁引擎（核心基建·MVP 必做）

#### [ ] T1.1 积分规则引擎
**描述**：定义积分来源、上限、衰减规则；建立 `points_ledger` 流水表  
**验收标准**：
- 积分来源：每日签到(+5)、单题作答(+1~5 按难度)、作业完成(+20)、教师手工奖励(±)、周活跃奖励(+50)
- 上限：单日上限 100、单周上限 500、无总上限
- 衰减：MVP 不衰减，仅记周积分榜
- 表结构：`points_ledger(id, student_id, org_id, delta, reason, ref_type, ref_id, balance_after, created_at)`
- 教师端「积分管理」可查流水、手工调账、导出 CSV

**文件新建/修改**：
- `prisma/schema.prisma`（新增模型）
- `src/lib/points-engine.ts`（核心计算逻辑）
- `src/app/api/teacher/points/route.ts`（增删改查）
- `src/app/teacher/points/page.tsx`（管理页）

#### [ ] T1.5 双语言排行榜（签到页集成）
**描述**：签到页展示 Python / C++ 两个独立排行榜，全校区维度，按「使用时长」和「练习题数」双维度排名  
**验收标准**：
- 数据来源：`student_sessions` 表（每次做题记录开始/结束时间、语言、题数）
- 两个 Tab：`Python 榜` / `C++ 榜`，默认按「本周使用时长」降序
- 列：排名、班级、姓名（可配置匿名化）、本周时长、本周题数、总时长、总题数
- 切换维度：时长榜 / 题数榜 / 综合分榜（权重可配）
- 时间范围：本周 / 本月 / 全部，默认本周
- 实时性：每 5 分钟刷新一次物化视图，签到页加载 < 300ms
- 权限：学生仅看自己所在校区榜单；教师/管理员可切换校区/班级筛选
- 导出：教师可导出 CSV 用于表彰

**数据模型扩展**：
```prisma
model StudentSession {
  id            String   @id @default(cuid())
  studentId     String
  orgId         String
  classId       String
  language      String   // "python" | "cpp"
  questionCount Int      @default(0)
  durationSec   Int      @default(0)  // 秒
  startedAt     DateTime
  endedAt       DateTime?
  createdAt     DateTime @default(now())
}

-- 物化视图（每 5 分钟刷新）
-- weekly_language_rank(week_start, language, student_id, class_name, student_name, week_duration, week_questions, total_duration, total_questions, rank_duration, rank_questions)
```

**文件新建/修改**：
- `prisma/schema.prisma`（StudentSession、物化视图迁移脚本）
- `src/lib/leaderboard/calc.ts`（榜单计算逻辑）
- `scripts/refresh-leaderboard.ts`（定时刷新脚本，cron: */5 * * * *）
- `src/app/api/student/leaderboard/route.ts`（GET /api/student/leaderboard?lang=python&period=week&metric=duration）
- `src/components/student/LeaderboardTabs.tsx`（签到页嵌入组件）
- `src/app/student/page.tsx`（RewardsTab/签到区集成 LeaderboardTabs）

#### [ ] T1.2 内容解锁模型
**描述**：`Resource` 表扩展解锁字段；学生端三态交互（锁定/预览/已解锁）  
**验收标准**：
- `Resource` 新增：`unlock_cost`(int, default 0)、`resource_type`(enum: book/project/video/pdf)、`status`(enum: locked/preview/unlocked)、`preview_content`(可选，前 20% 内容)
- 学生端 `ResourcesTab`：未解锁显示「需 200 积分解锁」按钮 → 点击扣积分 → 即时变「阅读」无刷新
- 解锁记录表：`resource_unlocks(id, student_id, resource_id, cost, unlocked_at)`
- 解锁后进度自动记录到 `reading_progress`

**文件新建/修改**：
- `prisma/schema.prisma`
- `src/app/api/student/resources/route.ts`（GET/POST 解锁）
- `src/components/student/ResourcesTab.tsx`（重构三态 UI）
- `src/components/student/ContentReader.tsx`（统一阅读器入口）

#### [ ] T1.3 积分商城重构
**描述**：`gifts` → `catalog_items` 统一商品模型，支持实物/虚拟/内容解锁三类  
**验收标准**：
- `catalog_item` 字段：`type`(physical/virtual/content_unlock)、`resource_id`(关联内容)、`stock`(库存，-1 无限)、`start_at`/`end_at`(限时)、`per_student_limit`
- 教师端「积分商城」CRUD 页，支持上架/下架/排序
- 学生端「积分商城」Tab 复用，兑换后自动触发内容解锁或生成发货单

#### [ ] T1.4 周期结算任务
**描述**：每周一 00:00 自动跑批：周榜单、周报告、下周内容投放、积分快照  
**验收标准**：
- 定时任务：`scripts/weekly-settlement.ts`，可 `npm run weekly:settl` 手动触发
- 执行日志表：`batch_jobs(id, name, status, started_at, finished_at, log, error)`
- 失败告警：钉钉/企微机器人/webhook 可配置
- 幂等：同一周重复执行不重复生成报告

---

### Batch 2：站内内容阅读器与项目教程模型（内容层·MVP 必做）

> **内容策略核心原则**：**平台/运营侧预置好内容**，教师仅「上架、定价、推荐」；学生「积分解锁 → 站内阅读/照做 → 有成就感」。
> - **书籍类**：精选开源/免费授权的少儿编程书籍（如《Python 少儿趣味编程》《Scratch 从入门到精通》等）、编程启蒙绘本、算法童话，**版权合规（CC0/MIT/授权免费分发）**。
> - **项目教程类**：自制「可跑通、有成品、分步骤、有代码模板」的小游戏/爬虫/可视化/小工具教程，**学生照着教程敲代码 → 能跑出成品 → 即时成就感**。
> - **教师零导入负担**：教师端只见「内容库列表」→ 勾选上架本周 → 设置积分价格 → 发布；**无上传/制作/切章节动作**。

#### [ ] T2.1 统一阅读器框架（面向平台预置内容）
**描述**：抽象 `ContentReader`，支持 Markdown/项目教程/视频/PDF 四种模式，**仅渲染平台预置内容**，无教师上传入口  
**验收标准**：
- 统一入口：`<ContentReader resource={resource} onProgress={saveProgress} />`
- 侧边栏目录（可折叠）、阅读进度条、全屏/退出全屏、字号/主题切换
- 进度自动保存：防抖 2s 写入 `reading_progress(student_id, resource_id, position_json, updated_at)`
- **Markdown 书籍模式**：渲染预置 `.md`/`.html` 章节，支持代码高亮、复制按钮、章节跳转
- **项目教程模式**：左侧步骤讲解（Markdown）、右侧 Monaco 编辑器（预置 codeTemplate）、顶部「运行/对照答案/下一步」工具栏
- **PDF 模式**：`pdfjs-dist` 懒加载、分页/搜索/书签，**仅用于平台预置的免费电子书样章**
- **视频模式**：原生 `<video>` + HLS.js，平台预置教学视频

**文件新建/修改**：
- `src/components/student/ContentReader.tsx`（主组件）
- `src/components/student/MarkdownReader.tsx`（书籍阅读模式）
- `src/components/student/ProjectTutorialReader.tsx`（项目教程模式，含 Monaco 编辑器）
- `src/components/student/PDFReader.tsx`
- `src/components/student/VideoReader.tsx`

#### [ ] T2.2 项目教程数据模型（平台预置、教师仅上架定价）
**描述**：定义 `ProjectTutorial` 实体，**由平台/运营侧预置种子数据**，教师端仅「上架/下架、设置积分价格、加入本周计划」  
**验收标准**：
```prisma
model ProjectTutorial {
  id            String   @id @default(cuid())
  orgId         String
  title         String
  description   String   @db.Text
  coverUrl      String?
  difficulty    Int      // 1-5
  estHours      Float
  tags          String[] // ["game", "python", "pygame", "爬虫", "可视化", "小工具"]
  category      String   // "game" | "crawler" | "visualization" | "tool" | "algorithm"
  unlockCost    Int      @default(0)        // 积分解锁价格
  githubSource  String?  // 原始开源仓库链接（MIT/Apache 等）
  license       String   // "MIT" | "Apache-2.0" | "CC0" | "platform-original"
  version       Int      @default(1)
  publishedAt   DateTime?
  status        String   @default("draft")  // draft | published | archived
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  steps         ProjectStep[]
}

model ProjectStep {
  id             String   @id @default(cuid())
  tutorialId     String
  stepNo         Int
  title          String
  markdown       String   @db.Text      // 讲解内容：概念解释 + 操作指引 + 代码讲解
  codeTemplate   String?  @db.Text      // 学生初始代码（含注释、TODO 标记）
  targetCode     String?  @db.Text      // 标准答案（完整可运行代码）
  runnablePreview String?               // 可选：成品在线预览 URL（GitHub Pages / Vercel 静态页）
  hint           String?  @db.Text      // 卡住时的提示
  checkpoints    Json?                  // 自动检查点：[{type, expected, message}]
  order          Int

  tutorial       ProjectTutorial @relation(fields: [tutorialId], references: [id], onDelete: Cascade)
}
```
- **教师端「项目教程上架」**：只读列表 → 勾选上架 → 设置 `unlockCost` → 加入本周计划，**无新建/编辑/导入入口**
- **运营后台「项目教程种子管理」**：独立页面（或脚本导入），支持 JSON 批量导入、预览、发布上线

**文件新建/修改**：
- `prisma/schema.prisma`
- `src/app/teacher/projects/page.tsx`（上架页：只读列表+定价+加入周计划）
- `src/app/admin/projects/page.tsx`（运营后台：种子管理、JSON 导入、预览、发布）
- `src/app/api/admin/projects/route.ts`
- `scripts/import-seed-projects.ts`（运营侧一次性导入种子数据）

#### [ ] T2.3 交互式步骤运行器（简版→全功能，服务于平台预置项目教程）
**描述**：步骤内嵌 Monaco 编辑器 + 运行预览 + 对照答案 + 检查点判定，**学生照着教程敲代码 → 能跑出成品 → 即时成就感**  
**验收标准（简版 MVP）**：
- 步骤页布局：左侧 Markdown 讲解（概念+操作指引）、右侧 Monaco 编辑器（预置 codeTemplate、高亮 TODO）
- 顶部工具栏：「运行」(调用判题服务 `/api/question/program/run`)、 「对照答案」(显示 targetCode diff、绿/红行内对比)、 「下一步」(通过检查点解锁或强制跳过)
- 检查点：`output_contains` / `output_equals` / `no_errors` 三种，前端校验通过才高亮「下一步」
- 代码自动保存到 `step_progress(student_id, step_id, code, passed, updated_at)`，**断点续做**
- **成品预览**：步骤完成后显示 `runnablePreview` 链接，点击新窗口看成品效果（贪吃蛇、爬虫结果页、可视化大屏等）

**验收标准（全功能 后续）**：
- iframe 沙箱预览（pyodide/wasm 运行 Python、可视化项目，**无需后端判题、秒级反馈**）
- 步骤级 AI 导师（基于当前代码上下文提问，「我这里报错了」「这个循环怎么改」）
- 成就徽章：完成教程 → 解锁徽章 → 个人主页展示

**文件新建/修改**：
- `src/components/student/ProjectStepRunner.tsx`
- `src/app/api/student/project-step/run/route.ts`
- `src/app/student/project/[tutorialId]/step/[stepNo]/page.tsx`

#### [ ] T2.4 平台种子内容采集与转换管道（运营侧一次性/定期执行）
**描述**：**运营/教研团队**脚本化从 GitHub/开源社区采集优质少儿编程资源 → 规范化为 `ProjectTutorial`/`Resource` JSON → 审核入库，**教师完全不参与**  
**验收标准**：
- **书籍类来源**：精选开源/免费授权少儿编程书籍（GitHub awesome-kids-programming、出版社授权免费章节、CC0 电子书）
  - 目标：20+ 本，《Python 少儿趣味编程》《Scratch 编程大冒险》《算法童话》等
  - 版权核查：每本建立 `license_proof.md` 记录授权来源/链接
- **项目教程类来源**：自制 + 改编优质开源教程
  - 目标：50+ 个，**分类覆盖**：
    - **游戏类**（贪吃蛇、打飞机、2048、俄罗斯方块、Flappy Bird——Pygame/Pygame Zero）
    - **爬虫类**（豆瓣 Top250 爬取、天气预报抓取、图片批量下载、小说下载器——requests+BeautifulSoup）
    - **可视化类**（考试成绩柱状图、城市天气地图、词云生成、股票 K 线——ECharts/PyECharts/Matplotlib）
    - **小工具类**（二维码生成器、PDF 合并拆分、图片压缩、定时提醒——标准库实战）
    - **算法入门类**（迷宫寻路、排序可视化、汉诺塔动画——可视化算法）
  - 每个教程：**可跑通、有成品、分步骤（5-10 步）、有代码模板、有检查点、有成品预览链接**
- **转换产出**：标准 JSON 文件 → `scripts/import-seed-projects.ts` / `scripts/import-seed-books.ts` 一键入库
- **版权合规台账**：`content-license-register.csv` 记录每条资源来源、协议、授权证明链接

**文件新建/修改**：
- `scripts/fetch-seed-projects.ts`（采集脚本）
- `scripts/normalize-tutorial.ts`（规范化脚本）
- `scripts/import-seed-projects.ts`（入库脚本）
- `scripts/import-seed-books.ts`（书籍入库脚本）
- `seed-projects.json`、`seed-books.json`（提交到仓库，版本化管理）
- `content-license-register.csv`（版权台账）

#### [ ] T2.5 平台预置书籍种子数据入库（运营侧一次性执行）
**描述**：**运营/教研团队**将精选开源/授权少儿编程书籍规范化入库，**教师端无上传入口**，仅在「内容库」看到平台预置书籍并可上架定价  
**验收标准**：
- **书籍数据模型**：
```prisma
model Resource {
  // 现有字段...
  resourceType     String   // "book" | "project" | "video" | "pdf"
  unlockCost       Int      @default(0)
  status           String   @default("published")  // draft | published | archived
  source           String   // "platform-seed" | "teacher-upload" (目前仅 platform-seed)
  license          String   // "MIT" | "Apache-2.0" | "CC0" | "publisher-authorized"
  licenseProofUrl  String?  // 授权证明链接
  
  // 书籍专用
  chapters         BookChapter[]
}

model BookChapter {
  id           String   @id @default(cuid())
  resourceId   String
  chapterNo    Int
  title        String
  content      String   @db.Text   // Markdown/HTML 内容
  order        Int
  resource     Resource @relation(fields: [resourceId], references: [id], onDelete: Cascade)
}
```
- **种子书籍清单（20+ 本）**：
  - 入门类：《Python 少儿趣味编程》《Scratch 3.0 从入门到精通》《儿童编程启蒙绘本》
  - 进阶类：《Python 游戏编程实战》《算法童话：给孩子的算法入门》《用 Python 做酷炫可视化》
  - 竞赛类：《蓝桥杯备赛指南》《CSP-J 算法精讲》《信奥赛入门必刷题》
- **入库脚本**：`scripts/import-seed-books.ts` 读取 `seed-books.json` 批量写入
- **版权台账**：每本记录来源、协议、授权证明链接

**文件新建/修改**：
- `prisma/schema.prisma`（Resource 扩展字段、BookChapter 模型）
- `scripts/import-seed-books.ts`
- `seed-books.json`（运营侧维护，提交仓库）
- `content-license-register.csv`（统一版权台账，含书籍+项目教程）

---

### Batch 3：学生能力画像与自适应推荐（数据层·MVP 必做）

#### [ ] T3.1 多维能力模型
**描述**：设计 `StudentAbility` 周快照宽表，覆盖知识点掌握、编程技能、学习习惯、排名  
**验收标准**：
```prisma
model StudentAbilitySnapshot {
  id                    String   @id @default(cuid())
  studentId             String
  orgId                 String
  weekStart             DateTime // 周一 00:00
  // 知识点掌握度：{ "循环": 78, "数组": 45, ... }
  knowledgeMastery      Json
  // 编程技能维度 0-100
  debugging             Int
  algorithmicThinking   Int
  codeQuality           Int
  toolUsage             Int
  // 学习习惯
  consistencyScore      Int      // 连续打卡天数/7
  avgSessionMinutes     Float
  helpSeekingFreq       Float    // 求助次数/做题数
  // 排名
  weeklyRankPercentile  Float    // 班级/机构百分位
  createdAt             DateTime @default(now())

  @@unique([studentId, weekStart])
}
```
- 计算逻辑：`scripts/calc-ability.ts`，周一结算时跑批
- 历史可回溯、趋势可查

**文件新建/修改**：
- `prisma/schema.prisma`
- `src/lib/ability/calc.ts`
- `scripts/calc-ability.ts`

#### [ ] T3.2 能力雷达图组件
**描述**：复用组件 `AbilityRadar`，学生端/家长报告/教师分析三端同源  
**验收标准**：
- 6 维：知识点综合、调试、算法思维、代码质量、工具使用、学习习惯
- 支持：当前值、上周值（虚线对比）、班级均值（匿名灰线）、目标值（教师设定）
- 响应式：移动端横向滚动、桌面端雷达图
- 颜色主题：品牌色 `#ff7a45` 系

**文件新建/修改**：
- `src/components/charts/AbilityRadar.tsx`（基于 Recharts/Chart.js）
- `src/app/student/ability/page.tsx`
- 家长报告、教师分析页引用

#### [ ] T3.3 自适应内容推荐
**描述**：基于能力弱点 + 解锁进度 + 兴趣标签，周推 3 个最适合项目/章节  
**验收标准**：
- 算法：`推荐分 = 权重1*弱点匹配度 + 权重2*难度适配度 + 权重3*兴趣标签匹配 + 权重4*未解锁惩罚`
- 推荐理由生成：模板化自然语言，「你在『循环』仅 45 分，推荐做『贪吃蛇』第 2 步练习 for 循环」
- 学生端「为你推荐」卡片区，教师端可手工置顶/屏蔽

**文件新建/修改**：
- `src/lib/recommendation/engine.ts`
- `src/app/api/student/recommendations/route.ts`
- `src/components/student/RecommendationCard.tsx`

#### [ ] T3.4 周报告能力版块
**描述**：家长报告新增「能力画像」卡片：雷达图 + 本周变化 + 下周建议重点  
**验收标准**：
- 复用 `AbilityRadar` 组件（服务端渲染 SVG 或客户端水合）
- 变化箭头：📈 +5、📉 -3、➡️ 持平
- 下周建议：自动取最低 2 维度 + 教师可覆盖

**文件新建/修改**：
- `src/app/parent/page.tsx`（ParentReportPage 扩展）
- `src/components/parent/AbilitySection.tsx`

---

### Batch 4：教师工作流与家校互动增强（协作层·可用阶段）

#### [ ] T4.1 周备课看板
**描述**：教师端一页完成「讲解知识点 → 作业 → 投放项目/书籍 → 积分奖励」拖拽排序  
**验收标准**：
- `@dnd-kit` 实现拖拽排序，保存到 `weekly_plan(org_id, week_start, items_json)`
- 项类型：`lecture`(知识点+时长)、`assignment`(题目IDs)、`resource`(书籍/项目ID)、`reward`(积分规则)
- 一键「发布本周」→ 自动：学生端生成任务、资源解锁、积分规则生效、家长端预告推送

**文件新建/修改**：
- `src/app/teacher/weekly-plan/page.tsx`
- `src/components/teacher/WeeklyPlanBoard.tsx`
- `prisma/schema.prisma`（WeeklyPlan 模型）

#### [ ] T4.2 课后即时反馈工具
**描述**：课后教师可发「课堂小结」、给单个学生「鼓励/关注」、一键生成复习作业  
**验收标准**：
- `ClassFeedback` 模型：`type`(summary/encouragement/concern)、`studentId?`(空=全班)、`content`、 `visibleTo`(parents/students/both)
- 教师端「课后反馈」抽屉：富文本 + @学生选择 + 可见范围勾选
- 家长/学生端实时收到通知中心消息，点击跳转详情
- 「一键复习作业」：基于本周知识点自动组 10 道题 → 确认发布

#### [ ] T4.3 家长端「提问/反馈」通道
**描述**：家长在报告页点「想对老师说」→ 工单 → 教师待办 → 回复闭环  
**验收标准**：
- `ParentTicket` 模型：`studentId`、`parentId`、`subject`、`content`、`status`(open/in_progress/resolved/closed)、`teacherReply`、`resolvedAt`
- 家长端：报告页固定「联系老师」按钮 → 弹窗填写 → 提交
- 教师端：侧边栏「家长来信」徽标计数 → 列表 → 回复/关闭
- SLA：24h 未回复自动升级提醒

#### [ ] T4.4 班级/学生对比视图（匿名）
**描述**：教师「学情分析」新增热力图、漏斗、箱线图  
**验收标准**：
- 知识点热力图：行=学生(匿名化 ID)、列=知识点、色=掌握度
- 项目完成率漏斗：每步人数流失
- 积分分布箱线图：识别两极分化
- 可按班级/周筛选，导出 PNG/CSV

#### [ ] T4.5 家长周报「教师寄语」模块
**描述**：报告底部固定「老师的话」富文本，支持模板+个性化变量  
**验收标准**：
- 模板变量：`{name}`、`{week_highlight}`、`{next_week_focus}`、`{encouragement}`
- 教师端：批量预览 → 逐个微调 → 一键发布
- 家长报告：渲染为优雅卡片，支持「收藏/转发」

---

### Batch 5：ZhiTi 联动与题库扩充（生态层·可用阶段）

#### [ ] T5.1 统一题目 Schema v2
**描述**：扩展题目模型兼容 ZhiTi 导出字段 + 练习题分类标签  
**验收标准**：
```prisma
model Question {
  // 现有字段...
  sourceFile       String?
  pageRange        String?
  originalFormat   String? // "pdf" | "word"
  difficultyTags   String[] // ["基础", "考点:循环"]
  cognitiveLevel   String?  // "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create"
  zhitImportedAt   DateTime?
  
  // 新增：练习题分类体系
  category         String?  // "weekly_assignment" | "competition_historical" | "certification_ces" | "self_study" | "project_step"
  subCategory      String?  // 如 certification_ces 下的 "2024级可视化编程二级"、"2023级Python一级"
  examYear         Int?     // 考试年份
  examLevel        String?  // 级别：一级/二级/三级/四级
  sourceUrl        String?  // 官方题目来源链接
  isOfficial       Boolean  @default(false) // 是否为官方真题
  tags             String[] // 知识点标签，用于推荐和筛选
}
```

#### [ ] T5.5 练习题池扩充：四大类别体系
**描述**：建立「周作业 / 历年竞赛真题 / 等级考试真题 / 自主练习」四大题库，学生端统一入口分类练习  
**验收标准**：
- **分类体系**：
  1. `weekly_assignment` 周作业：教师每周布置，有截止时间，计入作业完成率
  2. `competition_historical` 历年竞赛真题：蓝桥杯、CSP-J/S、NOI 省选、CCC 等历年真题，按年份/赛事/难度分组
  3. `certification_ces` 中国电子学会等级考试真题：可视化编程/ Python / C++ 各级别历年真题（需版权合规评估）
  4. `self_study` 自主练习池：教师投放的专项练习、知识点刷题、项目步骤配套题
- 学生端「题目练习」Tab 重构为四大分类入口，每类支持：按年份/赛事/知识点/难度筛选
- 做题记录自动关联分类，能力画像按分类维度统计（如「竞赛真题正确率 68%」）
- 教师端「题库管理」新增分类标签管理、批量打标、官方真题标识

**版权合规策略（CES 真题）**：
- 仅收录**官方公开发布**的样题/真题（中国电子学会官网/公众号已公开 PDF）
- 每题标注 `sourceUrl` 指向官方来源，**不存储完整试卷 PDF**，仅存结构化题目数据
- 标注「仅供机构内部教学练习使用，不得商业分发」
- 建立「版权来源台账」表，定期复核链接有效性

#### [ ] T5.2 ZhiTi 桌面端导出适配器
**描述**：ZhiTi（Tauri 桌面端）新增「导出 WLBR JSON」按钮 + 字段映射逻辑  
**验收标准**：
- 教师在 ZhiTi 本地完成：PDF/Word 导入 → 切题 → 审校 → 结构化入库
- 点击「导出 WLBR JSON」→ 生成 `wlbr-questions.json`，字段完全对应 T5.1 Schema
- 支持按标签/知识点/难度/题型筛选导出
- 导出日志本地可查（含导出时间、题数、文件路径）
- **技术栈**：Rust (Tauri) + 本地 SQLite，无需网络

**文件新建/修改**：
- `zhiti/src-tauri/src/export_wlbr.rs`（导出核心逻辑）
- `zhiti/src/components/ExportDialog.tsx`（导出弹窗 UI）
- `zhiti/schema/question.rs`（确保字段与 WLBR Schema 对齐）

#### [ ] T5.3 WLBR 批量导入预览页
**描述**：WLBR Web 教师端拖入 JSON → 预览去重/冲突/缺测试用例 → 逐条确认入库  
**验收标准**：
- 去重键：`title + type + knowledge_point`（可配置）
- 冲突策略：跳过/覆盖/新建副本
- 缺测试用例题目高亮「需补全」，可内联编辑后入库
- 导入 100 道题 < 2 分钟
- 导入记录可追溯：文件名、导入时间、成功/失败/跳过计数

#### [ ] T5.4 试卷→作业分步转化（跨端流程）
**描述**：教师本地 ZhiTi 处理试卷 → 导出 JSON → WLBR 导入 → 勾选生成「本周作业」  
**验收标准**：
- **完整链路**：ZhiTi 导入 PDF/Word（≤2min）→ 切题审校（教师把控）→ 导出 JSON（≤30s）→ WLBR 拖入导入（≤2min）→ 勾选生成作业（≤1min）→ **端到端 ≤5 分钟**
- 中间态可预览：ZhiTi 切题结果 → WLBR 导入预览 → 作业预览
- 一键发布到本周计划（复用 T4.1 WeeklyPlan）
- **关键约束**：**跨端单向数据流**，ZhiTi 仅导出、WLBR 仅导入，无实时同步、无双向绑定

---

### Batch 6：技术债与基础设施（保障层·好用阶段）

#### [ ] T6.1 多租户/机构隔离
#### [ ] T6.2 通知中心
#### [ ] T6.3 文件对象存储迁移
#### [ ] T6.4 审计日志与数据导出
#### [ ] T6.5 Playwright 回归套件

（详细验收标准见任务清单完整版）

---

## 📝 第九部分：变更日志

| 日期 | 版本 | 变更人 | 说明 |
|------|------|--------|------|
| 2026-12-04 | 1.0 | 关德豪 | 初始版本，基于机构周课制+积分解锁+能力画像+家校互动全景拆解 |
| 2026-12-04 | 1.1 | 关德豪 | 新增 T1.5 双语言排行榜、T5.5 练习题四分类体系、扩展 Question Schema、新增 ADR-006/007/008、调整里程碑 |
| 2026-12-04 | 1.2 | 关德豪 | 确认 ZhiTi 已作为 Tauri 桌面端部署，锁定集成路线、ADR-004 更新、M2 验收明确跨端链路 |
| 2026-12-04 | 1.3 | 关德豪 | **学习资源策略调整**：平台预置种子内容（20+ 本书 + 50+ 个项目教程），教师仅「上架、定价、加入周计划」，学生「积分解锁 → 站内照做 → 有成就感」；T2.1-T2.5 全面重写 |

---

## 📎 附件：关联文档

| 文档 | 路径 |
|------|------|
| 项目 GitHub 仓库 | https://github.com/lostvoicex/wlbr-oj |
| ZhiTi 参考项目 | https://github.com/goodboys155/ZhiTi |

---

> **备注**：本文档为动态文档，融合了评价报告与详细任务清单，随项目进展、范围变更、技术风险发现持续更新。所有评价基于当前代码库（2026-12-04 快照）与需求访谈综合判断，不代表最终交付质量上下界。