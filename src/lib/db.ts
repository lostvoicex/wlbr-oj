import { Pool } from "pg";
import { execFileSync } from "child_process";
import crypto from "crypto";
import { CONTEST_SYSTEMS_SQL } from "./course";

/**
 * 知识点命名归一化 SQL 片段：去除空白与常见分隔符（空格/斜杠/顿号/连字符），
 * 使"输入/输出""输入 输出""输入、输出"等归为同一知识点，避免统计被拆分失真。
 * 直接内联进 SQL，配合 $n 参数传入归一化后的等值比较值。
 */
export function kpNorm(col: string): string {
  return `COALESCE(NULLIF(regexp_replace(trim(${col}), '[\\s/／、\\-]+', '', 'g'), ''), '未标注')`;
}

/** 与 kpNorm 等价的 JS 侧归一化，用于把用户/前端传来的知识点名归一到同一形式。 */
export function kpNormJs(s: string): string {
  const t = String(s ?? "").trim().replace(/[\s/／、\-]+/g, "");
  return t || "未标注";
}

/* ========================================================================== *
 *  数据层说明
 *  本模块已从 SQLite 迁移到平台托管 Postgres（Supabase）。
 *  连接信息由平台注入：优先读 PGDATABASE_URL / PG* 环境变量；
 *  若运行容器未注入，则通过 workload identity (coze_workload_identity) 拉取项目环境变量。
 *  表结构在首次 getStore() 时幂等初始化(migrate)并写入种子数据(seed)，
 *  因此 dev 预览与生产两套环境都能自动建表。
 * ========================================================================== */

/* ------------------------- 环境 / 连接 ------------------------- */
let _pgEnv: Record<string, string> | null = null;
function resolveEnv(): Record<string, string> {
  if (_pgEnv) return _pgEnv;
  if (process.env.PGDATABASE_URL || process.env.PGHOST) {
    _pgEnv = process.env as unknown as Record<string, string>;
    return _pgEnv!;
  }
  try {
    const script = [
      "from coze_workload_identity import Client",
      "c=Client()",
      "for v in c.get_project_env_vars():",
      "    print(v.key+'\\t'+v.value)",
      "c.close()",
    ].join("\n");
    const out = execFileSync("python3", ["-c", script], {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    const env: Record<string, string> = {};
    for (const line of out.split("\n")) {
      const i = line.indexOf("\t");
      if (i > 0) env[line.slice(0, i)] = line.slice(i + 1);
    }
    // 合并进 process.env，供后续统一使用
    _pgEnv = env;
  } catch {
    _pgEnv = {};
  }
  return _pgEnv!;
}

/** 依据连接目标与 sslmode 决定是否启用 SSL：容器内网/本地库默认关闭，托管库默认开启。 */
function resolveSsl(host: string, sslmode: string): false | { rejectUnauthorized: boolean } {
  const mode = (sslmode || "").toLowerCase();
  if (mode === "disable" || mode === "allow" || mode === "prefer") return false;
  if (mode === "require" || mode === "verify-ca" || mode === "verify-full") {
    return { rejectUnauthorized: false };
  }
  if (["db", "postgres", "localhost", "127.0.0.1", "::1"].includes(host)) return false;
  return { rejectUnauthorized: false };
}

function makePool(): Pool {
  const env = resolveEnv();
  const url = env.PGDATABASE_URL || "";
  // 采用“组件式”连接配置并显式指定 ssl，绕开 pg-connection-string 对 sslmode
  // 的 verify-full/require 歧义（该歧义会导致 handshake 静默 hang）。
  const cfg: any = {
    max: 3,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 60000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  };
  if (url) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      u = new URL("postgres://localhost:5432/postgres");
    }
    cfg.host = u.hostname || "localhost";
    cfg.port = Number(u.port || env.PGPORT || 5432);
    cfg.database = decodeURIComponent(u.pathname.replace(/^\//, "")) || env.PGDATABASE || "postgres";
    cfg.user = decodeURIComponent(u.username) || env.PGUSER || "postgres";
    cfg.password = u.password ? decodeURIComponent(u.password) : env.PGPASSWORD;
    cfg.ssl = resolveSsl(cfg.host, u.searchParams.get("sslmode") || env.PGSSLMODE || "");
  } else {
    cfg.host = env.PGHOST || "localhost";
    cfg.port = Number(env.PGPORT || 5432);
    cfg.user = env.PGUSER || "postgres";
    cfg.password = env.PGPASSWORD;
    cfg.database = env.PGDATABASE || "postgres";
    cfg.ssl = resolveSsl(cfg.host, env.PGSSLMODE || "");
  }
  const p = new Pool(cfg);
  // 兜底：吞掉空闲连接上的异常，防止 unhandled rejection 拖垮进程
  p.on("error", (err) => {
    console.error("[db-pool] idle client error:", err?.message || err);
  });
  // 冷启动/网络抖动时首条查询可能连接超时(ETIMEDOUT)或被重置。
  // 对连接级瞬态错误自动重试（查询幂等：均为单条语句，重试安全）。
  const TRANSIENT = new Set([
    "ETIMEDOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "EPIPE",
    "ENOTFOUND",
    "57P01", // admin shutdown
    "57P03", // cannot connect now
    "08006", // connection failure
    "08003", // connection does not exist
    "08004", // rejected
  ]);
  const rawQuery = p.query.bind(p);
  const queryWithRetry = async function (
    this: Pool,
    ...args: any[]
  ): Promise<any> {
    let lastErr: any;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await (rawQuery as any)(...args);
      } catch (e: any) {
        lastErr = e;
        const code = e?.code || e?.cause?.code;
        if (!TRANSIENT.has(code)) throw e;
        await new Promise((r) => setTimeout(r, 200 * attempt));
      }
    }
    throw lastErr;
  };
  p.query = queryWithRetry as any;
  return p;
}

const pool = makePool();

/* ------------------------- 密码哈希（scrypt） ------------------------- */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(
      Buffer.from(candidate, "hex"),
      Buffer.from(hash, "hex"),
    );
  } catch {
    return false;
  }
}

/* ------------------------- 类型 ------------------------- */
export interface TestCase {
  input: string;
  output: string;
}
export interface Question {
  id: number;
  teacher_id?: number | null;
  type: string;
  language: string;
  knowledge_point: string | null;
  difficulty: number;
  title: string | null;
  stem: string;
  options: any[] | null;
  answer: string;
  analysis: string | null;
  reference_code: string | null;
  test_cases: any[] | null;
  time_limit_ms: number;
  memory_limit_mb: number;
  submit_count: number;
  correct_count: number;
  status: string;
  created_at: string;
  exam_ref: string | null;
  exam_sys: string | null;
  exam_level: number | null;
  visibility: string;
}

interface InsertQuestionInput {
  type: string;
  language?: string;
  knowledge_point?: string;
  difficulty: number;
  title?: string;
  stem: string;
  options?: any;
  answer: string;
  analysis?: string;
  reference_code?: string;
  test_cases?: any;
  time_limit_ms?: number;
  memory_limit_mb?: number;
  exam_ref?: string;
  exam_sys?: string;
  exam_level?: number;
  visibility?: string;
}

/* ------------------------- 工具 ------------------------- */
function jparse<T = any>(x: unknown): T | null {
  if (x == null) return null;
  if (typeof x === "object") return x as T;
  try {
    return JSON.parse(String(x)) as T;
  } catch {
    return null;
  }
}
function num(x: unknown): number {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}
function str(x: unknown): string {
  if (x == null) return "";
  return String(x);
}
function fmtDate(d: unknown): string {
  if (d instanceof Date) {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getUTCFullYear())}-${p(d.getUTCMonth() + 1)}-${p(
      d.getUTCDate(),
    )} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
  }
  return d ? String(d) : "";
}

/* ------------------------- Store ------------------------- */
class Store {
  private pool: Pool = pool;
  private ready: Promise<void> | null = null;
  private bootstrapping = false;

  private ensure(): Promise<void> {
    if (this.bootstrapping) return Promise.resolve();
    if (!this.ready) this.ready = this.init();
    return this.ready;
  }

  private async init(): Promise<void> {
    this.bootstrapping = true;
    try {
      // 并发/热更场景下 DDL 可能触发瞬态锁冲突(deadlock/serialization)，幂等重试
      for (let attempt = 1; ; attempt++) {
        try {
          await this.migrate();
          await this.seed();
          // 服务重启后，把上次遗留的 running 出题任务标记为 failed（最近结果保留）
          await this.failStaleGenerationJobs();
          return;
        } catch (e: any) {
          const code = e?.code;
          const transient =
            code === "40P01" || code === "40001" || code === "55P03" || code === "53300";
          if (transient && attempt <= 4) {
            await new Promise((r) => setTimeout(r, 150 * attempt));
            continue;
          }
          throw e;
        }
      }
    } finally {
      this.bootstrapping = false;
    }
  }

