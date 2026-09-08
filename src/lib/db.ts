import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * SQLite 数据访问层（服务端专用，禁止在客户端引入）。
 * 统一为 OJ 系统提供持久化，判题 / 出题 / 助教三个服务模块均通过本层读写数据。
 */
export type QuestionType = "choice" | "judge" | "program";
export type Language = "cpp" | "python" | "both";

export interface Question {
  id: number;
  type: QuestionType;
  language: string;
  knowledge_point: string;
  difficulty: number;
  title: string;
  stem: string;
  options: string[];
  answer: string;
  analysis: string;
  reference_code: string;
  test_cases: TestCase[];
  time_limit_ms: number;
  memory_limit_mb: number;
  submit_count: number;
  correct_count: number;
  created_at: string;
}

export interface TestCase {
  input: string;
  output: string;
}

function resolveDbPath(): string {
  return path.join(process.cwd(), "data", "oj.db");
}

function ensureDir(p: string) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
}

export class Store {
  private db: Database.Database;

  constructor(filePath = resolveDbPath()) {
    ensureDir(filePath);
    this.db = new Database(filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.migrate();
    this.seed();
  }

  raw() {
    return this.db;
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS classes(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE TABLE IF NOT EXISTS students(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        password TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
      CREATE TABLE IF NOT EXISTS questions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'both',
        knowledge_point TEXT DEFAULT '',
        difficulty INTEGER NOT NULL CHECK(difficulty BETWEEN 1 AND 5),
        title TEXT DEFAULT '',
        stem TEXT NOT NULL,
        options TEXT,
        answer TEXT NOT NULL,
        analysis TEXT DEFAULT '',
        reference_code TEXT DEFAULT '',
        test_cases TEXT,
        time_limit_ms INTEGER DEFAULT 1000,
        memory_limit_mb INTEGER DEFAULT 256,
        submit_count INTEGER DEFAULT 0,
        correct_count INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE INDEX IF NOT EXISTS idx_questions_type ON questions(type);
      CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON questions(difficulty);
      CREATE TABLE IF NOT EXISTS records(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        submitted TEXT DEFAULT '',
        result TEXT NOT NULL,
        is_correct INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE INDEX IF NOT EXISTS idx_records_student ON records(student_id);
      CREATE INDEX IF NOT EXISTS idx_records_question ON records(question_id);
      CREATE TABLE IF NOT EXISTS guidance(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        question_id INTEGER NOT NULL,
        level INTEGER NOT NULL DEFAULT 0,
        stuck_rounds INTEGER NOT NULL DEFAULT 0,
        history TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        UNIQUE(student_id, question_id)
      );
      CREATE TABLE IF NOT EXISTS settings(
        key TEXT PRIMARY KEY,
        value TEXT
      );
    `);
  }

  private seed() {
    const settingRows = this.db
      .prepare("SELECT COUNT(*) AS c FROM settings")
      .get() as { c: number };
    if (settingRows.c === 0) {
      this.setSetting(
        "teacher_password_hash",
        hashPassword(process.env.TEACHER_PASSWORD || "teacher123"),
      );
    }
    const qc = this.db.prepare("SELECT COUNT(*) AS c FROM questions").get() as {
      c: number;
    };
    if (qc.c === 0) {
      // 预置少量示例题，保证页面初始有内容可体验
      const samples = getSampleQuestions();
      const ins = this.db.prepare(`INSERT INTO questions
        (type,language,knowledge_point,difficulty,title,stem,options,answer,analysis,reference_code,test_cases,time_limit_ms,memory_limit_mb)
        VALUES (@type,@language,@knowledge_point,@difficulty,@title,@stem,@options,@answer,@analysis,@reference_code,@test_cases,@time_limit_ms,@memory_limit_mb)`);
      const tx = this.db.transaction(() => {
        for (const s of samples) {
          ins.run({
            ...s,
            options: s.options ? JSON.stringify(s.options) : null,
            test_cases: s.test_cases
              ? JSON.stringify(s.test_cases)
              : null,
          });
        }
      });
      tx();
    }
    // 首次运行：建一个演示班级与若干学生（默认密码 123456），保证可立即体验
    const cc = this.db.prepare("SELECT COUNT(*) AS c FROM classes").get() as {
      c: number;
    };
    if (cc.c === 0) {
      const info = this.createClass("启蒙一班 · 演示班");
      const cid = Number(info.lastInsertRowid);
      for (const nm of ["小阳", "小宇", "小涵", "小艺"]) {
        this.addStudent(cid, nm, hashPassword("123456"));
      }
    }
  }

  // ---------- settings ----------
  setSetting(key: string, value: string) {
    this.db
      .prepare(
        "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(key, value);
  }
  getSetting(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM settings WHERE key=?").get(
      key,
    ) as { value: string } | undefined;
    return row ? row.value : null;
  }

  // ---------- classes ----------
  listClasses() {
    return this.db
      .prepare("SELECT * FROM classes ORDER BY created_at ASC")
      .all() as ClassRow[];
  }
  createClass(name: string) {
    return this.db.prepare("INSERT INTO classes(name) VALUES(?)").run(name);
  }
  deleteClass(id: number) {
    this.db
      .prepare("DELETE FROM students WHERE class_id=?")
      .run(id);
    this.db.prepare("DELETE FROM classes WHERE id=?").run(id);
  }

  // ---------- students ----------
  studentsByClass(classId: number) {
    return this.db
      .prepare(
        "SELECT * FROM students WHERE class_id=? ORDER BY id ASC",
      )
      .all(classId) as StudentRow[];
  }
  getStudent(id: number): StudentRow | undefined {
    return this.db.prepare("SELECT * FROM students WHERE id=?").get(id) as
      | StudentRow
      | undefined;
  }
  getStudentByName(classId: number, name: string) {
    return this.db
      .prepare("SELECT * FROM students WHERE class_id=? AND name=?")
      .get(classId, name) as StudentRow | undefined;
  }
  addStudent(classId: number, name: string, password: string) {
    return this.db
      .prepare("INSERT INTO students(class_id,name,password) VALUES(?,?,?)")
      .run(classId, name, password);
  }
  removeStudent(id: number) {
    this.db.prepare("DELETE FROM guidance WHERE student_id=?").run(id);
    this.db.prepare("DELETE FROM records WHERE student_id=?").run(id);
    this.db.prepare("DELETE FROM students WHERE id=?").run(id);
  }

  // ---------- questions ----------
  insertQuestion(q: Partial<Question> & { stem: string; answer: string }) {
    return this.db
      .prepare(`INSERT INTO questions
        (type,language,knowledge_point,difficulty,title,stem,options,answer,analysis,reference_code,test_cases,time_limit_ms,memory_limit_mb)
        VALUES (@type,@language,@knowledge_point,@difficulty,@title,@stem,@options,@answer,@analysis,@reference_code,@test_cases,@time_limit_ms,@memory_limit_mb)`)
      .run({
        type: q.type ?? "choice",
        language: q.language ?? "both",
        knowledge_point: q.knowledge_point ?? "",
        difficulty: q.difficulty ?? 1,
        title: q.title ?? "",
        stem: q.stem,
        options: q.options ? JSON.stringify(q.options) : null,
        answer: q.answer,
        analysis: q.analysis ?? "",
        reference_code: q.reference_code ?? "",
        test_cases: q.test_cases ? JSON.stringify(q.test_cases) : null,
        time_limit_ms: q.time_limit_ms ?? 1000,
        memory_limit_mb: q.memory_limit_mb ?? 256,
      });
  }
  getQuestion(id: number) {
    const row = this.db
      .prepare("SELECT * FROM questions WHERE id=? AND status='active'")
      .get(id) as RowObj | undefined;
    return row ? this.rowToQuestion(row) : undefined;
  }
  listQuestions(filter?: {
    type?: string;
    difficulty?: number;
    knowledge_point?: string;
    language?: string;
  }) {
    const where: string[] = ["status='active'"];
    const params: unknown[] = [];
    if (filter?.type && filter.type !== "all") {
      where.push("type=?");
      params.push(filter.type);
    }
    if (filter?.difficulty) {
      where.push("difficulty=?");
      params.push(filter.difficulty);
    }
    if (filter?.knowledge_point && filter.knowledge_point !== "all") {
      where.push("knowledge_point=?");
      params.push(filter.knowledge_point);
    }
    if (filter?.language && filter.language !== "all") {
      where.push("(language=? OR language='both')");
      params.push(filter.language);
    }
    const rows = this.db
      .prepare(
        `SELECT * FROM questions WHERE ${where.join(
          " AND ",
        )} ORDER BY difficulty ASC, id ASC`,
      )
      .all(...params) as RowObj[];
    return rows.map((r) => this.rowToQuestion(r));
  }
  deleteQuestion(id: number) {
    this.db.prepare("UPDATE questions SET status='deleted' WHERE id=?").run(id);
  }
  bumpQuestion(id: number, correct: boolean) {
    const q = this.getQuestion(id);
    if (q) {
      this.db
        .prepare(
          "UPDATE questions SET submit_count=submit_count+1, correct_count=correct_count+? WHERE id=?",
        )
        .run(correct ? 1 : 0, id);
    }
  }
  statsQuestion(id: number) {
    const s = this.db
      .prepare("SELECT submit_count, correct_count FROM questions WHERE id=?")
      .get(id) as { submit_count: number; correct_count: number } | undefined;
    return { submit_count: s?.submit_count ?? 0, correct_count: s?.correct_count ?? 0 };
  }

  private rowToQuestion(r: RowObj): Question {
    return {
      id: r.id,
      type: r.type as QuestionType,
      language: r.language,
      knowledge_point: r.knowledge_point ?? "",
      difficulty: r.difficulty,
      title: r.title ?? "",
      stem: r.stem,
      options: r.options ? (JSON.parse(r.options) as string[]) : [],
      answer: r.answer,
      analysis: r.analysis ?? "",
      reference_code: r.reference_code ?? "",
      test_cases: r.test_cases ? (JSON.parse(r.test_cases) as TestCase[]) : [],
      time_limit_ms: r.time_limit_ms,
      memory_limit_mb: r.memory_limit_mb,
      submit_count: r.submit_count,
      correct_count: r.correct_count,
      created_at: r.created_at,
    };
  }

  // ---------- records ----------
  addRecord(rec: {
    student_id: number;
    question_id: number;
    type: string;
    submitted: string;
    result: string;
    is_correct: number;
  }) {
    return this.db
      .prepare(
        "INSERT INTO records(student_id,question_id,type,submitted,result,is_correct) VALUES(?,?,?,?,?,?)",
      )
      .run(
        rec.student_id,
        rec.question_id,
        rec.type,
        rec.submitted,
        rec.result,
        rec.is_correct,
      );
  }
  recordsByStudent(studentId: number) {
    return this.db
      .prepare(
        `SELECT r.*, q.title, q.type AS qtype, q.difficulty, q.knowledge_point
         FROM records r LEFT JOIN questions q ON r.question_id=q.id
         WHERE r.student_id=? ORDER BY r.id DESC LIMIT 200`,
      )
      .all(studentId) as Array<RecordRow & { title?: string; difficulty?: number; knowledge_point?: string }>;
  }
  studentStats(studentId: number) {
    const total = this.db
      .prepare("SELECT COUNT(*) AS c FROM records WHERE student_id=?")
      .get(studentId) as { c: number };
    const correct = this.db
      .prepare("SELECT COUNT(*) AS c FROM records WHERE student_id=? AND is_correct=1")
      .get(studentId) as { c: number };
    const byType = this.db
      .prepare(
        "SELECT type, COUNT(*) AS cnt, SUM(is_correct) AS correct FROM records WHERE student_id=? GROUP BY type",
      )
      .all(studentId) as Array<{ type: string; cnt: number; correct: number }>;
    const byDifficulty = this.db
      .prepare(
        `SELECT q.difficulty AS difficulty, COUNT(*) AS cnt, SUM(r.is_correct) AS correct
         FROM records r LEFT JOIN questions q ON r.question_id=q.id
         WHERE r.student_id=? GROUP BY q.difficulty`,
      )
      .all(studentId) as Array<{ difficulty: number; cnt: number; correct: number }>;
    return { total: total.c, correct: correct.c, byType, byDifficulty };
  }
  hasSolved(studentId: number, questionId: number, correct = true) {
    const row = this.db
      .prepare(
        "SELECT COUNT(*) AS c FROM records WHERE student_id=? AND question_id=? AND is_correct=?",
      )
      .get(studentId, questionId, correct ? 1 : 0) as { c: number };
    return row.c > 0;
  }
  solvedQuestionIds(studentId: number) {
    const rows = this.db
      .prepare(
        "SELECT DISTINCT question_id FROM records WHERE student_id=? AND is_correct=1",
      )
      .all(studentId) as Array<{ question_id: number }>;
    return new Set(rows.map((r) => r.question_id));
  }

  // ---------- guidance ----------
  getGuidance(studentId: number, questionId: number) {
    const row = this.db
      .prepare(
        "SELECT * FROM guidance WHERE student_id=? AND question_id=?",
      )
      .get(studentId, questionId) as GuidedRow | undefined;
    return row;
  }
  upsertGuidance(
    studentId: number,
    questionId: number,
    level: number,
    stuck: number,
    history: { role: string; content: string }[],
  ) {
    this.db
      .prepare(
        `INSERT INTO guidance(student_id,question_id,level,stuck_rounds,history,updated_at)
         VALUES(?,?,?,?,?,datetime('now','localtime'))
         ON CONFLICT(student_id,question_id) DO UPDATE SET
           level=excluded.level,
           stuck_rounds=excluded.stuck_rounds,
           history=excluded.history,
           updated_at=datetime('now','localtime')`,
      )
      .run(studentId, questionId, level, stuck, JSON.stringify(history));
  }

  // ---------- teacher analytics ----------
  classStats(classId: number) {
    const students = this.studentsByClass(classId);
    return students.map((s) => {
      const stats = this.studentStats(s.id);
      const wrong = this.db
        .prepare(
          `SELECT q.id, q.title, q.type, q.knowledge_point, COUNT(*) AS tries,
                  (SELECT COUNT(*) FROM records r2 WHERE r2.student_id=? AND r2.question_id=q.id AND r2.is_correct=1) AS solved
           FROM records r JOIN questions q ON r.question_id=q.id
           WHERE r.student_id=? AND r.is_correct=0
           GROUP BY q.id ORDER BY tries DESC LIMIT 3`,
        )
        .all(s.id, s.id) as Array<{
        id: number;
        title: string;
        type: string;
        knowledge_point: string;
        tries: number;
        solved: number;
      }>;
      // 卡题统计：多次求助（guidance level>=1 或 stuck_rounds>=1）或多次失败
      const stuckQs = this.db
        .prepare(
          `SELECT q.id, q.title, q.type, g.level, g.stuck_rounds
           FROM guidance g JOIN questions q ON g.question_id=q.id
           WHERE g.student_id=? AND (g.stuck_rounds>=2 OR g.level>=3)
           ORDER BY g.stuck_rounds DESC LIMIT 5`,
        )
        .all(s.id) as Array<{
        id: number;
        title: string;
        type: string;
        level: number;
        stuck_rounds: number;
      }>;
      return {
        studentId: s.id,
        name: s.name,
        totalProblem: stats.total,
        correct: stats.correct,
        accuracy: stats.total
          ? Math.round((stats.correct / stats.total) * 100)
          : 0,
        byType: stats.byType,
        byDifficulty: stats.byDifficulty,
        wrongQuestions: wrong,
        stuckQuestions: stuckQs,
      };
    });
  }
}

// ---------- row types ----------
interface ClassRow {
  id: number;
  name: string;
  created_at: string;
}
interface StudentRow {
  id: number;
  class_id: number;
  name: string;
  password: string;
  created_at: string;
}
interface RowObj {
  id: number;
  type: string;
  language: string;
  knowledge_point: string | null;
  difficulty: number;
  title: string | null;
  stem: string;
  options: string | null;
  answer: string;
  analysis: string | null;
  reference_code: string | null;
  test_cases: string | null;
  time_limit_ms: number;
  memory_limit_mb: number;
  submit_count: number;
  correct_count: number;
  created_at: string;
}
interface RecordRow {
  id: number;
  student_id: number;
  question_id: number;
  type: string;
  submitted: string;
  result: string;
  is_correct: number;
  created_at: string;
}
interface GuidedRow {
  id: number;
  student_id: number;
  question_id: number;
  level: number;
  stuck_rounds: number;
  history: string;
}

// ---------- password (scrypt) ----------
import crypto from "crypto";

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 32).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(test));
}

// ---------- singleton ----------
let _store: Store | null = null;
export function getStore(): Store {
  if (!_store) _store = new Store();
  return _store;
}

// ---------- sample questions for first-run demo ----------
function getSampleQuestions(): Array<Record<string, unknown>> {
  return [
    {
      type: "choice",
      language: "both",
      knowledge_point: "输入输出与运算",
      difficulty: 1,
      title: "买糖果",
      stem: "小明的编程机器人有 3 颗糖，妈妈又给了它 2 颗。请问机器人现在一共有几颗糖？",
      options: ["A. 2", "B. 3", "C. 5", "D. 6"],
      answer: "C",
      analysis:
        "把 3 和 2 加起来得到 5。B 是只数了原来的 3 颗、忘了加 2；D 是把乘法当成了加法（3×2=6）。",
      reference_code: "",
      test_cases: null,
      time_limit_ms: 1000,
      memory_limit_mb: 256,
    },
    {
      type: "judge",
      language: "both",
      knowledge_point: "变量与赋值",
      difficulty: 1,
      title: "赋值判断",
      stem: "在 C++ 里，`x = 5` 是把数字 5 存进变量 x，而不是在做相等比较。这句话对不对？",
      options: null,
      answer: "true",
      analysis:
        "`=` 是赋值号，作用是把右边的值存进左边的变量；要比较相等得用 `==`。",
      reference_code: "",
      test_cases: null,
      time_limit_ms: 1000,
      memory_limit_mb: 256,
    },
    {
      type: "program",
      language: "python",
      knowledge_point: "输入输出",
      difficulty: 1,
      title: "打招呼",
      stem: "输入一个小朋友的名字，请输出 `你好，<名字>！`",
      options: null,
      answer: "",
      analysis: "练习 input 与 print 的配合。",
      reference_code:
        "name = input()\nprint('你好，' + name + '！')",
      test_cases: [
        { input: "小明", output: "你好，小明！" },
        { input: "小红", output: "你好，小红！" },
        { input: "Ani", output: "你好，Ani！" },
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
      stem: "输入一个整数 n（1≤n≤100），用循环计算并输出 1+2+...+n 的结果。",
      options: null,
      answer: "",
      analysis: "用单层 for 循环累加，注意累加器要初始化为 0。",
      reference_code:
        "#include <iostream>\nusing namespace std;\nint main(){\n  int n; cin >> n;\n  int sum = 0;\n  for(int i=1;i<=n;i++) sum += i;\n  cout << sum << endl;\n  return 0;\n}",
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