  private async migrate(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS classes(
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS students(
        id SERIAL PRIMARY KEY,
        class_id INT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        password TEXT NOT NULL,
        parent_code VARCHAR(12),
        created_at TIMESTAMPTZ DEFAULT now()
      );
      ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_code VARCHAR(12);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_students_parent_code ON students(parent_code) WHERE parent_code IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
      CREATE TABLE IF NOT EXISTS questions(
        id SERIAL PRIMARY KEY,
        type TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'both',
        knowledge_point TEXT DEFAULT '',
        difficulty INT NOT NULL CHECK(difficulty BETWEEN 1 AND 5),
        title TEXT DEFAULT '',
        stem TEXT NOT NULL,
        options JSONB,
        answer TEXT NOT NULL,
        analysis TEXT DEFAULT '',
        reference_code TEXT DEFAULT '',
        test_cases JSONB,
        time_limit_ms INT DEFAULT 1000,
        memory_limit_mb INT DEFAULT 256,
        submit_count INT DEFAULT 0,
        correct_count INT DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT now(),
        exam_ref TEXT DEFAULT '',
        exam_sys TEXT DEFAULT '',
        exam_level INT,
        visibility TEXT NOT NULL DEFAULT 'private'
      );
      CREATE INDEX IF NOT EXISTS idx_questions_type ON questions(type);
      CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON questions(difficulty);
      CREATE TABLE IF NOT EXISTS submissions(
        id SERIAL PRIMARY KEY,
        student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        question_id INT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        submitted TEXT DEFAULT '',
        result TEXT NOT NULL,
        is_correct INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
      CREATE INDEX IF NOT EXISTS idx_submissions_question ON submissions(question_id);
      CREATE TABLE IF NOT EXISTS stats(
        student_id INT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
        total_submissions INT DEFAULT 0,
        correct_count INT DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS tutor_states(
        id SERIAL PRIMARY KEY,
        student_id INT NOT NULL,
        question_id INT NOT NULL,
        level INT NOT NULL DEFAULT 0,
        stuck_rounds INT NOT NULL DEFAULT 0,
        history TEXT NOT NULL DEFAULT '[]',
        updated_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE(student_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS idx_tutor_states_student ON tutor_states(student_id);
      CREATE TABLE IF NOT EXISTS settings(
        key TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS admins(
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_admins_username ON admins(username);
      CREATE TABLE IF NOT EXISTS teachers(
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_teachers_username ON teachers(username);
      ALTER TABLE classes ADD COLUMN IF NOT EXISTS teacher_id INT REFERENCES teachers(id) ON DELETE CASCADE;
      ALTER TABLE classes ADD COLUMN IF NOT EXISTS code VARCHAR(6);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_code ON classes(code) WHERE code IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_classes_teacher ON classes(teacher_id);
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS teacher_id INT REFERENCES teachers(id) ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS idx_questions_teacher ON questions(teacher_id);
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_ref TEXT;
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_sys TEXT;
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_level INT;
      CREATE INDEX IF NOT EXISTS idx_questions_created ON questions(created_at);
      CREATE TABLE IF NOT EXISTS assignments(
        id SERIAL PRIMARY KEY,
        teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
        class_id INT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        publish_at TIMESTAMPTZ,
        deadline TIMESTAMPTZ,
        ended BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_assignments_teacher ON assignments(teacher_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_id);
      CREATE TABLE IF NOT EXISTS assignment_items(
        id SERIAL PRIMARY KEY,
        assignment_id INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
        question_id INT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        seq INT NOT NULL DEFAULT 0,
        UNIQUE(assignment_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS idx_items_assignment ON assignment_items(assignment_id);
      CREATE TABLE IF NOT EXISTS assignment_progress(
        id SERIAL PRIMARY KEY,
        assignment_id INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
        student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        question_id INT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        is_correct INT NOT NULL DEFAULT 0,
        finished_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE(assignment_id, student_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS idx_progress_assignment ON assignment_progress(assignment_id);
      CREATE INDEX IF NOT EXISTS idx_progress_student ON assignment_progress(student_id);
      -- 幂等补齐列（应对历史表缺列：CREATE TABLE IF NOT EXISTS 不会为已存在表补列）
      -- assignments
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS publish_at TIMESTAMPTZ;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS ended BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
      -- assignment_items
      ALTER TABLE assignment_items ADD COLUMN IF NOT EXISTS seq INT NOT NULL DEFAULT 0;
      -- assignment_progress
      ALTER TABLE assignment_progress ADD COLUMN IF NOT EXISTS is_correct INT NOT NULL DEFAULT 0;
      ALTER TABLE assignment_progress ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ DEFAULT now();
      -- questions
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_ref TEXT DEFAULT '';
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_sys TEXT DEFAULT '';
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_level INT;
      ALTER TABLE questions ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
      UPDATE questions SET visibility='private' WHERE visibility IS NULL OR visibility='';
      CREATE TABLE IF NOT EXISTS generation_jobs(
        id SERIAL PRIMARY KEY,
        teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'running',
        mode TEXT NOT NULL DEFAULT 'general',
        params TEXT NOT NULL DEFAULT '',
        log TEXT NOT NULL DEFAULT '',
        inserted TEXT NOT NULL DEFAULT '[]',
        failures TEXT NOT NULL DEFAULT '[]',
        inserted_count INT NOT NULL DEFAULT 0,
        failure_count INT NOT NULL DEFAULT 0,
        error TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now(),
        finished_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_generation_jobs_teacher ON generation_jobs(teacher_id);
      CREATE INDEX IF NOT EXISTS idx_generation_jobs_status ON generation_jobs(status);
      CREATE TABLE IF NOT EXISTS generation_job_questions(
        job_id INT NOT NULL REFERENCES generation_jobs(id) ON DELETE CASCADE,
        question_id INT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        seq INT NOT NULL DEFAULT 0,
        PRIMARY KEY(job_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS idx_gjq_job ON generation_job_questions(job_id);

      -- ========== 错题本 / 签到积分 / 家长绑定 ==========
      -- 家长手机绑定
      ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_phone TEXT DEFAULT '';
      CREATE INDEX IF NOT EXISTS idx_students_parent_phone ON students(parent_phone) WHERE parent_phone IS NOT NULL AND parent_phone <> '';

      -- 签到记录
      CREATE TABLE IF NOT EXISTS check_ins(
        id SERIAL PRIMARY KEY,
        student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        check_date DATE NOT NULL,
        points INT NOT NULL DEFAULT 5,
        created_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE(student_id, check_date)
      );
      CREATE INDEX IF NOT EXISTS idx_checkins_student ON check_ins(student_id);

      -- 积分明细
      CREATE TABLE IF NOT EXISTS point_ledger(
        id SERIAL PRIMARY KEY,
        student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        delta INT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_ledger_student ON point_ledger(student_id);

      -- 礼品
      CREATE TABLE IF NOT EXISTS gifts(
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        points_required INT NOT NULL DEFAULT 0,
        stock INT NOT NULL DEFAULT -1,
        icon TEXT DEFAULT 'gift',
        active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT now()
      );
      -- 礼品兑换记录
      CREATE TABLE IF NOT EXISTS gift_redemptions(
        id SERIAL PRIMARY KEY,
        student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        gift_id INT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
        gift_name TEXT NOT NULL,
        points_cost INT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_redemptions_student ON gift_redemptions(student_id);
    `);
  }

  private async seed(): Promise<void> {
    // 管理员（唯一，负责教师账号管理）
    const a = await this.pool.query(`SELECT COUNT(*)::int AS c FROM admins`);
    if (!a.rows[0].c) {
      await this.pool.query(
        `INSERT INTO admins(username,password_hash) VALUES($1,$2)`,
        ["admin", hashPassword(process.env.ADMIN_PASSWORD || "admin123")],
      );
    }
    // 默认演示教师
    let demoTeacherId: number | null = null;
    const t = await this.pool.query(`SELECT id FROM teachers WHERE username=$1`, ["demo"]);
    if (t.rows.length) {
      demoTeacherId = num(t.rows[0].id);
    } else {
      const ins = await this.pool.query(
        `INSERT INTO teachers(username,name,password_hash) VALUES($1,$2,$3) RETURNING id`,
        ["demo", "演示老师", hashPassword(process.env.DEMO_TEACHER_PASSWORD || "demo123")],
      );
      demoTeacherId = num(ins.rows[0].id);
    }
    // 兼容旧字段（旧版单密码，已不再用于登录）
    if (!(await this.getSetting("teacher_password_hash"))) {
      await this.setSetting("teacher_password_hash", hashPassword(process.env.TEACHER_PASSWORD || "oj2026"));
    }
    // 演示班（含班级码，归属演示教师）——幂等补齐：演示班被误删时自动重建，已存在则不重复
    const dm = await this.pool.query(`SELECT id FROM classes WHERE name=$1`, ["启蒙一班 · 演示班"]);
    const demoClassId = dm.rows.length ? num(dm.rows[0].id) : null;
    if (demoClassId === null) {
      const code = await this.genClassCode();
      const cid = await this.createClass("启蒙一班 · 演示班", demoTeacherId!, code);
      for (const nm of ["小阳", "小宇", "小涵", "小艺"]) {
        await this.addStudent(cid, nm, hashPassword("123456"));
      }
    } else {
      // 演示班存在但学生可能被误删：逐个补齐（仅当该班缺少对应姓名时才补）
      for (const nm of ["小阳", "小宇", "小涵", "小艺"]) {
        const ex = await this.pool.query(
          `SELECT 1 FROM students WHERE class_id=$1 AND name=$2`,
          [demoClassId, nm],
        );
        if (!ex.rows.length) {
          await this.addStudent(demoClassId, nm, hashPassword("123456"));
        }
      }
    }
    // 回填：历史遗留班级（无 teacher_id）挂到演示教师
    const orphan = await this.pool.query(
      `SELECT id FROM classes WHERE teacher_id IS NULL`,
    );
    for (const r of orphan.rows) {
      await this.pool.query(`UPDATE classes SET teacher_id=$1 WHERE id=$2`, [
        demoTeacherId,
        num(r.id),
      ]);
    }
    // 回填：给缺班级码的班级补 code
    const noCode = await this.pool.query(`SELECT id FROM classes WHERE code IS NULL`);
    for (const r of noCode.rows) {
      const code = await this.genClassCode();
      await this.pool.query(`UPDATE classes SET code=$1 WHERE id=$2`, [code, num(r.id)]);
    }
    // 家长报告码只用于只读报告，历史学生自动补齐，不影响原学生密码与登录令牌。
    const noParentCode = await this.pool.query(
      `SELECT id FROM students WHERE parent_code IS NULL OR parent_code=''`,
    );
    for (const r of noParentCode.rows) {
      const code = await this.genParentCode();
      await this.pool.query(`UPDATE students SET parent_code=$1 WHERE id=$2`, [code, num(r.id)]);
    }
    // 默认礼品
    const gc = await this.pool.query(`SELECT COUNT(*)::int AS c FROM gifts`);
    if (!gc.rows[0].c) {
      const defaultGifts = [
        { name: "免做一题券", desc: "可免除任意一道作业题（需老师确认）", pts: 50, stock: -1, icon: "ticket" },
        { name: "精美贴纸一套", desc: "编程主题卡通贴纸，共12张", pts: 100, stock: 50, icon: "sticker" },
        { name: "编程笔记本", desc: "专属编程主题笔记本一本", pts: 200, stock: 20, icon: "book" },
        { name: "30分钟自由上机时间", desc: "可在自由时间使用电脑探索编程", pts: 300, stock: -1, icon: "clock" },
        { name: "瓦力贝尔定制鼠标垫", desc: "品牌定制大号鼠标垫", pts: 500, stock: 10, icon: "mouse" },
      ];
      for (const g of defaultGifts) {
        await this.pool.query(
          `INSERT INTO gifts(name,description,points_required,stock,icon) VALUES($1,$2,$3,$4,$5)`,
          [g.name, g.desc, g.pts, g.stock, g.icon],
        );
      }
    }
    // 样例题归入演示教师私有题库
    const q = await this.pool.query(`SELECT COUNT(*)::int AS c FROM questions`);
    if (!q.rows[0].c) {
      for (const sample of getSampleQuestions()) {
        await this.pool.query(
          `INSERT INTO questions(teacher_id,type,language,knowledge_point,difficulty,title,stem,options,answer,analysis,reference_code,test_cases,time_limit_ms,memory_limit_mb)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            demoTeacherId,
            sample.type,
            sample.language ?? "both",
            sample.knowledge_point ?? "",
            sample.difficulty,
            sample.title ?? "",
            sample.stem,
            sample.options ? JSON.stringify(sample.options) : null,
            sample.answer,
            sample.analysis ?? "",
            sample.reference_code ?? "",
            sample.test_cases ? JSON.stringify(sample.test_cases) : null,
            sample.time_limit_ms ?? 1000,
            sample.memory_limit_mb ?? 256,
          ],
        );
      }
    }
    // 回填：历史遗留题目（无 teacher_id）归入演示教师
    await this.pool.query(`UPDATE questions SET teacher_id=$1 WHERE teacher_id IS NULL`, [
      demoTeacherId,
    ]);
  }

  /* ---------- 设置 ---------- */
  async setSetting(key: string, value: string): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `INSERT INTO settings(key,value) VALUES($1,$2)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
      [key, value],
    );
  }

  async getSetting(key: string): Promise<string | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT value FROM settings WHERE key=$1`,
      [key],
    );
    return r.rows[0] ? str(r.rows[0].value) : null;
  }

  /* ---------- 班级 / 学生 ---------- */
  /** 生成 6 位唯一班级码 */
  async genClassCode(): Promise<string> {
    await this.ensure();
    for (let i = 0; i < 50; i++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const r = await this.pool.query(`SELECT 1 FROM classes WHERE code=$1`, [code]);
      if (!r.rows.length) return code;
    }
    return String(Date.now() % 1000000).padStart(6, "0");
  }

  /** 生成学生专属只读报告码，不包含学生密码或登录令牌。 */
  async genParentCode(): Promise<string> {
    await this.ensure();
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let i = 0; i < 50; i++) {
      const bytes = crypto.randomBytes(10);
      const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
      const r = await this.pool.query(`SELECT 1 FROM students WHERE parent_code=$1`, [code]);
      if (!r.rows.length) return code;
    }
    throw new Error("报告码生成失败，请重试");
  }

  async listClasses(): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(`SELECT id, name FROM classes ORDER BY id ASC`);
    return r.rows.map((row) => ({ id: num(row.id), name: str(row.name) }));
  }

  /** 某教师的班级列表（含班级码与学生数） */
  async listClassesByTeacher(teacherId: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT c.id, c.name, c.code,
              (SELECT COUNT(*)::int FROM students s WHERE s.class_id=c.id) AS student_count,
              COALESCE((
                SELECT json_agg(json_build_object('id', s.id, 'name', s.name, 'parentCode', s.parent_code) ORDER BY s.id)
                FROM students s WHERE s.class_id=c.id
              ), '[]'::json) AS students
       FROM classes c WHERE c.teacher_id=$1 ORDER BY c.id ASC`,
      [teacherId],
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      name: str(row.name),
      code: row.code ? str(row.code) : null,
      studentCount: num(row.student_count),
      students: Array.isArray(row.students) ? row.students : [],
    }));
  }

  /** 按 id 查找班级（含所属教师） */
  async getClass(id: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT id, name, teacher_id, code FROM classes WHERE id=$1`, [id]);
    return r.rows[0] ?? null;
  }

  /** 按班级码查找班级 */
  async classByCode(code: string): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id, name, teacher_id FROM classes WHERE code=$1`,
      [code],
    );
    return r.rows[0] ?? null;
  }

  /** 班级是否属于指定教师 */
  async classBelongsToTeacher(classId: number, teacherId: number): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT 1 FROM classes WHERE id=$1 AND teacher_id=$2`,
      [classId, teacherId],
    );
    return r.rows.length > 0;
  }

  async createClass(name: string, teacherId: number, code: string): Promise<number> {
    await this.ensure();
    const r = await this.pool.query(
      `INSERT INTO classes(name, teacher_id, code) VALUES($1,$2,$3) RETURNING id`,
      [name, teacherId, code],
    );
    return num(r.rows[0].id);
  }

  /** 学生归属的教师 id（用于隔离学生可见题库） */
  async teacherIdByStudent(studentId: number): Promise<number | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT c.teacher_id FROM students s JOIN classes c ON c.id=s.class_id WHERE s.id=$1`,
      [studentId],
    );
    return r.rows[0] ? num(r.rows[0].teacher_id) : null;
  }

  /** 题目是否属于指定教师 */
  async questionBelongsToTeacher(questionId: number, teacherId: number): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT 1 FROM questions WHERE id=$1 AND teacher_id=$2`,
      [questionId, teacherId],
    );
    return r.rows.length > 0;
  }

  // ---------- 管理员 / 教师账号 ----------
  async getAdminByUsername(username: string): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT * FROM admins WHERE username=$1`, [username]);
    return r.rows[0] ?? null;
  }
  async getAdminById(id: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT * FROM admins WHERE id=$1`, [id]);
    return r.rows[0] ?? null;
  }

  async listTeachers(): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT t.id, t.username, t.name, t.active, t.created_at,
              (SELECT COUNT(*)::int FROM classes c WHERE c.teacher_id=t.id) AS class_count,
              (SELECT COUNT(*)::int FROM students s JOIN classes c ON c.teacher_id=t.id AND s.class_id=c.id) AS student_count
       FROM teachers t ORDER BY t.id ASC`,
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      username: str(row.username),
      name: str(row.name),
      active: !!row.active,
      classCount: num(row.class_count),
      studentCount: num(row.student_count),
    }));
  }

  async getTeacher(id: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT id, username, name, active, password_hash FROM teachers WHERE id=$1`, [id]);
    return r.rows[0] ?? null;
  }

  async getTeacherByUsername(username: string): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT id, username, name, active, password_hash FROM teachers WHERE username=$1`, [username]);
    return r.rows[0] ?? null;
  }

  async teacherUsernameTaken(username: string, excludeId?: number): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT 1 FROM teachers WHERE username=$1${Number.isFinite(excludeId) ? " AND id<>$2" : ""}`,
      Number.isFinite(excludeId) ? [username, excludeId] : [username],
    );
    return r.rows.length > 0;
  }

  async createTeacher(name: string, username: string, passwordHash: string): Promise<number> {
    await this.ensure();
    const r = await this.pool.query(
      `INSERT INTO teachers(name, username, password_hash) VALUES($1,$2,$3) RETURNING id`,
      [name, username, passwordHash],
    );
    return num(r.rows[0].id);
  }

  async setTeacherActive(id: number, active: boolean): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE teachers SET active=$2 WHERE id=$1`, [id, active]);
  }

  async setTeacherPassword(id: number, passwordHash: string): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE teachers SET password_hash=$2 WHERE id=$1`, [id, passwordHash]);
  }

  async setTeacherUsername(id: number, username: string): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE teachers SET username=$2 WHERE id=$1`, [id, username]);
  }

  async setAdminPassword(id: number, passwordHash: string): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE admins SET password_hash=$2 WHERE id=$1`, [id, passwordHash]);
  }

  async setAdminUsername(id: number, username: string): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE admins SET username=$2 WHERE id=$1`, [id, username]);
  }

  async deleteTeacher(id: number): Promise<void> {
    await this.ensure();
    // FK 级联（teachers → classes/questions → students → submissions/stats/tutor_states）自动清理
    await this.pool.query(`DELETE FROM teachers WHERE id=$1`, [id]);
  }

  async deleteClass(id: number): Promise<void> {
    await this.ensure();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      // 级联清理该班任务及其小题、进度（兼容无 FK 级联的旧表）—— 全部按 class_id / assignment_id 作用域
      await client.query(`DELETE FROM assignment_progress WHERE assignment_id IN
        (SELECT id FROM assignments WHERE class_id=$1)`, [id]);
      await client.query(`DELETE FROM assignment_items WHERE assignment_id IN
        (SELECT id FROM assignments WHERE class_id=$1)`, [id]);
      await client.query(`DELETE FROM assignments WHERE class_id=$1`, [id]);
      // 该班学生及其做题记录/统计/助教状态（submissions/stats/tutor_states 按 student_id 子查询，绝不按传入 id 直接作用）
      await client.query(`DELETE FROM submissions WHERE student_id IN
        (SELECT id FROM students WHERE class_id=$1)`, [id]);
      await client.query(`DELETE FROM stats WHERE student_id IN
        (SELECT id FROM students WHERE class_id=$1)`, [id]);
      await client.query(`DELETE FROM tutor_states WHERE student_id IN
        (SELECT id FROM students WHERE class_id=$1)`, [id]);
      await client.query(`DELETE FROM students WHERE class_id=$1`, [id]);
      await client.query(`DELETE FROM classes WHERE id=$1`, [id]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  async getClassName(classId: number): Promise<string | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT name FROM classes WHERE id=$1`,
      [classId],
    );
    return r.rows[0] ? str(r.rows[0].name) : null;
  }

  async studentsByClass(classId: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id, name FROM students WHERE class_id=$1 ORDER BY id ASC`,
      [classId],
    );
    return r.rows.map((row) => ({ id: num(row.id), name: str(row.name) }));
  }

  async getStudent(id: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT * FROM students WHERE id=$1`,
      [id],
    );
    return r.rows[0] ?? null;
  }

  async getStudentByName(classId: number, name: string): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT * FROM students WHERE class_id=$1 AND name=$2`,
      [classId, name],
    );
    return r.rows[0] ?? null;
  }

  async addStudent(
    classId: number,
    name: string,
    hashedPassword: string,
  ): Promise<number> {
    await this.ensure();
    const parentCode = await this.genParentCode();
    const r = await this.pool.query(
      `INSERT INTO students(class_id,name,password,parent_code) VALUES($1,$2,$3,$4) RETURNING id`,
      [classId, name, hashedPassword, parentCode],
    );
    return num(r.rows[0].id);
  }

  async setStudentPassword(id: number, hashedPassword: string): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE students SET password=$2 WHERE id=$1`, [id, hashedPassword]);
  }

  async removeStudent(id: number): Promise<void> {
    await this.ensure();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      // 仅删除该学生本人的做题记录/统计/助教状态，最后删学生本人 —— 全部严格按 student_id=$1
      await client.query(`DELETE FROM submissions WHERE student_id=$1`, [id]);
      await client.query(`DELETE FROM stats WHERE student_id=$1`, [id]);
      await client.query(`DELETE FROM tutor_states WHERE student_id=$1`, [id]);
      await client.query(`DELETE FROM students WHERE id=$1`, [id]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  /* ---------- 批量导入学生（班级内重名跳过） ---------- */
  async addStudentsBulk(
    classId: number,
    entries: { name: string; password?: string }[],
  ): Promise<{ inserted: string[]; skipped: string[] }> {
    await this.ensure();
    const inserted: string[] = [];
    const skipped: string[] = [];
    for (const it of entries) {
      const name = String(it.name || "").trim();
      if (!name) continue;
      const existing = await this.getStudentByName(classId, name);
      if (existing) {
        skipped.push(name);
        continue;
      }
      const parentCode = await this.genParentCode();
      await this.pool.query(
        `INSERT INTO students(class_id,name,password,parent_code) VALUES($1,$2,$3,$4)`,
        [classId, name, hashPassword(String(it.password || "123456").trim() || "123456"), parentCode],
      );
      inserted.push(name);
    }
    return { inserted, skipped };
  }

  /* ---------- 作业系统（班级任务安排） ---------- */
  /** 按知识点（归一化匹配）查本教师题库中可用于针对性练习的题，按难度升序 */
  async recommendQuestionsByKp(teacherId: number, kp: string, limit = 3): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id, title, type, difficulty FROM questions
       WHERE teacher_id=$1 AND status='active' AND ${kpNorm("knowledge_point")}=$2
       ORDER BY difficulty ASC, id ASC LIMIT $3`,
      [teacherId, kpNormJs(kp), limit],
    );
    return r.rows;
  }

  /** 课表排题：优先知识点精确匹配，再用上课内容补充检索，结果可预览后入库。 */
  async scheduleCandidates(teacherId: number, kp: string, content: string, limit: number): Promise<any[]> {
    await this.ensure();
    const normalized = kpNormJs(kp);
    const kpKeyword = `%${kp.trim()}%`;
    const contentKeyword = `%${content.trim()}%`;
    const r = await this.pool.query(
      `SELECT id,title,type,difficulty,knowledge_point FROM questions
       WHERE teacher_id=$1 AND status='active'
         AND (${kpNorm("knowledge_point")}=$2 OR knowledge_point ILIKE $3
              OR title ILIKE $3 OR stem ILIKE $3 OR title ILIKE $4 OR stem ILIKE $4)
       ORDER BY CASE WHEN ${kpNorm("knowledge_point")}=$2 THEN 0
                     WHEN knowledge_point ILIKE $3 OR title ILIKE $3 OR stem ILIKE $3 THEN 1
                     ELSE 2 END,difficulty ASC,id ASC
       LIMIT $5`,
      [teacherId, normalized, kpKeyword, contentKeyword, limit],
    );
    return r.rows.map((row) => ({
      id: num(row.id), title: str(row.title), type: str(row.type),
      difficulty: num(row.difficulty), knowledgePoint: str(row.knowledge_point),
    }));
  }

  async createAssignment(
    teacherId: number,
    classId: number,
    title: string,
    deadline: string | null,
    questionIds: number[],
    publishAt: string | null = null,
  ): Promise<number> {
    await this.ensure();
    if (!questionIds || questionIds.length === 0) throw new Error("至少选择一道题目");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query(
        `INSERT INTO assignments(teacher_id,class_id,title,publish_at,deadline) VALUES($1,$2,$3,$4,$5) RETURNING id`,
        [teacherId, classId, title, publishAt || null, deadline || null],
      );
      const aid = num(r.rows[0].id);
      for (let i = 0; i < questionIds.length; i++) {
        await client.query(
          `INSERT INTO assignment_items(assignment_id,question_id,seq) VALUES($1,$2,$3)`,
          [aid, Number(questionIds[i]), i],
        );
      }
      await client.query("COMMIT");
      return aid;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  async listAssignmentsByTeacher(
    teacherId: number,
    classId?: number,
  ): Promise<any[]> {
    await this.ensure();
    const conds = [`a.teacher_id=$1`];
    const params: any[] = [teacherId];
    if (classId) {
      params.push(classId);
      conds.push(`a.class_id=$${params.length}`);
    }
    const r = await this.pool.query(
      `SELECT a.id,a.class_id,a.title,a.publish_at,a.deadline,a.ended,a.created_at,c.name AS class_name,
          (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS item_count
       FROM assignments a JOIN classes c ON c.id=a.class_id
       WHERE ${conds.join(" AND ")} ORDER BY a.created_at DESC`,
      params,
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      class_id: num(row.class_id),
      className: str(row.class_name),
      title: str(row.title),
      publish_at: row.publish_at ? fmtDate(row.publish_at) : null,
      publishAt: row.publish_at ? new Date(row.publish_at).toISOString() : null,
      scheduled: !!row.publish_at && new Date(row.publish_at).getTime() > Date.now(),
      deadline: row.deadline ? fmtDate(row.deadline) : null,
      ended: !!row.ended,
      created_at: fmtDate(row.created_at),
      item_count: num(row.item_count),
    }));
  }

  async getAssignmentItems(assignmentId: number): Promise<number[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT question_id FROM assignment_items WHERE assignment_id=$1 ORDER BY seq ASC`,
      [assignmentId],
    );
    return r.rows.map((row) => num(row.question_id));
  }

  async getAssignment(id: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(`SELECT * FROM assignments WHERE id=$1`, [id]);
    if (!r.rows[0]) return null;
    const a = r.rows[0];
    const items = await this.getAssignmentItems(id);
    return {
      id: num(a.id),
      teacher_id: num(a.teacher_id),
      class_id: num(a.class_id),
      title: str(a.title),
      publish_at: a.publish_at ? fmtDate(a.publish_at) : null,
      deadline: a.deadline ? fmtDate(a.deadline) : null,
      ended: !!a.ended,
      created_at: fmtDate(a.created_at),
      question_ids: items,
    };
  }

  async assignmentBelongsToTeacher(
    assignmentId: number,
    teacherId: number,
  ): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT 1 FROM assignments WHERE id=$1 AND teacher_id=$2`,
      [assignmentId, teacherId],
    );
    return !!r.rows.length;
  }

  /** 删除任务：只清理该任务作用域下的小题/进度（assignment_*），绝不动 students/classes/questions。 */
  async deleteAssignment(assignmentId: number): Promise<void> {
    await this.ensure();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`DELETE FROM assignment_progress WHERE assignment_id=$1`, [assignmentId]);
      await client.query(`DELETE FROM assignment_items WHERE assignment_id=$1`, [assignmentId]);
      await client.query(`DELETE FROM assignments WHERE id=$1`, [assignmentId]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  async setAssignmentEnded(
    assignmentId: number,
    ended: boolean,
  ): Promise<void> {
    await this.ensure();
    await this.pool.query(`UPDATE assignments SET ended=$2 WHERE id=$1`, [
      assignmentId,
      ended,
    ]);
  }

  /** 记录学生任务中某题完成情况（正确才算完成；错→对 可提升覆盖） */
  async recordAssignmentProgress(
    assignmentId: number,
    studentId: number,
    questionId: number,
    isCorrect: boolean,
  ): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `INSERT INTO assignment_progress(assignment_id,student_id,question_id,is_correct)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(assignment_id,student_id,question_id)
       DO UPDATE SET is_correct=GREATEST(assignment_progress.is_correct, EXCLUDED.is_correct), finished_at=now()`,
      [assignmentId, studentId, questionId, isCorrect ? 1 : 0],
    );
  }

  /** 学生某任务的完成进度 */
  async assignmentProgress(
    studentId: number,
    assignmentId: number,
  ): Promise<{ done: number; total: number; perQuestion: Record<number, boolean> }> {
    await this.ensure();
    const items = await this.getAssignmentItems(assignmentId);
    const total = items.length;
    const r = await this.pool.query(
      `SELECT question_id, is_correct FROM assignment_progress WHERE assignment_id=$1 AND student_id=$2`,
      [assignmentId, studentId],
    );
    const perQuestion: Record<number, boolean> = {};
    for (const row of r.rows) perQuestion[num(row.question_id)] = !!row.is_correct;
    const done = items.filter((id) => perQuestion[id]).length;
    return { done, total, perQuestion };
  }

  /** 学生可见任务（本人班级、未结束）。含进度与是否过期 */
  async listStudentAssignments(studentId: number): Promise<any[]> {
    await this.ensure();
    const st = await this.getStudent(studentId);
    if (!st) return [];
    const cls = await this.getClass(st.class_id);
    const r = await this.pool.query(
      `SELECT a.id,a.title,a.publish_at,a.deadline,a.ended,a.class_id FROM assignments a
       WHERE a.class_id=$1 AND a.ended=false AND (a.publish_at IS NULL OR a.publish_at <= now())
       ORDER BY a.created_at DESC`,
      [st.class_id],
    );
    const out: any[] = [];
    const now = Date.now();
    for (const row of r.rows) {
      const qids = await this.getAssignmentItems(num(row.id));
      const pp = await this.assignmentProgress(studentId, num(row.id));
      const deadline = row.deadline ? new Date(fmtDate(row.deadline)).getTime() : null;
      out.push({
        id: num(row.id),
        class_id: num(row.class_id),
        className: cls ? str(cls.name) : "",
        title: str(row.title),
        publish_at: row.publish_at ? fmtDate(row.publish_at) : null,
        deadline: row.deadline ? fmtDate(row.deadline) : null,
        ended: !!row.ended,
        item_count: qids.length,
        done: pp.done,
        total: pp.total,
        overdue: deadline ? now > deadline : false,
      });
    }
    return out;
  }

  /** 学生能否进入某任务（属主班级且未结束） */
  async studentCanAccessAssignment(studentId: number, assignmentId: number): Promise<boolean> {
    await this.ensure();
    const st = await this.getStudent(studentId);
    if (!st) return false;
    const r = await this.pool.query(
      `SELECT 1 FROM assignments WHERE id=$1 AND class_id=$2 AND ended=false
       AND (publish_at IS NULL OR publish_at <= now())`,
      [assignmentId, st.class_id],
    );
    return !!r.rows.length;
  }

  /** 教师查看某任务每个学生的完成情况 */
  async listAssignmentProgress(assignmentId: number): Promise<any[]> {
    await this.ensure();
    const items = await this.getAssignmentItems(assignmentId);
    const total = items.length;
    const cls = await this.pool.query(`SELECT class_id FROM assignments WHERE id=$1`, [
      assignmentId,
    ]);
    const classId = cls.rows[0] ? num(cls.rows[0].class_id) : 0;
    const std = await this.studentsByClass(classId);
    const pr = await this.pool.query(
      `SELECT student_id, question_id, is_correct FROM assignment_progress WHERE assignment_id=$1`,
      [assignmentId],
    );
    const map: Record<number, Record<number, boolean>> = {};
    for (const row of pr.rows) {
      if (!map[num(row.student_id)]) map[num(row.student_id)] = {};
      map[num(row.student_id)][num(row.question_id)] = !!row.is_correct;
    }
    return std.map((s: any) => {
      const m = map[s.id] || {};
      const done = items.filter((q) => m[q]).length;
      return {
        student_id: s.id,
        name: str(s.name),
        done,
        total,
        donePercent: total ? Math.round((done / total) * 100) : 0,
      };
    });
  }

  /* ---------- 教学记录 / 归档 ---------- */
  /** 老师全部入库题目（按时间倒序，供归档按日分组） */
  async archiveQuestionsByTeacher(teacherId: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id,type,language,difficulty,title,exam_ref,created_at
       FROM questions WHERE teacher_id=$1 AND status='active'
       ORDER BY created_at DESC`,
      [teacherId],
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      type: str(row.type),
      language: str(row.language),
      difficulty: num(row.difficulty),
      title: str(row.title) || "",
      exam_ref: str(row.exam_ref) || null,
      created_at: fmtDate(row.created_at),
    }));
  }

  /** 老师布置任务归档（含班级名与完成率） */
  async archiveAssignmentsByTeacher(teacherId: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT a.id,a.class_id,a.title,a.publish_at,a.deadline,a.ended,a.created_at,c.name AS class_name,
          (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS item_count
       FROM assignments a JOIN classes c ON c.id=a.class_id
       WHERE a.teacher_id=$1 ORDER BY a.created_at DESC`,
      [teacherId],
    );
    const out: any[] = [];
    for (const row of r.rows) {
      const aid = num(row.id);
      const allStu = await this.studentsByClass(num(row.class_id));
      const pr = await this.pool.query(
        `SELECT student_id, COUNT(*)::int AS done FROM assignment_progress
         WHERE assignment_id=$1 AND is_correct=1 GROUP BY student_id`,
        [aid],
      );
      const total = num(row.item_count);
      const stuCount = allStu.length;
      const doneSum = pr.rows.reduce((s: number, x: any) => s + num(x.done), 0);
      out.push({
        id: aid,
        class_id: num(row.class_id),
        className: str(row.class_name),
        title: str(row.title),
        item_count: total,
        deadline: row.deadline ? fmtDate(row.deadline) : null,
        ended: !!row.ended,
        created_at: fmtDate(row.created_at),
        studentCount: stuCount,
        donePercent: total && stuCount ? Math.round((doneSum / (total * stuCount)) * 100) : 0,
      });
    }
    return out;
  }

  /** 管理员视角归档：出题+布置，可按 teacherId 过滤（传空=全平台） */
  async adminArchive(teacherId?: number): Promise<{ generated: any[]; assignments: any[] }> {
    await this.ensure();
    const hasT = typeof teacherId === "number" && teacherId > 0;
    const qw = hasT ? "WHERE q.teacher_id=$1 AND q.status='active'" : "WHERE q.status='active'";
    const aw = hasT ? "WHERE a.teacher_id=$1" : "";
    const qp = hasT ? [teacherId] : [];
    const qR = await this.pool.query(
      `SELECT q.id,q.type,q.language,q.difficulty,q.title,q.exam_ref,q.created_at,
              t.name AS teacher_name
       FROM questions q LEFT JOIN teachers t ON t.id=q.teacher_id
       ${qw} ORDER BY q.created_at DESC`,
      qp,
    );
    const aR = await this.pool.query(
      `SELECT a.id,a.class_id,a.title,a.deadline,a.ended,a.created_at,
              c.name AS class_name, t.name AS teacher_name,
              (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS item_count
       FROM assignments a JOIN classes c ON c.id=a.class_id JOIN teachers t ON t.id=a.teacher_id
       ${aw} ORDER BY a.created_at DESC`,
      hasT ? [teacherId] : [],
    );
    const generated = qR.rows.map((row: any) => ({
      id: num(row.id),
      type: str(row.type),
      language: str(row.language),
      difficulty: num(row.difficulty),
      title: str(row.title) || "",
      exam_ref: str(row.exam_ref) || null,
      teacherName: str(row.teacher_name) || "",
      created_at: fmtDate(row.created_at),
    }));
    const out: any[] = [];
    for (const row of aR.rows) {
      const aid = num(row.id);
      const allStu = await this.studentsByClass(num(row.class_id));
      const pr = await this.pool.query(
        `SELECT student_id, COUNT(*)::int AS done FROM assignment_progress
         WHERE assignment_id=$1 AND is_correct=1 GROUP BY student_id`,
        [aid],
      );
      const total = num(row.item_count);
      const stuCount = allStu.length;
      const doneSum = pr.rows.reduce((s: number, x: any) => s + num(x.done), 0);
      out.push({
        id: aid,
        class_id: num(row.class_id),
        className: str(row.class_name),
        teacherName: str(row.teacher_name) || "",
        title: str(row.title),
        item_count: total,
        deadline: row.deadline ? fmtDate(row.deadline) : null,
        ended: !!row.ended,
        created_at: fmtDate(row.created_at),
        studentCount: stuCount,
        donePercent: total && stuCount ? Math.round((doneSum / (total * stuCount)) * 100) : 0,
      });
    }
    return { generated, assignments: out };
  }

  /* ---------- 题目 ---------- */
  async insertQuestion(
    q: InsertQuestionInput,
    teacherId: number,
  ): Promise<{ id: number }> {
    await this.ensure();
    const r = await this.pool.query(
      `INSERT INTO questions(teacher_id,type,language,knowledge_point,difficulty,title,stem,options,answer,analysis,reference_code,test_cases,time_limit_ms,memory_limit_mb,exam_ref,exam_sys,exam_level,visibility)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
      [
        teacherId,
        q.type,
        q.language ?? "both",
        q.knowledge_point ?? "",
        q.difficulty,
        q.title ?? "",
        q.stem,
        q.options != null ? JSON.stringify(q.options) : null,
        q.answer,
        q.analysis ?? "",
        q.reference_code ?? "",
        q.test_cases != null ? JSON.stringify(q.test_cases) : null,
        q.time_limit_ms ?? 1000,
        q.memory_limit_mb ?? 256,
        q.exam_ref ?? "",
        q.exam_sys ?? "",
        q.exam_level != null ? q.exam_level : null,
        q.visibility === "public" ? "public" : "private",
      ],
    );
    return { id: num(r.rows[0].id) };
  }

  private rowToQuestion(row: any): Question {
    return {
      id: num(row.id),
      type: str(row.type),
      language: str(row.language),
      knowledge_point: str(row.knowledge_point) || null,
      difficulty: num(row.difficulty),
      title: str(row.title) || null,
      stem: str(row.stem),
      options: jparse(row.options),
      answer: str(row.answer),
      analysis: str(row.analysis) || null,
      reference_code: str(row.reference_code) || null,
      test_cases: jparse(row.test_cases),
      teacher_id: row.teacher_id != null ? num(row.teacher_id) : null,
      time_limit_ms: num(row.time_limit_ms),
      memory_limit_mb: num(row.memory_limit_mb),
      submit_count: num(row.submit_count),
      correct_count: num(row.correct_count),
      status: str(row.status),
      created_at: fmtDate(row.created_at),
      exam_ref: str(row.exam_ref) || null,
      exam_sys: str(row.exam_sys) || null,
      exam_level: row.exam_level != null ? num(row.exam_level) : null,
      visibility: str(row.visibility) === "public" ? "public" : "private",
    };
  }

  async getQuestion(id: number): Promise<Question | undefined> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT * FROM questions WHERE id=$1 AND status='active'`,
      [id],
    );
    return r.rows[0] ? this.rowToQuestion(r.rows[0]) : undefined;
  }

  async listQuestions(
    filter: {
      type?: string;
      difficulty?: number;
      knowledge_point?: string;
      language?: string;
    } = {},
    teacherId?: number,
  ): Promise<Question[]> {
    await this.ensure();
    const conds: string[] = [`status='active'`];
    const params: any[] = [];
    if (teacherId) {
      params.push(teacherId);
      conds.push(`teacher_id=$${params.length}`);
    }
    if (filter.type && filter.type !== "all") {
      params.push(filter.type);
      conds.push(`type=$${params.length}`);
    }
    if (filter.difficulty) {
      params.push(filter.difficulty);
      conds.push(`difficulty=$${params.length}`);
    }
    if (filter.knowledge_point && filter.knowledge_point !== "all") {
      params.push(filter.knowledge_point);
      conds.push(`knowledge_point=$${params.length}`);
    }
    if (filter.language && filter.language !== "all") {
      if (filter.language === "cpp" || filter.language === "python") {
        params.push(filter.language);
        conds.push(
          `(language=${
            params.length
          } OR language='both')`,
        );
      }
    }
    const r = await this.pool.query(
      `SELECT * FROM questions WHERE ${conds.join(" AND ")} ORDER BY difficulty ASC, id ASC`,
      params,
    );
    return r.rows.map((row) => this.rowToQuestion(row));
  }

  /** 该题是否出现在某学生所在班级任意任务的 assignment_items 中（布置过即可见）。 */
  async isQuestionInStudentAssignments(
    studentId: number,
    questionId: number,
  ): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT 1 FROM assignment_items ai
         JOIN assignments a ON a.id=ai.assignment_id
         JOIN students s ON s.class_id=a.class_id
        WHERE s.id=$1 AND ai.question_id=$2
          AND (a.publish_at IS NULL OR a.publish_at <= now())
        LIMIT 1`,
      [studentId, questionId],
    );
    return r.rows.length > 0;
  }

  /**
   * 设置题目可见性（老师属主校验在路由层完成）。
   * visibility='public' 放入自由练习池；'private' 移出（学生只能通过布置的任务看到）。
   */
  async setQuestionVisibility(
    id: number,
    visibility: "public" | "private",
  ): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `UPDATE questions SET visibility=$2 WHERE id=$1 AND status='active'`,
      [id, visibility],
    );
  }

  /**
   * 学生自由练习池可见题目：visibility='public' 的题 ∪ 该生所在班级任务(assignment_items)里出现过的题。
   * 保留既有 题型/难度/知识点/语言 过滤；语言偏好过滤：题 language 命中所选语言或为 both。
   */
  async listVisibleQuestionsForStudent(
    studentId: number,
    filter: {
      type?: string;
      difficulty?: number;
      knowledge_point?: string;
      language?: string;
    } = {},
  ): Promise<Question[]> {
    await this.ensure();
    const conds: string[] = [`q.status='active'`];
    const params: any[] = [studentId];
    // 可见性：public 或 出现在该生所在班级任意任务的 assignment_items 中
    conds.push(
      `(q.visibility='public' OR q.id IN (
         SELECT ai.question_id FROM assignment_items ai
         JOIN assignments a ON a.id=ai.assignment_id
         JOIN students s ON s.class_id=a.class_id
         WHERE s.id=$1 AND (a.publish_at IS NULL OR a.publish_at <= now())
       ))`,
    );
    if (filter.type && filter.type !== "all") {
      params.push(filter.type);
      conds.push(`q.type=$${params.length}`);
    }
    if (filter.difficulty) {
      params.push(filter.difficulty);
      conds.push(`q.difficulty=$${params.length}`);
    }
    if (filter.knowledge_point && filter.knowledge_point !== "all") {
      params.push(filter.knowledge_point);
      conds.push(`q.knowledge_point=$${params.length}`);
    }
    if (filter.language && filter.language !== "all") {
      if (filter.language === "cpp" || filter.language === "python") {
        params.push(filter.language);
        conds.push(`(q.language=$${params.length} OR q.language='both')`);
      }
    }
    const r = await this.pool.query(
      `SELECT q.* FROM questions q WHERE ${conds.join(
        " AND ",
      )} ORDER BY q.difficulty ASC, q.id ASC`,
      params,
    );
    return r.rows.map((row) => this.rowToQuestion(row));
  }

  /**
   * 删除题目 —— 数据安全（P0）：软删除，仅 UPDATE questions.status='deleted'。
   * 【铁律】本题删除链路严禁触碰 students 表 / 绝不 DELETE students。
   * 采用软删除而非物理删除，学生与做题历史（submissions/stats/tutor_states）完整保留；
   * questions→submissions/assignment_items/assignment_progress/generation_job_questions 的 FK 仅在物理删除时级联，软删除不触发。
   */
  async deleteQuestion(id: number): Promise<void> {
    await this.ensure();
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE questions SET status='deleted' WHERE id=$1`,
        [id],
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  /* ---------- AI 出题任务（后台异步） ---------- */
  /** 根据出题参数推断任务模式：对标考级 → 'exam'，自由出题 → 'general'。 */
  static genModeOf(params: any): "exam" | "general" {
    const sys = params && typeof params === "object" ? (params.examSys ?? params.exam_sys) : null;
    return sys && sys !== "none" ? "exam" : "general";
  }

  /** 新建出题任务，返回 jobId。mode=exam 对标考级 / general 自由出题。 */
  async createGenerationJob(teacherId: number, params: any): Promise<number> {
    await this.ensure();
    const mode = Store.genModeOf(params);
    const r = await this.pool.query(
      `INSERT INTO generation_jobs(teacher_id,status,mode,params)
       VALUES($1,'running',$2,$3) RETURNING id`,
      [teacherId, mode, JSON.stringify(params || {})],
    );
    return num(r.rows[0].id);
  }

  async getGenerationJob(jobId: number, teacherId?: number): Promise<any | null> {
    await this.ensure();
    const r = teacherId
      ? await this.pool.query(
          `SELECT * FROM generation_jobs WHERE id=$1 AND teacher_id=$2`,
          [jobId, teacherId],
        )
      : await this.pool.query(`SELECT * FROM generation_jobs WHERE id=$1`, [jobId]);
    return r.rows[0] ? this.rowToJob(r.rows[0]) : null;
  }

  async latestGenerationJob(teacherId: number): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT * FROM generation_jobs WHERE teacher_id=$1 ORDER BY id DESC LIMIT 1`,
      [teacherId],
    );
    return r.rows[0] ? this.rowToJob(r.rows[0]) : null;
  }

  /** 追加日志行。 */
  async appendJobLog(jobId: number, line: string): Promise<void> {
    await this.pool.query(
      `UPDATE generation_jobs SET log = log || $2, updated_at = now() WHERE id=$1`,
      [jobId, line + "\n"],
    );
  }

  async finishGenerationJob(
    jobId: number,
    status: "done" | "failed",
    inserted: any[],
    failures: any[],
    error?: string,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE generation_jobs
       SET status=$2, inserted=$3, failures=$4,
           inserted_count=$5, failure_count=$6, error=$7,
           finished_at=now(), updated_at=now()
       WHERE id=$1`,
      [
        jobId,
        status,
        JSON.stringify(inserted || []),
        JSON.stringify(failures || []),
        (inserted || []).length,
        (failures || []).length,
        error || "",
      ],
    );
  }

  /** 记录某任务本次入库的题目（用于“全选本次新题”）。 */
  async recordGenerationJobQuestions(jobId: number, questionIds: number[]): Promise<void> {
    if (!questionIds.length) return;
    await this.ensure();
    const q = questionIds.map((_, i) => `($1,$${i + 2},0)`).join(",");
    await this.pool.query(
      `INSERT INTO generation_job_questions(job_id,question_id,seq) VALUES ${q}
       ON CONFLICT (job_id,question_id) DO NOTHING`,
      [jobId, ...questionIds],
    );
  }

  async generationJobQuestionIds(jobId: number): Promise<number[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT question_id FROM generation_job_questions WHERE job_id=$1 ORDER BY seq ASC, question_id ASC`,
      [jobId],
    );
    return r.rows.map((row) => num(row.question_id));
  }

  /** 将某教师所有 running 状态任务标记为 failed（服务重启恢复）。 */
  async failStaleGenerationJobs(teacherId?: number): Promise<void> {
    await this.ensure();
    if (teacherId) {
      await this.pool.query(
        `UPDATE generation_jobs SET status='failed', updated_at=now()
         WHERE teacher_id=$1 AND status='running'`,
        [teacherId],
      );
    } else {
      await this.pool.query(
        `UPDATE generation_jobs SET status='failed', updated_at=now() WHERE status='running'`,
      );
    }
  }

  private rowToJob(row: any): any {
    return {
      id: num(row.id),
      teacherId: num(row.teacher_id),
      status: str(row.status),
      mode: str(row.mode),
      params: jparse(row.params),
      log: str(row.log),
      inserted: jparse(row.inserted) || [],
      failures: jparse(row.failures) || [],
      insertedCount: num(row.inserted_count),
      failureCount: num(row.failure_count),
      error: str(row.error),
      createdAt: fmtDate(row.created_at),
      updatedAt: fmtDate(row.updated_at),
      finishedAt: row.finished_at ? fmtDate(row.finished_at) : null,
    };
  }

  /* ---------- 教师出题选题列表（体验2） ---------- */
  /**
   * 教师题库列表（供布置任务选题 & 题库管理）：
   * 按入库时间倒序；可选按题型/难度/语言/考级/关键词筛选。
   */
  async listTeacherQuestions(
    filter: {
      type?: string;
      difficulty?: number | string;
      language?: string;
      examRef?: string;
      keyword?: string;
      knowledgePoint?: string;
      jobId?: number | string;
      onlyNew?: boolean;
    } = {},
    teacherId: number,
  ): Promise<Question[]> {
    await this.ensure();
    const conds: string[] = [];
    const params: any[] = [teacherId];
    const P = () => params.length;
    conds.push(`status='active'`);
    conds.push(`teacher_id=$${P()}`);
    if (filter.type && filter.type !== "all") {
      params.push(filter.type);
      conds.push(`type=$${P()}`);
    }
    if (filter.difficulty && filter.difficulty !== "all" && filter.difficulty !== "0") {
      params.push(Number(filter.difficulty));
      conds.push(`difficulty=$${P()}`);
    }
    if (filter.language && filter.language !== "all") {
      if (filter.language === "cpp" || filter.language === "python") {
        params.push(filter.language);
        conds.push(`(language=$${P()} OR language='both')`);
      }
    }
    if (filter.examRef && filter.examRef !== "all" && filter.examRef !== "none") {
      // 考级标签按体系匹配：前端传体系标识（GESP-C++ / GESP-Python / CLE-C++ / CLE-Python）
      const key = filter.examRef;
      params.push(`%${key}%`);
      conds.push(`exam_ref ILIKE $${P()}`);
    } else if (filter.examRef === "none") {
      conds.push(`(exam_ref IS NULL OR exam_ref='')`);
    }
    if (filter.knowledgePoint && filter.knowledgePoint !== "all") {
      params.push(kpNormJs(filter.knowledgePoint));
      conds.push(`${kpNorm("knowledge_point")}=$${P()}`);
    }
    if (filter.keyword && filter.keyword.trim()) {
      params.push(`%${filter.keyword.trim()}%`);
      conds.push(`(title ILIKE $${P()} OR stem ILIKE $${P()} OR knowledge_point ILIKE $${P()})`);
    }
    if (filter.jobId && filter.jobId !== "all") {
      params.push(Number(filter.jobId));
      conds.push(`id IN (SELECT question_id FROM generation_job_questions WHERE job_id=$${P()})`);
    }
    if (filter.onlyNew) {
      params.push(24);
      conds.push(`created_at >= now() - interval '24 hours'`);
    }
    const r = await this.pool.query(
      `SELECT * FROM questions WHERE ${conds.join(" AND ")} ORDER BY created_at DESC, id DESC`,
      params,
    );
    return r.rows.map((row) => this.rowToQuestion(row));
  }

  async statsQuestion(id: number): Promise<{
    submit_count: number;
    correct_count: number;
  }> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT submit_count, correct_count FROM questions WHERE id=$1`,
      [id],
    );
    return r.rows[0]
      ? {
          submit_count: num(r.rows[0].submit_count),
          correct_count: num(r.rows[0].correct_count),
        }
      : { submit_count: 0, correct_count: 0 };
  }

  async bumpQuestion(id: number, isCorrect: boolean): Promise<void> {
    await this.ensure();
    const q = await this.getQuestion(id);
    if (!q) return;
    await this.pool.query(
      `UPDATE questions SET submit_count=submit_count+1,
        correct_count=correct_count+$1 WHERE id=$2`,
      [isCorrect ? 1 : 0, id],
    );
  }

  /** 家长只读报告：凭独立报告码查询，不返回学生密码、答案或登录令牌。 */
  async parentReport(code: string): Promise<any | null> {
    await this.ensure();
    const sr = await this.pool.query(
      `SELECT s.id,s.name,s.parent_code,c.name AS class_name
       FROM students s JOIN classes c ON c.id=s.class_id
       WHERE s.parent_code=$1 LIMIT 1`,
      [code.trim().toUpperCase()],
    );
    const student = sr.rows[0];
    if (!student) return null;
    const sid = num(student.id);
    const summary = await this.studentStats(sid);
    const weekly = await this.pool.query(
      `SELECT COALESCE(date_trunc('day', r.created_at), '1970-01-01')::date AS day,
              COUNT(*)::int AS total,
              SUM(CASE WHEN r.is_correct=1 THEN 1 ELSE 0 END)::int AS correct
       FROM submissions r
       WHERE r.student_id=$1 AND r.created_at >= NOW() - INTERVAL '14 days'
       GROUP BY 1 ORDER BY day ASC`,
      [sid],
    );
    const weeklyRows = weekly.rows;
    const kr = await this.pool.query(
      `SELECT COALESCE(NULLIF(q.knowledge_point,''),'未分类') AS name,
              COUNT(*)::int AS total,
              SUM(CASE WHEN r.is_correct=1 THEN 1 ELSE 0 END)::int AS correct
       FROM submissions r JOIN questions q ON q.id=r.question_id
       WHERE r.student_id=$1 GROUP BY COALESCE(NULLIF(q.knowledge_point,''),'未分类')
       ORDER BY total DESC,name ASC LIMIT 12`,
      [sid],
    );
    const rr = await this.pool.query(
      `SELECT r.id,r.type,r.result,r.is_correct,r.created_at,q.title,q.difficulty,q.knowledge_point
       FROM submissions r LEFT JOIN questions q ON q.id=r.question_id
       WHERE r.student_id=$1 ORDER BY r.id DESC LIMIT 10`,
      [sid],
    );
    const ar = await this.pool.query(
      `SELECT a.id,a.title,a.publish_at,a.deadline,a.ended,
              (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS total,
              (SELECT COUNT(*)::int FROM assignment_progress ap
               WHERE ap.assignment_id=a.id AND ap.student_id=$1 AND ap.is_correct=1) AS done
       FROM assignments a JOIN students s ON s.class_id=a.class_id
       WHERE s.id=$1 AND (a.publish_at IS NULL OR a.publish_at<=now())
       ORDER BY a.created_at DESC LIMIT 10`,
      [sid],
    );
    return {
      student: { name: str(student.name), className: str(student.class_name) },
      summary,
      weekly: weeklyRows,
      knowledge: kr.rows.map((row) => ({
        name: str(row.name), total: num(row.total), correct: num(row.correct),
        accuracy: num(row.total) ? Math.round((num(row.correct) / num(row.total)) * 100) : 0,
      })),
      records: rr.rows.map((row) => ({
        id: num(row.id), type: str(row.type), result: str(row.result),
        correct: num(row.is_correct) === 1, title: str(row.title) || "题目",
        difficulty: num(row.difficulty), knowledgePoint: str(row.knowledge_point) || "未分类",
        createdAt: new Date(row.created_at).toISOString(),
      })),
      assignments: ar.rows.map((row) => ({
        id: num(row.id), title: str(row.title), publishAt: row.publish_at ? new Date(row.publish_at).toISOString() : null,
        deadline: row.deadline ? new Date(row.deadline).toISOString() : null, ended: !!row.ended,
        total: num(row.total), done: num(row.done),
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  async parentReportByStudentId(sid: number): Promise<any | null> {
    await this.ensure();
    const sr = await this.pool.query(
      `SELECT s.parent_code FROM students s WHERE s.id=$1 LIMIT 1`,
      [sid],
    );
    if (!sr.rows.length || !sr.rows[0].parent_code) {
      // 没有 parent_code，直接构建报告
      const student = await this.getStudent(sid);
      if (!student) return null;
      return this._buildParentReport(sid, student.name, str(student.class_name));
    }
    return this.parentReport(str(sr.rows[0].parent_code));
  }

  private async _buildParentReport(sid: number, studentName: string, className: string): Promise<any> {
    const summary = await this.studentStats(sid);
    const weekly = await this.pool.query(
      `SELECT COALESCE(date_trunc('day', r.created_at), '1970-01-01')::date AS day,
              COUNT(*)::int AS total,
              SUM(CASE WHEN r.is_correct=1 THEN 1 ELSE 0 END)::int AS correct
       FROM submissions r
       WHERE r.student_id=$1 AND r.created_at >= NOW() - INTERVAL '14 days'
       GROUP BY 1 ORDER BY day ASC`,
      [sid],
    );
    const kr = await this.pool.query(
      `SELECT COALESCE(NULLIF(q.knowledge_point,''),'未分类') AS name,
              COUNT(*)::int AS total,
              SUM(CASE WHEN r.is_correct=1 THEN 1 ELSE 0 END)::int AS correct
       FROM submissions r JOIN questions q ON q.id=r.question_id
       WHERE r.student_id=$1 GROUP BY COALESCE(NULLIF(q.knowledge_point,''),'未分类')
       ORDER BY total DESC,name ASC LIMIT 12`,
      [sid],
    );
    const rr = await this.pool.query(
      `SELECT r.id,r.type,r.result,r.is_correct,r.created_at,q.title,q.difficulty,q.knowledge_point
       FROM submissions r LEFT JOIN questions q ON q.id=r.question_id
       WHERE r.student_id=$1 ORDER BY r.id DESC LIMIT 10`,
      [sid],
    );
    const ar = await this.pool.query(
      `SELECT a.id,a.title,a.publish_at,a.deadline,a.ended,
              (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS total,
              (SELECT COUNT(*)::int FROM assignment_progress ap
               WHERE ap.assignment_id=a.id AND ap.student_id=$1 AND ap.is_correct=1) AS done
       FROM assignments a JOIN students s ON s.class_id=a.class_id
       WHERE s.id=$1 AND (a.publish_at IS NULL OR a.publish_at<=now())
       ORDER BY a.created_at DESC LIMIT 10`,
      [sid],
    );
    return {
      student: { name: studentName, className },
      summary,
      weekly: weekly.rows,
      knowledge: kr.rows.map((row) => ({
        name: str(row.name), total: num(row.total), correct: num(row.correct),
        accuracy: num(row.total) ? Math.round((num(row.correct) / num(row.total)) * 100) : 0,
      })),
      records: rr.rows.map((row) => ({
        id: num(row.id), type: str(row.type), result: str(row.result),
        correct: num(row.is_correct) === 1, title: str(row.title) || "题目",
        difficulty: num(row.difficulty), knowledgePoint: str(row.knowledge_point) || "未分类",
        createdAt: new Date(row.created_at).toISOString(),
      })),
      assignments: ar.rows.map((row) => ({
        id: num(row.id), title: str(row.title), publishAt: row.publish_at ? new Date(row.publish_at).toISOString() : null,
        deadline: row.deadline ? new Date(row.deadline).toISOString() : null, ended: !!row.ended,
        total: num(row.total), done: num(row.done),
      })),
      generatedAt: new Date().toISOString(),
    };
  }
  async wrongQuestions(sid: number): Promise<any[]> {
    await this.ensure();
    const rows = await this.pool.query(
      `SELECT DISTINCT ON (s.question_id)
          s.question_id, s.type, s.result, s.created_at,
          q.title, q.stem, q.knowledge_point, q.difficulty, q.options, q.answer, q.analysis
       FROM submissions s
       JOIN questions q ON q.id = s.question_id
       WHERE s.student_id=$1 AND s.is_correct=0
       ORDER BY s.question_id, s.created_at DESC`,
      [sid],
    );
    return rows.rows.map((r) => ({
      questionId: num(r.question_id),
      type: str(r.type),
      title: str(r.title) || "题目",
      knowledgePoint: str(r.knowledge_point) || "未分类",
      difficulty: num(r.difficulty),
      lastResult: str(r.result),
      lastAttempt: new Date(r.created_at).toISOString(),
      stem: str(r.stem),
      options: r.options,
      answer: str(r.answer),
      analysis: str(r.analysis),
    }));
  }

  /* ---------- 家长手机绑定 ---------- */
  async bindParentPhone(phone: string, studentName: string, classCode: string): Promise<{ ok: boolean; error?: string; studentName?: string }> {
    await this.ensure();
    const cls = await this.pool.query(`SELECT id FROM classes WHERE code=$1`, [classCode]);
    if (!cls.rows.length) return { ok: false, error: "班级码不正确" };
    const cid = num(cls.rows[0].id);
    const st = await this.pool.query(
      `SELECT id, name, parent_phone FROM students WHERE class_id=$1 AND name=$2`,
      [cid, studentName],
    );
    if (!st.rows.length) return { ok: false, error: "该班级没有这名学生，请确认姓名" };
    const student = st.rows[0];
    if (str(student.parent_phone) && str(student.parent_phone) !== phone) {
      return { ok: false, error: "该学生已被其他手机绑定，如需更改请联系老师" };
    }
    await this.pool.query(`UPDATE students SET parent_phone=$1 WHERE id=$2`, [phone, student.id]);
    return { ok: true, studentName: str(student.name) };
  }

  async findStudentByPhone(phone: string): Promise<number | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id FROM students WHERE parent_phone=$1 LIMIT 1`, [phone],
    );
    return r.rows.length ? num(r.rows[0].id) : null;
  }

  /* ---------- 签到积分 ---------- */
  async checkIn(sid: number): Promise<{ ok: boolean; points?: number; totalPoints?: number; error?: string }> {
    await this.ensure();
    const today = new Date().toISOString().slice(0, 10);
    try {
      // 连续签到奖励：1天5分，连续3天+5，连续7天+10
      const recent = await this.pool.query(
        `SELECT check_date FROM check_ins WHERE student_id=$1 ORDER BY check_date DESC LIMIT 6`, [sid],
      );
      let bonus = 0;
      let streak = 1;
      if (recent.rows.length > 0) {
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        if (str(recent.rows[0].check_date).slice(0, 10) === yesterday) {
          streak = recent.rows.length + 1;
        }
      }
      if (streak >= 7) bonus = 10;
      else if (streak >= 3) bonus = 5;
      const points = 5 + bonus;

      await this.pool.query(
        `INSERT INTO check_ins(student_id, check_date, points) VALUES($1,$2,$3)`,
        [sid, today, points],
      );
      await this.pool.query(
        `INSERT INTO point_ledger(student_id, delta, reason) VALUES($1,$2,$3)`,
        [sid, points, `每日签到（连续${streak}天）`],
      );
      const total = await this.getPoints(sid);
      return { ok: true, points, totalPoints: total };
    } catch (e: any) {
      if (e?.code === "23505") return { ok: false, error: "今天已经签到过了" };
      throw e;
    }
  }

  async getPoints(sid: number): Promise<number> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT COALESCE(SUM(delta),0)::int AS total FROM point_ledger WHERE student_id=$1`, [sid],
    );
    return num(r.rows[0].total);
  }

  async getPointHistory(sid: number, limit = 30): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT delta, reason, created_at FROM point_ledger WHERE student_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [sid, limit],
    );
    return r.rows.map((row) => ({
      delta: num(row.delta), reason: str(row.reason),
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  async addPoints(sid: number, delta: number, reason: string): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `INSERT INTO point_ledger(student_id, delta, reason) VALUES($1,$2,$3)`,
      [sid, delta, reason],
    );
  }

  async getCheckInCalendar(sid: number, days = 30): Promise<string[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT to_char(check_date, 'YYYY-MM-DD') AS d FROM check_ins
       WHERE student_id=$1 AND check_date >= now() - interval '${days} days'
       ORDER BY check_date DESC`, [sid],
    );
    return r.rows.map((row) => str(row.d));
  }

  /* ---------- 礼品兑换 ---------- */
  async listGifts(): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT id, name, description, points_required, stock, icon, active FROM gifts WHERE active=true ORDER BY points_required ASC`,
    );
    return r.rows.map((row) => ({
      id: num(row.id), name: str(row.name), description: str(row.description),
      pointsRequired: num(row.points_required), stock: num(row.stock),
      icon: str(row.icon) || "gift", active: !!row.active,
    }));
  }

  async redeemGift(sid: number, giftId: number): Promise<{ ok: boolean; error?: string }> {
    await this.ensure();
    const g = await this.pool.query(`SELECT name, points_required, stock FROM gifts WHERE id=$1 AND active=true`, [giftId]);
    if (!g.rows.length) return { ok: false, error: "礼品不存在或已下架" };
    const gift = g.rows[0];
    const cost = num(gift.points_required);
    const total = await this.getPoints(sid);
    if (total < cost) return { ok: false, error: `积分不足，还需要 ${cost - total} 积分` };
    if (num(gift.stock) >= 0 && num(gift.stock) === 0) return { ok: false, error: "库存不足" };
    await this.pool.query("BEGIN");
    try {
      await this.pool.query(
        `INSERT INTO point_ledger(student_id, delta, reason) VALUES($1,$2,$3)`,
        [sid, -cost, `兑换礼品：${str(gift.name)}`],
      );
      await this.pool.query(
        `INSERT INTO gift_redemptions(student_id, gift_id, gift_name, points_cost, status) VALUES($1,$2,$3,$4,'pending')`,
        [sid, giftId, str(gift.name), cost],
      );
      if (num(gift.stock) >= 0) {
        await this.pool.query(`UPDATE gifts SET stock=stock-1 WHERE id=$1`, [giftId]);
      }
      await this.pool.query("COMMIT");
      return { ok: true };
    } catch (e) {
      await this.pool.query("ROLLBACK");
      throw e;
    }
  }

  async getRedemptions(sid: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT gift_name, points_cost, status, created_at FROM gift_redemptions WHERE student_id=$1 ORDER BY created_at DESC LIMIT 20`,
      [sid],
    );
    return r.rows.map((row) => ({
      giftName: str(row.gift_name), pointsCost: num(row.points_cost),
      status: str(row.status), createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  /* ---------- 提交记录 / 数据统计 ---------- */
  async addRecord(rec: {
    student_id: number;
    question_id: number;
    type: string;
    submitted: string;
    result: string;
    is_correct: number | boolean;
  }): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `INSERT INTO submissions(student_id,question_id,type,submitted,result,is_correct)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [
        rec.student_id,
        rec.question_id,
        rec.type,
        rec.submitted ?? "",
        rec.result,
        rec.is_correct ? 1 : 0,
      ],
    );
    await this.pool.query(
      `INSERT INTO stats(student_id,total_submissions,correct_count,updated_at)
       VALUES($1,1,$2,now())
       ON CONFLICT(student_id) DO UPDATE SET
         total_submissions=stats.total_submissions+1,
         correct_count=stats.correct_count+$2,
         updated_at=now()`,
      [rec.student_id, rec.is_correct ? 1 : 0],
    );
    // 答对奖励积分：编程题10分，选择/判断题3分
    if (rec.is_correct) {
      const pts = rec.type === "program" ? 10 : 3;
      await this.addPoints(rec.student_id, pts, `答对${rec.type === "program" ? "编程" : "选择"}题`);
    }
  }

  async recordsByStudent(studentId: number): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT r.id, r.question_id, r.type AS rtype, r.result, r.is_correct, r.submitted,
              q.title, q.difficulty, q.knowledge_point,
              to_char(r.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
       FROM submissions r LEFT JOIN questions q ON r.question_id=q.id
       WHERE r.student_id=$1 ORDER BY r.id DESC`,
      [studentId],
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      question_id: num(row.question_id),
      type: str(row.rtype),
      result: str(row.result),
      is_correct: num(row.is_correct),
      submitted: str(row.submitted),
      title: str(row.title),
      difficulty: num(row.difficulty),
      knowledge_point: str(row.knowledge_point) || null,
      created_at: str(row.created_at),
    }));
  }

  async solvedQuestionIds(studentId: number): Promise<Set<number>> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT DISTINCT question_id FROM submissions
       WHERE student_id=$1 AND is_correct=1`,
      [studentId],
    );
    return new Set(r.rows.map((row) => num(row.question_id)));
  }

  async hasSolved(
    studentId: number,
    questionId: number,
    correct: boolean,
  ): Promise<boolean> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT COUNT(*)::int AS c FROM submissions
       WHERE student_id=$1 AND question_id=$2 AND is_correct=$3`,
      [studentId, questionId, correct ? 1 : 0],
    );
    return r.rows[0].c > 0;
  }

  async studentStats(studentId: number): Promise<{
    total: number;
    correct: number;
    done: number;
    byType: Array<{ type: string; total: number; correct: number }>;
    byDifficulty: Array<{ difficulty: number; total: number; correct: number }>;
  }> {
    await this.ensure();
    const totalR = await this.pool.query(
      `SELECT COUNT(*)::int AS c FROM submissions WHERE student_id=$1`,
      [studentId],
    );
    const correctR = await this.pool.query(
      `SELECT COUNT(*)::int AS c FROM submissions WHERE student_id=$1 AND is_correct=1`,
      [studentId],
    );
    const doneR = await this.pool.query(
      `SELECT COUNT(DISTINCT question_id)::int AS c FROM submissions
       WHERE student_id=$1 AND is_correct=1`,
      [studentId],
    );
    const byTypeR = await this.pool.query(
      `SELECT type, COUNT(*)::int AS total, COALESCE(SUM(is_correct),0)::int AS correct
       FROM submissions WHERE student_id=$1 GROUP BY type`,
      [studentId],
    );
    const byDiffR = await this.pool.query(
      `SELECT q.difficulty AS difficulty, COUNT(*)::int AS total,
              COALESCE(SUM(r.is_correct),0)::int AS correct
       FROM submissions r LEFT JOIN questions q ON r.question_id=q.id
       WHERE r.student_id=$1 GROUP BY q.difficulty`,
      [studentId],
    );
    return {
      total: totalR.rows[0].c,
      correct: correctR.rows[0].c,
      done: doneR.rows[0].c,
      byType: byTypeR.rows.map((row) => ({
        type: str(row.type),
        total: num(row.total),
        correct: num(row.correct),
      })),
      byDifficulty: byDiffR.rows.map((row) => ({
        difficulty: num(row.difficulty),
        total: num(row.total),
        correct: num(row.correct),
      })),
    };
  }

  async classStats(classId: number): Promise<any[]> {
    await this.ensure();
    const students = await this.studentsByClass(classId);
    const out = [];
    for (const s of students) {
      const stats = await this.studentStats(s.id);
      const wrongR = await this.pool.query(
        `SELECT q.id, q.title, q.type, q.knowledge_point, COUNT(*)::int AS tries,
                COALESCE((SELECT COUNT(*)::int FROM submissions r2
                   WHERE r2.student_id=$1 AND r2.question_id=q.id AND r2.is_correct=1),0) AS solved
         FROM submissions r JOIN questions q ON r.question_id=q.id
         WHERE r.student_id=$1 AND r.is_correct=0
         GROUP BY q.id ORDER BY tries DESC LIMIT 3`,
        [s.id],
      );
      const stuckR = await this.pool.query(
        `SELECT q.id, q.title, q.type, g.level, g.stuck_rounds
         FROM tutor_states g JOIN questions q ON g.question_id=q.id
         WHERE g.student_id=$1 AND (g.stuck_rounds>=2 OR g.level>=3)
         ORDER BY g.stuck_rounds DESC LIMIT 5`,
        [s.id],
      );
      out.push({
        studentId: s.id,
        name: s.name,
        totalProblem: stats.total,
        correct: stats.correct,
        accuracy: stats.total ? Math.round((stats.correct / stats.total) * 100) : 0,
        byType: stats.byType,
        byDifficulty: stats.byDifficulty,
        wrongQuestions: wrongR.rows.map((row) => ({
          id: num(row.id),
          title: str(row.title),
          type: str(row.type),
          knowledge_point: str(row.knowledge_point) || null,
          tries: num(row.tries),
          solved: num(row.solved),
        })),
        stuckQuestions: stuckR.rows.map((row) => ({
          id: num(row.id),
          title: str(row.title),
          type: str(row.type),
          level: num(row.level),
          stuck_rounds: num(row.stuck_rounds),
        })),
      });
    }
    return out;
  }

  /* ---------- 学情分析：知识点掌握度 / 已掌握·薄弱 / 针对性练习 / 学习进度（月·季·年） ---------- */
  async learningAnalytics(
    classId: number,
    period: "month" | "quarter" | "year" | "all" = "all",
  ): Promise<any> {
    await this.ensure();
    const p = (["month", "quarter", "year", "all"] as const).includes(period) ? period : "all";
    // 时间起点（白名单拼接，安全）；all 不过滤
    const startExpr =
      p === "month"
        ? "date_trunc('month', now())"
        : p === "quarter"
          ? "date_trunc('quarter', now())"
          : p === "year"
            ? "date_trunc('year', now())"
            : null;
    const timeWhere = startExpr ? `AND r.created_at >= ${startExpr}` : "";
    // 进度表时间粒度：本月按周，其余按月
    const bucketExpr = p === "month" ? "date_trunc('week', r.created_at)" : "date_trunc('month', r.created_at)";

    const className = await this.getClassName(classId);
    const students = await this.studentsByClass(classId);

    const masteryOf = (total: number, correct: number) => {
      const accuracy = total ? Math.round((correct / total) * 100) : 0;
      const level = total === 0 ? "none" : accuracy >= 80 && total >= 3 ? "mastered" : accuracy < 60 ? "weak" : "learning";
      return { accuracy, level } as const;
    };

    // kpNorm 使用模块级函数（知识点命名归一化）
    const outStudents: any[] = [];
    for (const s of students) {
      // 期间总览
      const tot = await this.pool.query(
        `SELECT COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
         FROM submissions r WHERE r.student_id=$1 ${timeWhere}`,
        [s.id],
      );
      const total = num(tot.rows[0].total);
      const correct = num(tot.rows[0].correct);

      // 知识点掌握度
      const kp = await this.pool.query(
        `SELECT ${kpNorm("q.knowledge_point")} AS kp,
                COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
         FROM submissions r JOIN questions q ON r.question_id=q.id
         WHERE r.student_id=$1 ${timeWhere}
         GROUP BY kp ORDER BY total DESC, kp ASC`,
        [s.id],
      );
      const knowledge = kp.rows.map((row) => {
        const t = num(row.total);
        const c = num(row.correct);
        const m = masteryOf(t, c);
        return { knowledge_point: str(row.kp), total: t, correct: c, accuracy: m.accuracy, level: m.level };
      });
      const mastered = knowledge.filter((k) => k.level === "mastered").map((k) => k.knowledge_point);
      const weakList = knowledge.filter((k) => k.level === "weak");

      // 薄弱知识点的针对性练习推荐（该知识点下的在库题，按难度升序）
      const weak: any[] = [];
      for (const w of weakList) {
        const rec = await this.pool.query(
          `SELECT id, title, type, difficulty FROM questions
           WHERE status='active' AND ${kpNorm("knowledge_point")}=$1
           ORDER BY difficulty ASC, id ASC LIMIT 3`,
          [w.knowledge_point],
        );
        weak.push({
          knowledge_point: w.knowledge_point,
          accuracy: w.accuracy,
          total: w.total,
          recommend: rec.rows.map((r) => ({
            id: num(r.id),
            title: str(r.title),
            type: str(r.type),
            difficulty: num(r.difficulty),
          })),
        });
      }

      // 学习进度表（时间序列）
      const tl = await this.pool.query(
        `SELECT ${bucketExpr} AS bucket, COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
         FROM submissions r WHERE r.student_id=$1 ${timeWhere}
         GROUP BY bucket ORDER BY bucket ASC`,
        [s.id],
      );
      const timeline = tl.rows.map((row) => {
        const t = num(row.total);
        const c = num(row.correct);
        return {
          bucket: str(row.bucket),
          total: t,
          correct: c,
          accuracy: t ? Math.round((c / t) * 100) : 0,
        };
      });

      outStudents.push({
        studentId: s.id,
        name: s.name,
        totalSubmissions: total,
        correct,
        accuracy: total ? Math.round((correct / total) * 100) : 0,
        knowledge,
        mastered,
        weak,
        timeline,
      });
    }

    // 班级整体知识点掌握度
    const ck = await this.pool.query(
      `SELECT ${kpNorm("q.knowledge_point")} AS kp,
              COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
       FROM submissions r JOIN questions q ON r.question_id=q.id
       JOIN students st ON r.student_id=st.id
       WHERE st.class_id=$1 ${timeWhere}
       GROUP BY kp ORDER BY total DESC, kp ASC`,
      [classId],
    );
    const classKnowledge = ck.rows.map((row) => {
      const t = num(row.total);
      const c = num(row.correct);
      const m = masteryOf(t, c);
      return { knowledge_point: str(row.kp), total: t, correct: c, accuracy: m.accuracy, level: m.level };
    });

    const sumTotal = outStudents.reduce((a, b) => a + b.totalSubmissions, 0);
    const sumCorrect = outStudents.reduce((a, b) => a + b.correct, 0);
    const summary = {
      totalSubmissions: sumTotal,
      correct: sumCorrect,
      accuracy: sumTotal ? Math.round((sumCorrect / sumTotal) * 100) : 0,
      activeStudents: outStudents.filter((s) => s.totalSubmissions > 0).length,
      masteredCount: outStudents.reduce((a, b) => a + b.mastered.length, 0),
      weakCount: outStudents.reduce((a, b) => a + b.weak.length, 0),
    };

    // 课程体系统计分布：常规课 / 考级·集训 / 比赛（按题目 exam_sys 归类）
    const cd = await this.pool.query(
      `SELECT CASE
                WHEN q.exam_sys IS NULL OR q.exam_sys='' OR q.exam_sys='none' THEN 'regular'
                WHEN q.exam_sys IN (${CONTEST_SYSTEMS_SQL}) THEN 'contest'
                ELSE 'exam' END AS category,
              COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
       FROM submissions r JOIN questions q ON r.question_id=q.id
       JOIN students st ON r.student_id=st.id
       WHERE st.class_id=$1 ${timeWhere}
       GROUP BY category`,
      [classId],
    );
    const catMap: Record<string, { total: number; correct: number }> = {};
    for (const row of cd.rows) {
      catMap[str(row.category)] = { total: num(row.total), correct: num(row.correct) };
    }
    const categoryDistribution = (["regular", "exam", "contest"] as const).map((cat) => {
      const t = catMap[cat]?.total || 0;
      const c = catMap[cat]?.correct || 0;
      return { category: cat, total: t, correct: c, accuracy: t ? Math.round((c / t) * 100) : 0 };
    });

    return { className, period: p, students: outStudents, classKnowledge, summary, categoryDistribution };
  }

  /* ---------- 管理员全局看板（只读，查全库，不带 teacher_id 过滤） ---------- */
  async adminOverview(): Promise<any> {
    await this.ensure();
    const [teacher, cls, stu, q, sub, asg, asgActive] = await Promise.all([
      this.pool.query(`SELECT COUNT(*)::int c FROM teachers`),
      this.pool.query(`SELECT COUNT(*)::int c FROM classes`),
      this.pool.query(`SELECT COUNT(*)::int c FROM students`),
      this.pool.query(`SELECT COUNT(*)::int c FROM questions WHERE status='active'`),
      this.pool.query(`SELECT COUNT(*)::int c FROM submissions`),
      this.pool.query(`SELECT COUNT(*)::int c FROM assignments`),
      this.pool.query(`SELECT COUNT(*)::int c FROM assignments WHERE ended=false AND (deadline IS NULL OR deadline > now())`),
    ]);
    const [activeToday, activeWeek] = await Promise.all([
      this.pool.query(
        `SELECT COUNT(DISTINCT student_id)::int c FROM submissions WHERE created_at >= now()::date`,
      ),
      this.pool.query(
        `SELECT COUNT(DISTINCT student_id)::int c FROM submissions
         WHERE created_at >= now() - interval '7 days'`,
      ),
    ]);
    return {
      teacherCount: num(teacher.rows[0].c),
      classCount: num(cls.rows[0].c),
      studentCount: num(stu.rows[0].c),
      questionCount: num(q.rows[0].c),
      totalSubmissions: num(sub.rows[0].c),
      totalAssignments: num(asg.rows[0].c),
      activeAssignments: num(asgActive.rows[0].c),
      activeToday: num(activeToday.rows[0].c),
      activeWeek: num(activeWeek.rows[0].c),
    };
  }

  async adminTeacherRoster(): Promise<any[]> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT t.id, t.username, t.name, t.active,
              (SELECT COUNT(*)::int FROM classes c WHERE c.teacher_id=t.id) AS class_count,
              (SELECT COUNT(*)::int FROM students s JOIN classes c ON c.teacher_id=t.id AND s.class_id=c.id) AS student_count,
              (SELECT COUNT(*)::int FROM questions q WHERE q.teacher_id=t.id AND q.status='active') AS question_count,
              (SELECT MAX(created_at)::text FROM questions q WHERE q.teacher_id=t.id) AS last_question_at,
              (SELECT MAX(sub.created_at)::text FROM submissions sub
                 JOIN questions q2 ON q2.id=sub.question_id
                 WHERE q2.teacher_id=t.id) AS last_activity_at
       FROM teachers t ORDER BY t.id ASC`,
    );
    return r.rows.map((row) => ({
      id: num(row.id),
      username: str(row.username),
      name: str(row.name),
      active: !!row.active,
      classCount: num(row.class_count),
      studentCount: num(row.student_count),
      questionCount: num(row.question_count),
      lastQuestionAt: row.last_question_at ? String(row.last_question_at) : null,
      lastActivityAt: row.last_activity_at ? String(row.last_activity_at) : null,
    }));
  }

  async adminTeacherDetail(teacherId: number): Promise<any | null> {
    await this.ensure();
    const teacher = await this.getTeacher(teacherId);
    if (!teacher) return null;
    const clsR = await this.pool.query(
      `SELECT c.id, c.name, c.code,
              (SELECT COUNT(*)::int FROM students s WHERE s.class_id=c.id) AS student_count
       FROM classes c WHERE c.teacher_id=$1 ORDER BY c.id ASC`,
      [teacherId],
    );
    const classes = [];
    for (const c of clsR.rows) {
      const stats = await this.classStats(num(c.id));
      classes.push({ id: num(c.id), name: str(c.name), code: c.code ? str(c.code) : null, studentCount: num(c.student_count), stats });
    }
    const qR = await this.pool.query(
      `SELECT id, title, type, language, difficulty, knowledge_point, created_at
       FROM questions WHERE teacher_id=$1 AND status='active' ORDER BY id ASC`,
      [teacherId],
    );
    const aR = await this.pool.query(
      `SELECT a.id, a.title, a.deadline, a.ended, a.class_id, c.name AS class_name,
              (SELECT COUNT(*)::int FROM assignment_items ai WHERE ai.assignment_id=a.id) AS item_count,
              (SELECT COUNT(*)::int FROM students s WHERE s.class_id=a.class_id) AS student_count,
              (SELECT COUNT(DISTINCT student_id)::int FROM assignment_progress ap WHERE ap.assignment_id=a.id) AS submitted,
              (SELECT COALESCE(AVG(d.done),0) FROM (
                 SELECT s.id, COALESCE((SELECT COUNT(DISTINCT ap.question_id)::float
                     FROM assignment_progress ap WHERE ap.assignment_id=a.id AND ap.student_id=s.id AND ap.is_correct=1),0) AS done
                 FROM students s WHERE s.class_id=a.class_id) d) AS avg_done
       FROM assignments a JOIN classes c ON c.id=a.class_id
       WHERE a.teacher_id=$1 ORDER BY a.id DESC LIMIT 15`,
      [teacherId],
    );
    const rqR = await this.pool.query(
      `SELECT id, title, type, language, difficulty, exam_ref, created_at
       FROM questions WHERE teacher_id=$1 AND status='active' ORDER BY id DESC LIMIT 15`,
      [teacherId],
    );
    return {
      teacher: { id: teacher.id, name: teacher.name, username: teacher.username, active: !!teacher.active },
      classes,
      questions: qR.rows.map((row) => ({
        id: num(row.id),
        title: str(row.title),
        type: str(row.type),
        language: str(row.language),
        difficulty: num(row.difficulty),
        knowledge_point: str(row.knowledge_point),
        createdAt: String(row.created_at),
      })),
      assignments: aR.rows.map((row) => {
        const items = Math.max(1, num(row.item_count));
        const rate = Math.max(0, Math.min(100, Math.round((num(row.avg_done) / items) * 100)));
        return {
          id: num(row.id),
          title: str(row.title),
          className: str(row.class_name),
          classId: num(row.class_id),
          itemCount: items,
          studentCount: num(row.student_count),
          submitted: num(row.submitted),
          deadline: row.deadline ? String(row.deadline) : null,
          ended: !!row.ended,
          completionRate: rate,
        };
      }),
      recentQuestions: rqR.rows.map((row) => ({
        id: num(row.id),
        title: str(row.title),
        type: str(row.type),
        language: str(row.language),
        difficulty: num(row.difficulty),
        examRef: row.exam_ref ? str(row.exam_ref) : null,
        createdAt: String(row.created_at),
      })),
    };
  }

  async adminQuestionsGrid(): Promise<any[]> {
    await this.ensure();
    const qR = await this.pool.query(
      `SELECT q.id, q.title, q.type, q.language, q.difficulty, q.knowledge_point, q.created_at,
              t.id AS teacher_id, t.name AS teacher_name,
              q.submit_count, q.correct_count
       FROM questions q LEFT JOIN teachers t ON t.id=q.teacher_id
       WHERE q.status='active' ORDER BY q.id ASC`,
    );
    const clsR = await this.pool.query(
      `SELECT c.id, c.name, c.teacher_id,
              (SELECT COUNT(*)::int FROM students s WHERE s.class_id=c.id) AS student_count
       FROM classes c ORDER BY c.id ASC`,
    );
    const classes = new Map<number, { id: number; name: string; teacherId: number | null; studentCount: number }>();
    for (const c of clsR.rows) {
      classes.set(num(c.id), {
        id: num(c.id),
        name: str(c.name),
        teacherId: c.teacher_id != null ? num(c.teacher_id) : null,
        studentCount: num(c.student_count),
      });
    }
    const aggR = await this.pool.query(
      `SELECT s.class_id AS class_id, r.question_id AS question_id,
              COUNT(DISTINCT r.student_id)::int AS attempted,
              COUNT(*)::int AS tries,
              COALESCE(SUM(r.is_correct),0)::int AS correct
       FROM submissions r JOIN students s ON s.id=r.student_id
       GROUP BY s.class_id, r.question_id`,
    );
    const byQ = new Map<number, any[]>();
    for (const row of aggR.rows) {
      const qid = num(row.question_id);
      const list = byQ.get(qid) || [];
      list.push({
        classId: num(row.class_id),
        attempted: num(row.attempted),
        tries: num(row.tries),
        correct: num(row.correct),
      });
      byQ.set(qid, list);
    }
    return qR.rows.map((row) => {
      const qid = num(row.id);
      const classRows = (byQ.get(qid) || [])
        .map((c) => {
          const cls = classes.get(c.classId);
          if (!cls) return null;
          const accuracy = c.tries ? Math.round((c.correct / c.tries) * 100) : 0;
          const coverage = cls.studentCount
            ? Math.round((c.attempted / cls.studentCount) * 100)
            : 0;
          return {
            classId: cls.id,
            className: cls.name,
            studentCount: cls.studentCount,
            attempted: c.attempted,
            coverage,
            accuracy,
          };
        })
        .filter(Boolean);
      return {
        id: qid,
        title: str(row.title),
        type: str(row.type),
        language: str(row.language),
        difficulty: num(row.difficulty),
        knowledge_point: str(row.knowledge_point),
        createdAt: String(row.created_at),
        teacherId: row.teacher_id != null ? num(row.teacher_id) : null,
        teacherName: row.teacher_name ? str(row.teacher_name) : "未归属",
        submitCount: num(row.submit_count),
        correctCount: num(row.correct_count),
        overallAccuracy: row.submit_count ? Math.round((num(row.correct_count) / num(row.submit_count)) * 100) : 0,
        classes: classRows,
      };
    });
  }

  /** 管理员班级下钻：只读查看某班完整做题情况（复用 classStats 口径） */
  async adminClassOverview(classId: number): Promise<any | null> {
    await this.ensure();
    const className = await this.getClassName(classId);
    if (!className) return null;
    const students = await this.classStats(classId);
    const allR = await this.pool.query(
      `SELECT COUNT(*)::int AS t, COALESCE(SUM(is_correct),0)::int AS c
       FROM submissions r JOIN students s ON s.id=r.student_id WHERE s.class_id=$1`,
      [classId],
    );
    const solved = students.filter((s) => s.totalProblem > 0).length;
    return {
      className,
      students,
      summary: {
        total: students.length,
        allSolved: solved,
        solvedStudents: students.filter((s) => s.accuracy >= 60).length,
        overallAccuracy: allR.rows[0].t
          ? Math.round((num(allR.rows[0].c) / num(allR.rows[0].t)) * 100)
          : 0,
      },
    };
  }

  raw(): never {
    throw new Error(
      "raw sqlite API 已废弃：请改用异步方法（getStore().xxx() 并 await）。",
    );
  }

  /* ---------- 助教状态 ---------- */
  async getGuidance(
    studentId: number,
    questionId: number,
  ): Promise<any | null> {
    await this.ensure();
    const r = await this.pool.query(
      `SELECT level, stuck_rounds, history FROM tutor_states
       WHERE student_id=$1 AND question_id=$2`,
      [studentId, questionId],
    );
    if (!r.rows[0]) return null;
    const row = r.rows[0];
    return {
      level: num(row.level),
      stuck_rounds: num(row.stuck_rounds),
      history: jparse(row.history) ?? [],
    };
  }

  async upsertGuidance(
    studentId: number,
    questionId: number,
    level: number,
    stuckRounds: number,
    history: any[],
  ): Promise<void> {
    await this.ensure();
    await this.pool.query(
      `INSERT INTO tutor_states(student_id,question_id,level,stuck_rounds,history,updated_at)
       VALUES($1,$2,$3,$4,$5,now())
       ON CONFLICT(student_id,question_id) DO UPDATE SET
         level=excluded.level,
         stuck_rounds=excluded.stuck_rounds,
         history=excluded.history,
         updated_at=now()`,
      [
        studentId,
        questionId,
        level,
        stuckRounds,
        JSON.stringify(history),
      ],
    );
  }
}

/* ------------------------- 示例种子题目 ------------------------- */
function getSampleQuestions(): Array<Partial<InsertQuestionInput> & {
  stem: string;
  answer: string;
  difficulty: number;
  type: string;
}> {
  return [
    {
      type: "choice",
      language: "both",
      knowledge_point: "输入输出与运算",
      difficulty: 1,
      title: "买糖果",
      stem: "**题目**：小明有 3 颗糖，老师又给了他 2 颗，小明现在一共有几颗糖？",
      options: ["A: 5", "B: 3", "C: 6", "D: 1"],
      answer: "A",
      analysis:
        "把 3 和 2 加起来得到 5。B 是只数了原来的 3 颗、忘了加 2；C 是把加法当成了乘法（3×2=6）；D 是混淆了加和减。",
    },
    {
      type: "multi",
      language: "both",
      knowledge_point: "输入输出与运算",
      difficulty: 1,
      title: "运算符号多选",
      stem: "**多选**：在 Python 中，哪些符号可以直接表示算术运算？",
      options: ["A. + 加法", "B. - 减法", "C. * 乘法", "D. = 赋值"],
      answer: "A,B,C",
      analysis: "A、B、C 分别表示加、减、乘；D 的单个等号表示赋值，不是算术运算。",
    },
    {
      type: "judge",
      language: "both",
      knowledge_point: "变量与赋值",
      difficulty: 1,
      title: "赋值判断",
      stem: "**判断**：下面说法对吗？\n\n`a = 5` 的作用是把数字 5 保存到名叫 a 的变量里。",
      answer: "true",
      analysis:
        "对的。等号在这里是赋值——把右边的值放进左边的变量盒子。要注意区分赋值(=`=`)和比较(`==`)。",
    },
    {
      type: "program",
      language: "python",
      knowledge_point: "输入输出",
      difficulty: 1,
      title: "打招呼",
      stem:
        "**题目**：输入一个小朋友的名字 `name`，请输出 `你好，<名字>！`\n\n**输入格式**\n一行：一个名字（比如 `小明`）\n\n**输出格式**\n一行：`你好，名字！`\n\n**样例**\n输入：\n```\n小明\n```\n输出：\n```\n你好，小明！\n```",
      answer: "",
      analysis: "练习 input 与 print 的配合。",
      reference_code: "name = input()\nprint('你好，' + name + '！')",
      test_cases: [
        { input: "小明", output: "你好，小明！" },
        { input: "小红", output: "你好，小红！" },
      ],
      time_limit_ms: 1000,
      memory_limit_mb: 256,
    },
    {
      type: "program",
      language: "cpp",
      knowledge_point: "循环",
      difficulty: 2,
      title: "累加求和",
      stem:
        "**题目**：输入一个整数 `n`，输出 `1+2+...+n` 的和。\n\n**输入格式**\n一行一个整数 n（1≤n≤100）。\n\n**输出格式**\n一行一个整数，表示和。\n\n**样例**\n输入：\n```\n5\n```\n输出：\n```\n15\n```",
      answer: "",
      analysis: "练习单层循环累加。",
      reference_code:
        "#include <iostream>\nusing namespace std;\nint main(){ int n; cin>>n; int s=0; for(int i=1;i<=n;i++) s+=i; cout<<s<<endl; return 0; }",
      test_cases: [
        { input: "5", output: "15" },
        { input: "1", output: "1" },
        { input: "100", output: "5050" },
      ],
      time_limit_ms: 1000,
      memory_limit_mb: 256,
    },
  ];
}

/* ------------------------- 对外导出 ------------------------- */
let _store: Store | null = null;
export function getStore(): Store {
  if (!_store) _store = new Store();
  return _store;
}

/**
 * 服务端数据隔离：校验某学生是否可看到/作答某题。
 * 可见规则（第十轮可见性功能）：
 *   题 visibility='public'（老师放入自由练习池）→ 可见；
 *   或 该题出现在该学生所在班级任意任务的 assignment_items 中（布置过即可见/复习）→ 可见；
 *   其余 private 题不可见。
 */
export async function canStudentSeeQuestion(
  studentId: number,
  questionId: number,
): Promise<boolean> {
  const store = getStore();
  const q = await store.getQuestion(questionId);
  if (!q) return false;
  if (q.visibility === "public") return true;
  return store.isQuestionInStudentAssignments(studentId, questionId);
}