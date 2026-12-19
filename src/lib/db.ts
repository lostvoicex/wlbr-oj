/**
 * MockStore — 本地预览用内存数据库。
 * 说明：当前环境没有 PostgreSQL，使用该实现保证三端页面和接口可直接演示。
 * 数据保存在模块作用域，服务重启后恢复为初始演示数据。
 */
import crypto from "crypto";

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
  answer: any;
  analysis?: string | null;
  visibility?: string;
  submit_count?: number;
  correct_count?: number;
  created_at?: string;
  [key: string]: any;
}

export function kpNormJs(s: string): string {
  const t = String(s ?? "").trim().replace(/[\s/／、\-]+/g, "");
  return t || "未标注";
}

const hashWithSalt = (password: string, salt: string) =>
  `scrypt$${salt}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;

const HASH = hashWithSalt("oj2026", "mock_teacher_salt_2026");
const STUDENT_HASH = hashWithSalt("123456", "mock_student_salt_2026");

const isoDaysAgo = (days: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const mockSettings: Record<string, string> = {
  teacher_secret: "wlbr-oj-local-preview-secret-2026",
  site_name: "未来编程",
  allow_register: "true",
};

const mockClasses: any[] = [
  { id: 1, name: "三年级(1)班", code: "481209", teacher_id: 1, student_count: 3, created_at: isoDaysAgo(60) },
  { id: 2, name: "四年级(2)班", code: "392104", teacher_id: 1, student_count: 2, created_at: isoDaysAgo(45) },
  { id: 3, name: "五年级(1)班", code: "571823", teacher_id: 1, student_count: 0, created_at: isoDaysAgo(20) },
];

const mockTeachers: any[] = [
  { id: 1, username: "demo", name: "演示老师", password_hash: HASH, active: true, created_at: isoDaysAgo(90) },
];

const mockAdmins: any[] = [
  { id: 1, username: "admin", name: "超级管理员", password_hash: HASH, active: true, created_at: isoDaysAgo(120) },
];

const mockStudents: any[] = [
  { id: 1, name: "小明", class_id: 1, password: STUDENT_HASH, last_active: isoDaysAgo(0, 16) },
  { id: 2, name: "小红", class_id: 1, password: STUDENT_HASH, last_active: isoDaysAgo(0, 15) },
  { id: 3, name: "小刚", class_id: 1, password: STUDENT_HASH, last_active: isoDaysAgo(1, 18) },
  { id: 4, name: "小美", class_id: 2, password: STUDENT_HASH, last_active: isoDaysAgo(0, 14) },
  { id: 5, name: "小强", class_id: 2, password: STUDENT_HASH, last_active: isoDaysAgo(2, 16) },
];

const mockQuestions: any[] = [
  {
    id: 1,
    teacher_id: 1,
    type: "choice",
    language: "scratch",
    knowledge_point: "循环结构",
    difficulty: 2,
    title: "下列哪个是 Scratch 中的循环积木？",
    stem: "观察 Scratch 积木区，找出可以重复执行指令的积木。",
    options: ["重复执行", "如果...那么", "移动 10 步", "说你好 2 秒"],
    answer: "重复执行",
    analysis: "「重复执行」积木可以让其中的指令反复运行，是循环结构。",
    visibility: "public",
    category: "基础概念",
    submit_count: 18,
    correct_count: 15,
    exam_ref: "",
    exam_sys: "",
    exam_level: null,
    created_at: isoDaysAgo(12),
  },
  {
    id: 2,
    teacher_id: 1,
    type: "judge",
    language: "python",
    knowledge_point: "顺序结构",
    difficulty: 1,
    title: "Python 中缩进会影响代码逻辑。",
    stem: "判断下列说法是否正确。",
    options: ["正确", "错误"],
    answer: "正确",
    analysis: "Python 使用缩进来表示代码块，缩进错误会改变程序逻辑甚至报错。",
    visibility: "public",
    category: "基础语法",
    submit_count: 16,
    correct_count: 14,
    exam_ref: "",
    exam_sys: "",
    exam_level: null,
    created_at: isoDaysAgo(10),
  },
  {
    id: 3,
    teacher_id: 1,
    type: "program",
    language: "python",
    knowledge_point: "循环结构",
    difficulty: 3,
    title: "使用 for 循环计算 1 到 10 的和",
    stem: "编写程序，计算 1 + 2 + ... + 10 的结果并输出。",
    options: null,
    answer: "55",
    analysis: "可以使用 sum(range(1, 11))，或使用 for 循环累加。",
    visibility: "public",
    category: "算法入门",
    submit_count: 12,
    correct_count: 8,
    exam_ref: "",
    exam_sys: "",
    exam_level: null,
    created_at: isoDaysAgo(8),
  },
  {
    id: 4,
    teacher_id: 1,
    type: "multi",
    language: "scratch",
    knowledge_point: "条件判断",
    difficulty: 3,
    title: "以下哪些属于条件判断积木？",
    stem: "选出所有与条件判断有关的 Scratch 积木。",
    options: ["如果...那么", "如果...那么...否则", "重复执行...直到", "等待 1 秒"],
    answer: "如果...那么|如果...那么...否则",
    analysis: "前两个积木会根据条件选择执行路径；后两个分别属于循环和顺序结构。",
    visibility: "private",
    category: "逻辑思维",
    submit_count: 10,
    correct_count: 6,
    exam_ref: "",
    exam_sys: "",
    exam_level: null,
    created_at: isoDaysAgo(6),
  },
  {
    id: 5,
    teacher_id: 1,
    type: "choice",
    language: "cpp",
    knowledge_point: "输入输出",
    difficulty: 2,
    title: "C++ 中用于标准输出的对象是？",
    stem: "在 C++ 标准库中，负责向屏幕输出数据的对象是？",
    options: ["cin", "cout", "printf", "scanf"],
    answer: "cout",
    analysis: "cout 是 C++ 标准输出流对象，通常配合 << 使用。",
    visibility: "private",
    category: "基础语法",
    submit_count: 9,
    correct_count: 7,
    exam_ref: "",
    exam_sys: "",
    exam_level: null,
    created_at: isoDaysAgo(4),
  },
];

const mockAssignments: any[] = [
  {
    id: 1,
    teacher_id: 1,
    class_id: 1,
    title: "第 12 课：循环与条件",
    deadline: isoDaysAgo(-3, 18),
    publish_at: isoDaysAgo(5, 9),
    question_ids: [1, 2, 3, 4],
    ended: false,
    created_at: isoDaysAgo(5, 9),
  },
  {
    id: 2,
    teacher_id: 1,
    class_id: 2,
    title: "第 10 课：输入与输出",
    deadline: isoDaysAgo(-1, 18),
    publish_at: isoDaysAgo(7, 9),
    question_ids: [2, 5],
    ended: false,
    created_at: isoDaysAgo(7, 9),
  },
];

const seedSubmission = (
  id: number,
  studentId: number,
  questionId: number,
  correct: boolean,
  daysAgo: number,
) => {
  const q = mockQuestions.find((item) => item.id === questionId)!;
  return {
    id,
    student_id: studentId,
    question_id: questionId,
    type: q.type,
    submitted: correct ? q.answer : "错误答案",
    result: correct ? "correct" : "wrong",
    is_correct: correct ? 1 : 0,
    created_at: isoDaysAgo(daysAgo, 9 + (id % 8)),
    title: q.title,
    difficulty: q.difficulty,
    knowledge_point: q.knowledge_point,
  };
};

const mockSubmissions: any[] = [
  seedSubmission(1, 1, 1, true, 6),
  seedSubmission(2, 1, 2, true, 5),
  seedSubmission(3, 1, 3, false, 5),
  seedSubmission(4, 1, 1, true, 4),
  seedSubmission(5, 1, 3, true, 3),
  seedSubmission(6, 1, 4, false, 2),
  seedSubmission(7, 1, 2, true, 1),
  seedSubmission(8, 1, 4, true, 0),
  seedSubmission(9, 2, 1, true, 5),
  seedSubmission(10, 2, 2, true, 4),
  seedSubmission(11, 2, 3, true, 3),
  seedSubmission(12, 2, 4, true, 1),
  seedSubmission(13, 3, 1, false, 4),
  seedSubmission(14, 3, 2, true, 3),
  seedSubmission(15, 3, 3, false, 2),
  seedSubmission(16, 3, 4, false, 1),
  seedSubmission(17, 4, 2, true, 3),
  seedSubmission(18, 4, 5, true, 2),
  seedSubmission(19, 4, 5, false, 1),
  seedSubmission(20, 5, 2, false, 2),
  seedSubmission(21, 5, 5, true, 1),
];

const mockPointHistory: Record<number, any[]> = {
  1: [
    { reason: "每日签到", delta: 10, created_at: isoDaysAgo(0, 8) },
    { reason: "完成练习", delta: 20, created_at: isoDaysAgo(1, 16) },
    { reason: "每日签到", delta: 10, created_at: isoDaysAgo(1, 8) },
  ],
  2: [{ reason: "每日签到", delta: 10, created_at: isoDaysAgo(0, 8) }],
  3: [{ reason: "完成练习", delta: 20, created_at: isoDaysAgo(1, 17) }],
  4: [{ reason: "每日签到", delta: 10, created_at: isoDaysAgo(0, 8) }],
  5: [{ reason: "完成练习", delta: 20, created_at: isoDaysAgo(1, 15) }],
};

const mockCheckInDays: Record<number, string[]> = {
  1: [isoDaysAgo(2).slice(0, 10), isoDaysAgo(1).slice(0, 10), isoDaysAgo(0).slice(0, 10)],
  2: [isoDaysAgo(1).slice(0, 10), isoDaysAgo(0).slice(0, 10)],
  3: [isoDaysAgo(1).slice(0, 10)],
  4: [isoDaysAgo(0).slice(0, 10)],
  5: [],
};

const mockGifts: any[] = [
  { id: 1, name: "编程小达人贴纸", description: "奖励认真练习的你", pointsRequired: 50, stock: 20 },
  { id: 2, name: "免作业一次卡", description: "可兑换一次免作业机会", pointsRequired: 120, stock: 5 },
  { id: 3, name: "3D 打印小挂件", description: "社团限定纪念品", pointsRequired: 200, stock: 3 },
];

const mockRedemptions: Record<number, any[]> = {
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
};

const assignmentProgressMap: Record<string, Record<number, boolean>> = {};
const guidanceMap: Record<string, { level: number; stuck_rounds: number; history: any[] }> = {};
const teacherMessages: Record<number, string> = {};

export class MockStore {
  // --- Settings ---
  async getSetting(key: string) {
    return mockSettings[key] ?? null;
  }
  async setSetting(key: string, value: string) {
    mockSettings[key] = String(value);
    return true;
  }
  async getAllSettings() {
    return { ...mockSettings };
  }

  // --- Teachers ---
  async getTeacherByUsername(username: string) {
    return mockTeachers.find((t) => t.username === username) || null;
  }
  async getTeacher(id: number) {
    return mockTeachers.find((t) => t.id === Number(id)) || null;
  }
  async getTeacherById(id: number) {
    return this.getTeacher(id);
  }
  async listTeachers() {
    return mockTeachers.map((t) => ({
      id: t.id,
      username: t.username,
      name: t.name,
      active: t.active,
      classCount: mockClasses.filter((c) => c.teacher_id === t.id).length,
      studentCount: mockStudents.filter((s) => mockClasses.some((c) => c.id === s.class_id && c.teacher_id === t.id)).length,
      questionCount: mockQuestions.filter((q) => q.teacher_id === t.id).length,
      created_at: t.created_at,
    }));
  }
  async createTeacher(name: string, username: string, passwordHash: string) {
    const id = Math.max(0, ...mockTeachers.map((t) => t.id)) + 1;
    mockTeachers.push({ id, name, username, password_hash: passwordHash, active: true, created_at: new Date().toISOString() });
    return id;
  }
  async updateTeacher(id: number, data: any) {
    const t = mockTeachers.find((item) => item.id === Number(id));
    if (t) Object.assign(t, data);
    return t || null;
  }
  async deleteTeacher(id: number) {
    const idx = mockTeachers.findIndex((t) => t.id === Number(id));
    if (idx >= 0) mockTeachers.splice(idx, 1);
    return true;
  }
  async setTeacherActive(id: number, active: boolean) {
    const t = mockTeachers.find((item) => item.id === Number(id));
    if (t) t.active = active;
    return true;
  }
  async setTeacherPassword(id: number, passwordHash: string) {
    const t = mockTeachers.find((item) => item.id === Number(id));
    if (t) t.password_hash = passwordHash;
    return true;
  }
  async setTeacherUsername(id: number, username: string) {
    const t = mockTeachers.find((item) => item.id === Number(id));
    if (t) t.username = username;
    return true;
  }
  async teacherUsernameTaken(username: string, exceptId?: number) {
    return mockTeachers.some((t) => t.username === username && t.id !== exceptId);
  }

  // --- Admins ---
  async getAdminByUsername(username: string) {
    return mockAdmins.find((a) => a.username === username) || null;
  }
  async getAdminById(id: number) {
    return mockAdmins.find((a) => a.id === Number(id)) || null;
  }
  async setAdminPassword(id: number, passwordHash: string) {
    const a = mockAdmins.find((item) => item.id === Number(id));
    if (a) a.password_hash = passwordHash;
    return true;
  }
  async setAdminUsername(id: number, username: string) {
    const a = mockAdmins.find((item) => item.id === Number(id));
    if (a) a.username = username;
    return true;
  }

  // --- Classes ---
  async listClassesByTeacher(teacherId: number) {
    return mockClasses
      .filter((c) => c.teacher_id === Number(teacherId))
      .map((c) => {
        const students = mockStudents.filter((s) => s.class_id === c.id);
        return {
          ...c,
          studentCount: students.length,
          student_count: students.length,
          questionCount: mockQuestions.filter((q) => q.teacher_id === teacherId).length,
          question_count: mockQuestions.filter((q) => q.teacher_id === teacherId).length,
          assignmentCount: mockAssignments.filter((a) => a.class_id === c.id).length,
          assignment_count: mockAssignments.filter((a) => a.class_id === c.id).length,
          students,
        };
      });
  }
  async getClassesByTeacher(teacherId: number) {
    return this.listClassesByTeacher(teacherId);
  }
  async getClasses() {
    return mockClasses;
  }
  async getClassById(id: number) {
    return mockClasses.find((c) => c.id === Number(id)) || null;
  }
  async getClass(id: number) {
    return this.getClassById(id);
  }
  async classByCode(code: string) {
    return mockClasses.find((c) => c.code === String(code).trim()) || null;
  }
  async classBelongsToTeacher(classId: number, teacherId: number) {
    return mockClasses.some((c) => c.id === Number(classId) && c.teacher_id === Number(teacherId));
  }
  async createClass(a: any, b?: any, c?: any) {
    const data = typeof a === "string" ? { name: a, teacher_id: Number(b), code: String(c) } : a;
    const id = Math.max(0, ...mockClasses.map((item) => item.id)) + 1;
    const row = { id, student_count: 0, created_at: new Date().toISOString(), ...data };
    mockClasses.push(row);
    return row.id;
  }
  async updateClass(id: number, data: any) {
    const c = mockClasses.find((item) => item.id === Number(id));
    if (c) Object.assign(c, data);
    return c || null;
  }
  async deleteClass(id: number) {
    const idx = mockClasses.findIndex((c) => c.id === Number(id));
    if (idx >= 0) mockClasses.splice(idx, 1);
    return true;
  }
  async genClassCode() {
    // 统一为纯 6 位数字：学生端输入框为数字键盘 + /^\d{6}$/ 校验，带字母会导致学生无法输入。
    // 同时保证与现有班级码不重复。
    for (let i = 0; i < 100; i++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (!mockClasses.some((c) => c.code === code)) return code;
    }
    throw new Error("生成班级码失败，请重试");
  }
  async getClassName(classId: number) {
    return (await this.getClass(classId))?.name || "";
  }

  // --- Students ---
  async studentsByClass(classId: number) {
    return mockStudents.filter((s) => s.class_id === Number(classId));
  }
  async getStudentsByClass(classId: number) {
    return this.studentsByClass(classId);
  }
  async getStudents() {
    return mockStudents;
  }
  async getStudentById(id: number) {
    return mockStudents.find((s) => s.id === Number(id)) || null;
  }
  async getStudent(id: number) {
    return this.getStudentById(id);
  }
  async getStudentByName(name: string, classId: number) {
    return mockStudents.find((s) => s.name === name && s.class_id === Number(classId)) || null;
  }
  async createStudent(data: any) {
    const id = Math.max(0, ...mockStudents.map((s) => s.id)) + 1;
    // 密码必须存 scrypt 哈希，否则 verifyPassword 永远失败（历史 bug：明文/空密码导致学生登录不上）
    let pwd = data.password;
    if (pwd == null || pwd === "") {
      pwd = STUDENT_HASH; // 未设置 → 默认密码哈希
    } else if (!String(pwd).startsWith("scrypt$")) {
      pwd = hashPassword(String(pwd)); // 明文 → 哈希
    }
    const row = { ...data, id, password: pwd, last_active: data.last_active || new Date().toISOString() };
    mockStudents.push(row);
    return row;
  }
  async addStudent(data: any) {
    return this.createStudent(data);
  }
  async addStudentsBulk(classId: number, rows: any[]) {
    const inserted: any[] = [];
    const skipped: any[] = [];
    for (const row of rows) {
      const exists = mockStudents.some((s) => s.class_id === Number(classId) && s.name === row.name);
      if (exists) {
        skipped.push(row);
        continue;
      }
      inserted.push(await this.createStudent({ ...row, class_id: Number(classId) }));
    }
    return { inserted, skipped };
  }
  async updateStudent(id: number, data: any) {
    const s = mockStudents.find((item) => item.id === Number(id));
    if (s) Object.assign(s, data);
    return s || null;
  }
  async deleteStudent(id: number) {
    const idx = mockStudents.findIndex((s) => s.id === Number(id));
    if (idx >= 0) mockStudents.splice(idx, 1);
    return true;
  }
  async removeStudent(id: number) {
    return this.deleteStudent(id);
  }
  async setStudentPassword(id: number, passwordHash: string) {
    const s = mockStudents.find((item) => item.id === Number(id));
    if (s) s.password = passwordHash;
    return true;
  }
  async teacherIdByStudent(studentId: number) {
    const s = await this.getStudent(studentId);
    if (!s) return 0;
    return (await this.getClass(s.class_id))?.teacher_id || 0;
  }

  // --- Questions ---
  async getQuestion(id: number) {
    return mockQuestions.find((q) => q.id === Number(id)) || null;
  }
  async getQuestionById(id: number) {
    return this.getQuestion(id);
  }
  async getQuestionsByTeacher(teacherId: number) {
    return mockQuestions.filter((q) => q.teacher_id === Number(teacherId));
  }
  async getQuestions() {
    return mockQuestions;
  }
  async listTeacherQuestions(filter: any = {}, teacherId: number) {
    let rows = mockQuestions.filter((q) => q.teacher_id === Number(teacherId));
    if (filter.type) rows = rows.filter((q) => q.type === filter.type);
    if (filter.difficulty) rows = rows.filter((q) => q.difficulty === Number(filter.difficulty));
    if (filter.language) rows = rows.filter((q) => q.language === filter.language);
    if (filter.knowledgePoint) rows = rows.filter((q) => q.knowledge_point === filter.knowledgePoint);
    if (filter.examRef) rows = rows.filter((q) => q.exam_ref === filter.examRef);
    if (filter.keyword) rows = rows.filter((q) => String(q.title).includes(filter.keyword));
    return rows;
  }
  async createQuestion(data: any) {
    const id = Math.max(0, ...mockQuestions.map((q) => q.id)) + 1;
    const row = {
      id,
      submit_count: 0,
      correct_count: 0,
      visibility: "private",
      created_at: new Date().toISOString(),
      ...data,
    };
    mockQuestions.push(row);
    return row;
  }
  async updateQuestion(id: number, data: any) {
    const q = mockQuestions.find((item) => item.id === Number(id));
    if (q) Object.assign(q, data);
    return q || null;
  }
  async deleteQuestion(id: number) {
    const idx = mockQuestions.findIndex((q) => q.id === Number(id));
    if (idx >= 0) mockQuestions.splice(idx, 1);
    return true;
  }
  async questionBelongsToTeacher(questionId: number, teacherId: number) {
    return mockQuestions.some((q) => q.id === Number(questionId) && q.teacher_id === Number(teacherId));
  }
  async bumpQuestion(questionId: number, correct: boolean) {
    const q = mockQuestions.find((item) => item.id === Number(questionId));
    if (q) {
      q.submit_count += 1;
      if (correct) q.correct_count += 1;
    }
    return true;
  }
  async setQuestionVisibility(id: number, visibility: string) {
    const q = mockQuestions.find((item) => item.id === Number(id));
    if (q) q.visibility = visibility;
    return true;
  }
  async listVisibleQuestionsForStudent(studentId: number, filter: any = {}) {
    const student = await this.getStudent(studentId);
    if (!student) return [];
    const assignedIds = new Set<number>();
    for (const a of mockAssignments.filter((item) => item.class_id === student.class_id)) {
      for (const qid of a.question_ids) assignedIds.add(qid);
    }
    let rows = mockQuestions.filter((q) => q.visibility === "public" || assignedIds.has(q.id));
    if (filter.type && filter.type !== "all") rows = rows.filter((q) => q.type === filter.type);
    if (filter.difficulty) rows = rows.filter((q) => q.difficulty === Number(filter.difficulty));
    if (filter.language && filter.language !== "all") rows = rows.filter((q) => q.language === filter.language);
    if (filter.knowledge_point && filter.knowledge_point !== "all") {
      rows = rows.filter((q) => q.knowledge_point === filter.knowledge_point);
    }
    return rows;
  }
  async recommendQuestionsByKp(teacherId: number, knowledgePoint: string, limit = 5) {
    return mockQuestions
      .filter((q) => q.teacher_id === Number(teacherId) && q.knowledge_point === knowledgePoint)
      .slice(0, limit);
  }
  async scheduleCandidates(teacherId: number, knowledgePoint: string, lessonContent: string, count = 5) {
    return this.recommendQuestionsByKp(teacherId, knowledgePoint, count);
  }

  // --- Submissions / records ---
  async addRecord(data: any) {
    const q = await this.getQuestion(data.question_id);
    const id = Math.max(0, ...mockSubmissions.map((r) => r.id)) + 1;
    const row = {
      id,
      created_at: new Date().toISOString(),
      title: q?.title || "",
      type: q?.type || data.type,
      difficulty: q?.difficulty || 1,
      knowledge_point: q?.knowledge_point || "",
      ...data,
    };
    mockSubmissions.push(row);
    return row.id;
  }
  async createSubmission(data: any) {
    return this.addRecord(data);
  }
  async recordsByStudent(studentId: number) {
    return mockSubmissions.filter((r) => r.student_id === Number(studentId));
  }
  async getSubmissions() {
    return mockSubmissions;
  }
  async getSubmissionsByStudent(studentId: number) {
    return this.recordsByStudent(studentId);
  }
  async getSubmissionsByQuestion(questionId: number) {
    return mockSubmissions.filter((r) => r.question_id === Number(questionId));
  }
  async solvedQuestionIds(studentId: number) {
    return new Set(
      mockSubmissions
        .filter((r) => r.student_id === Number(studentId) && Number(r.is_correct) === 1)
        .map((r) => Number(r.question_id)),
    );
  }
  async hasSolved(studentId: number, questionId: number, isCorrect = true) {
    const solved = await this.solvedQuestionIds(studentId);
    return isCorrect ? solved.has(Number(questionId)) : mockSubmissions.some((r) => r.student_id === Number(studentId) && r.question_id === Number(questionId));
  }
  async wrongQuestions(studentId: number) {
    const map = new Map<number, any>();
    for (const r of mockSubmissions.filter((item) => item.student_id === Number(studentId) && Number(item.is_correct) === 0)) {
      const current = map.get(r.question_id) || { ...r, wrongCount: 0 };
      current.wrongCount += 1;
      current.lastWrongAt = r.created_at;
      map.set(r.question_id, current);
    }
    return Array.from(map.values()).map((r) => ({
      ...r,
      knowledgePoint: r.knowledge_point,
      knowledge_point: r.knowledge_point,
    }));
  }
  async addPoints(studentId: number, amount: number) {
    const list = mockPointHistory[studentId] || (mockPointHistory[studentId] = []);
    list.unshift({ reason: "积分奖励", delta: amount, created_at: new Date().toISOString() });
    return list.reduce((sum, item) => sum + item.delta, 0);
  }

  // --- Stats ---
  async studentStats(studentId: number) {
    const sid = Number(studentId);
    const student = await this.getStudent(sid);
    const rows = mockSubmissions.filter((r) => r.student_id === sid);
    const total = rows.length;
    const correct = rows.filter((r) => Number(r.is_correct) === 1).length;
    const done = new Set(rows.filter((r) => Number(r.is_correct) === 1).map((r) => r.question_id)).size;
    const byTypeMap: Record<string, { total: number; correct: number }> = {};
    const byDiffMap: Record<number, { total: number; correct: number }> = {};
    const kpMap: Record<string, { total: number; correct: number }> = {};
    for (const r of rows) {
      byTypeMap[r.type] ||= { total: 0, correct: 0 };
      byTypeMap[r.type].total += 1;
      byTypeMap[r.type].correct += Number(r.is_correct);
      byDiffMap[r.difficulty] ||= { total: 0, correct: 0 };
      byDiffMap[r.difficulty].total += 1;
      byDiffMap[r.difficulty].correct += Number(r.is_correct);
      kpMap[r.knowledge_point] ||= { total: 0, correct: 0 };
      kpMap[r.knowledge_point].total += 1;
      kpMap[r.knowledge_point].correct += Number(r.is_correct);
    }
    const byType = Object.entries(byTypeMap).map(([type, v]) => ({ type, ...v }));
    const byDifficulty = Object.entries(byDiffMap).map(([difficulty, v]) => ({ difficulty: Number(difficulty), ...v }));
    const kpRows = Object.entries(kpMap).map(([kp, v]) => ({ kp, ...v, accuracy: Math.round((v.correct / v.total) * 100) }));
    const weakPoints = kpRows.filter((k) => k.accuracy < 60).map((k) => ({ kp: k.kp, accuracy: k.accuracy, total: k.total }));
    const strongPoints = kpRows.filter((k) => k.accuracy >= 80 && k.total >= 2).map((k) => ({ kp: k.kp, accuracy: k.accuracy, total: k.total }));
    const classmates = student ? mockStudents.filter((s) => s.class_id === student.class_id) : [];
    const ranked = classmates
      .map((s) => ({ id: s.id, total: mockSubmissions.filter((r) => r.student_id === s.id).length, correct: mockSubmissions.filter((r) => r.student_id === s.id && Number(r.is_correct) === 1).length }))
      .sort((a, b) => (b.total ? b.correct / b.total : 0) - (a.total ? a.correct / a.total : 0));
    const rank = ranked.findIndex((r) => r.id === sid) + 1;
    const lastActive = rows[0]?.created_at || student?.last_active || null;
    return {
      total,
      correct,
      done,
      accuracy: total ? Math.round((correct / total) * 100) : 0,
      byType,
      byDifficulty,
      byKnowledgePoint: kpRows,
      weakPoints,
      strongPoints,
      rank: rank || null,
      totalInClass: classmates.length,
      lastActive,
      total_submissions: total,
      correct_count: correct,
      correct_rate: total ? Math.round((correct / total) * 100) : 0,
      recent_submissions: rows.slice(0, 5),
    };
  }
  async classStats(classId: number) {
    const students = mockStudents.filter((s) => s.class_id === Number(classId));
    const stats = await Promise.all(students.map((s) => this.studentStats(s.id)));
    const totalSubmissions = stats.reduce((sum, s) => sum + s.total, 0);
    const totalCorrect = stats.reduce((sum, s) => sum + s.correct, 0);
    return {
      total_students: students.length,
      active_students: stats.filter((s) => s.total > 0).length,
      total_submissions: totalSubmissions,
      avg_correct_rate: totalSubmissions ? Math.round((totalCorrect / totalSubmissions) * 1000) / 10 : 0,
      top_students: stats.slice().sort((a, b) => b.accuracy - a.accuracy).slice(0, 3),
      weak_students: stats.slice().sort((a, b) => a.accuracy - b.accuracy).slice(0, 3),
    };
  }
  async learningAnalytics(classId: number, period = "all") {
    const cls = await this.getClass(classId);
    const students = mockStudents.filter((s) => s.class_id === Number(classId));
    const studentRows = await Promise.all(students.map(async (s) => {
      const stats = await this.studentStats(s.id);
      const studentSubs = mockSubmissions.filter((sub) => sub.student_id === s.id);
      const studentKpMap: Record<string, { total: number; correct: number }> = {};
      for (const r of studentSubs) {
        studentKpMap[r.knowledge_point] ||= { total: 0, correct: 0 };
        studentKpMap[r.knowledge_point].total += 1;
        studentKpMap[r.knowledge_point].correct += Number(r.is_correct);
      }
      const studentKnowledge = Object.entries(studentKpMap).map(([point, v]) => ({
        knowledge_point: point,
        accuracy: v.total ? Math.round((v.correct / v.total) * 100) : 0,
        level: v.total && v.correct / v.total >= 0.8 ? "mastered" : v.total && v.correct / v.total >= 0.6 ? "learning" : v.total ? "weak" : "none",
      }));
      const mastered = studentKnowledge.filter((k) => k.level === "mastered").map((k) => k.knowledge_point);
      // weak 返回对象数组（含 knowledge_point / accuracy / recommend），前端需要访问 .recommend
      const weak = studentKnowledge
        .filter((k) => k.level === "weak")
        .map((k) => {
          const recs = mockQuestions
            .filter((q) => q.knowledge_point === k.knowledge_point && q.id !== undefined)
            .slice(0, 3)
            .map((q) => ({ id: q.id, title: q.title, difficulty: q.difficulty }));
          return { knowledge_point: k.knowledge_point, accuracy: k.accuracy, recommend: recs };
        });
      return {
        studentId: s.id,
        name: s.name,
        total: stats.total,
        correct: stats.correct,
        accuracy: stats.accuracy,
        totalSubmissions: stats.total,
        timeline: studentSubs.length > 0 ? Object.entries(
          studentSubs.reduce((acc: Record<string, { total: number; correct: number }>, sub) => {
            const day = String(sub.created_at).slice(0, 10);
            acc[day] ||= { total: 0, correct: 0 };
            acc[day].total += 1;
            acc[day].correct += Number(sub.is_correct);
            return acc;
          }, {})
        ).map(([bucket, v]) => ({
          bucket,
          total: v.total,
          accuracy: v.total ? Math.round((v.correct / v.total) * 100) : 0,
        })).sort((a, b) => a.bucket.localeCompare(b.bucket)) : [],
        knowledge: studentKnowledge,
        mastered,
        weak,
      };
    }));
    const dateMap: Record<string, number> = {};
    const kpMap: Record<string, { total: number; correct: number }> = {};
    for (const r of mockSubmissions.filter((item) => students.some((s) => s.id === item.student_id))) {
      const day = String(r.created_at).slice(0, 10);
      dateMap[day] = (dateMap[day] || 0) + 1;
      kpMap[r.knowledge_point] ||= { total: 0, correct: 0 };
      kpMap[r.knowledge_point].total += 1;
      kpMap[r.knowledge_point].correct += Number(r.is_correct);
    }
    const totalSubs = studentRows.reduce((sum, s) => sum + s.total, 0);
    const totalCorrect = studentRows.reduce((sum, s) => sum + s.correct, 0);
    const accuracy = totalSubs ? Math.round((totalCorrect / totalSubs) * 1000) / 10 : 0;
    const activeStudents = studentRows.filter((s) => s.total > 0).length;
    const knowledgeList = Object.entries(kpMap).map(([point, v]) => ({ point, attempts: v.total, accuracy: v.total ? Math.round((v.correct / v.total) * 1000) / 10 : 0 }));
    const masteredCount = knowledgeList.filter((k) => k.accuracy >= 80).length;
    const weakCount = knowledgeList.filter((k) => k.accuracy > 0 && k.accuracy < 60).length;

    return {
      className: cls?.name || "",
      students: studentRows,
      submissionsByDate: Object.entries(dateMap).map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)),
      knowledgePoints: knowledgeList,
      summary: {
        totalSubmissions: totalSubs,
        accuracy,
        activeStudents,
        masteredCount,
        weakCount,
      },
      categoryDistribution: [
        { category: "regular", total: totalSubs, accuracy: Math.round(accuracy) },
      ],
      classKnowledge: knowledgeList.map((k) => ({
        knowledge_point: k.point,
        accuracy: k.accuracy,
        level: k.accuracy >= 80 ? "mastered" : k.accuracy >= 60 ? "learning" : k.accuracy > 0 ? "weak" : "none",
      })),
    };
  }

  // --- Assignments ---
  async listAssignmentsByTeacher(teacherId: number, classId?: number) {
    return mockAssignments
      .filter((a) => a.teacher_id === Number(teacherId) && (!classId || a.class_id === Number(classId)))
      .map((a) => {
        const cls = mockClasses.find((c) => c.id === a.class_id);
        const students = mockStudents.filter((s) => s.class_id === a.class_id);
        return {
          ...a,
          classId: a.class_id,
          className: cls?.name || "",
          questions: a.question_ids,
          question_ids: a.question_ids,
          questionCount: a.question_ids.length,
          item_count: a.question_ids.length,
          publishAt: a.publish_at,
          createdAt: a.created_at,
          status: a.ended ? "ended" : a.publish_at && new Date(a.publish_at).getTime() > Date.now() ? "scheduled" : "active",
          submitCount: students.length,
          completedCount: students.filter((s) => Object.keys(assignmentProgressMap[`${a.id}:${s.id}`] || {}).length >= a.question_ids.length).length,
        };
      });
  }
  async getAssignmentsByTeacher(teacherId: number) {
    return this.listAssignmentsByTeacher(teacherId);
  }
  async getAssignments() {
    return mockAssignments;
  }
  async getAssignment(id: number) {
    return mockAssignments.find((a) => a.id === Number(id)) || null;
  }
  async getAssignmentById(id: number) {
    return this.getAssignment(id);
  }
  async getAssignmentItems(assignmentId: number) {
    return (await this.getAssignment(assignmentId))?.question_ids || [];
  }
  async assignmentBelongsToTeacher(assignmentId: number, teacherId: number) {
    return mockAssignments.some((a) => a.id === Number(assignmentId) && a.teacher_id === Number(teacherId));
  }
  async assignmentProgress(studentId: number, assignmentId: number) {
    const perQuestion = assignmentProgressMap[`${assignmentId}:${studentId}`] || {};
    return { done: Object.values(perQuestion).filter(Boolean).length, perQuestion };
  }
  async listAssignmentProgress(assignmentId: number) {
    const a = await this.getAssignment(assignmentId);
    if (!a) return [];
    return mockStudents.filter((s) => s.class_id === a.class_id).map((s) => ({
      studentId: s.id,
      name: s.name,
      done: Object.values(assignmentProgressMap[`${assignmentId}:${s.id}`] || {}).filter(Boolean).length,
      total: a.question_ids.length,
    }));
  }
  async listStudentAssignments(studentId: number) {
    const student = await this.getStudent(studentId);
    if (!student) return [];
    return Promise.all(
      mockAssignments
        .filter((a) => a.class_id === student.class_id)
        .map(async (a) => {
          const cls = mockClasses.find((c) => c.id === a.class_id);
          const progress = await this.assignmentProgress(studentId, a.id);
          const total = a.question_ids.length;
          return {
            ...a,
            className: cls?.name || "",
            item_count: total,
            total,
            done: progress.done,
            overdue: !!a.deadline && new Date(a.deadline).getTime() < Date.now(),
            status: a.ended ? "ended" : "active",
          };
        }),
    );
  }
  async studentCanAccessAssignment(studentId: number, assignmentId: number) {
    const student = await this.getStudent(studentId);
    const a = await this.getAssignment(assignmentId);
    return !!student && !!a && a.class_id === student.class_id;
  }
  async recordAssignmentProgress(assignmentId: number, studentId: number, questionId: number, solved: boolean) {
    const key = `${assignmentId}:${studentId}`;
    assignmentProgressMap[key] ||= {};
    assignmentProgressMap[key][questionId] = solved;
    return true;
  }
  async setAssignmentEnded(assignmentId: number, ended = true) {
    const a = mockAssignments.find((item) => item.id === Number(assignmentId));
    if (a) a.ended = ended;
    return true;
  }
  async createAssignment(teacherId: number, classId: number, title: string, deadline: string | null, questionIds: number[], publishAt?: string | null) {
    const id = Math.max(0, ...mockAssignments.map((a) => a.id)) + 1;
    mockAssignments.push({
      id,
      teacher_id: teacherId,
      class_id: classId,
      title,
      deadline,
      publish_at: publishAt || new Date().toISOString(),
      question_ids: questionIds,
      ended: false,
      created_at: new Date().toISOString(),
    });
    return id;
  }
  async updateAssignment(id: number, data: any) {
    const a = mockAssignments.find((item) => item.id === Number(id));
    if (a) Object.assign(a, data);
    return a || null;
  }
  async deleteAssignment(id: number) {
    const idx = mockAssignments.findIndex((a) => a.id === Number(id));
    if (idx >= 0) mockAssignments.splice(idx, 1);
    return true;
  }

  // --- Points / gifts ---
  async getPoints(studentId: number) {
    return (mockPointHistory[studentId] || []).reduce((sum, item) => sum + item.delta, 0);
  }
  async getPointHistory(studentId: number) {
    return mockPointHistory[studentId] || [];
  }
  async getCheckInCalendar(studentId: number) {
    return mockCheckInDays[studentId] || [];
  }
  async getRedemptions(studentId: number) {
    return mockRedemptions[studentId] || [];
  }
  async checkIn(studentId: number) {
    const today = new Date().toISOString().slice(0, 10);
    const days = mockCheckInDays[studentId] || (mockCheckInDays[studentId] = []);
    if (days.includes(today)) return { ok: false, error: "今天已经签到过啦" };
    days.push(today);
    const points = await this.addPoints(studentId, 10);
    return { ok: true, points: 10, totalPoints: points };
  }
  async listGifts() {
    return mockGifts;
  }
  async redeemGift(studentId: number, giftId: number) {
    const gift = mockGifts.find((g) => g.id === Number(giftId));
    const points = await this.getPoints(studentId);
    if (!gift) return { ok: false, error: "礼物不存在" };
    if (points < gift.pointsRequired) return { ok: false, error: "积分不足" };
    await this.addPoints(studentId, -gift.pointsRequired);
    mockRedemptions[studentId] ||= [];
    mockRedemptions[studentId].unshift({ giftId: gift.id, name: gift.name, points: gift.pointsRequired, created_at: new Date().toISOString() });
    return { ok: true, gift: gift.name, points: await this.getPoints(studentId) };
  }

  // --- Parent ---
  async bindParentPhone(phone: string, studentName: string, classCode: string) {
    const cls = await this.classByCode(classCode);
    if (!cls) return { ok: false, error: "班级码不正确" };
    const student = mockStudents.find((s) => s.class_id === cls.id && s.name === studentName);
    if (!student) return { ok: false, error: "学生姓名与班级不匹配" };
    student.parent_phone = phone;
    return { ok: true, studentId: student.id };
  }
  async findStudentByPhone(phone: string) {
    return mockStudents.find((s) => s.parent_phone === phone)?.id || null;
  }
  async parentReportByStudentId(studentId: number, days?: number) {
    const stats = await this.studentStats(studentId);
    const student = await this.getStudent(studentId);
    const cls = student ? await this.getClass(student.class_id) : null;
    let rows = mockSubmissions.filter((r) => r.student_id === Number(studentId));
    // P1-1: 时间范围筛选
    if (days && days > 0) {
      const cutoff = Date.now() - days * 86400000;
      rows = rows.filter((r) => new Date(r.created_at).getTime() >= cutoff);
    }
    const kpMap: Record<string, { total: number; correct: number }> = {};
    for (const r of rows) {
      kpMap[r.knowledge_point] ||= { total: 0, correct: 0 };
      kpMap[r.knowledge_point].total += 1;
      kpMap[r.knowledge_point].correct += Number(r.is_correct);
    }
    const knowledge = Object.entries(kpMap).map(([name, v]) => ({ name, ...v, accuracy: v.total ? Math.round((v.correct / v.total) * 100) : 0 }));
    const rangeTotal = rows.length;
    const rangeCorrect = rows.filter((r) => Number(r.is_correct) === 1).length;
    // P1-2: 教师寄语
    const teacherMessage = teacherMessages[Number(studentId)] || "";
    return {
      studentId,
      studentName: student?.name || "",
      className: cls?.name || "",
      points: await this.getPoints(studentId),
      total: stats.total,
      correct: stats.correct,
      accuracy: stats.accuracy,
      rank: stats.rank,
      totalInClass: stats.totalInClass,
      student: { id: studentId, name: student?.name || "", className: cls?.name || "" },
      summary: {
        total: stats.total,
        correct: stats.correct,
        byType: stats.byType,
        byDifficulty: stats.byDifficulty,
        done: stats.done,
        rangeTotal,
        rangeCorrect,
        rangeAccuracy: rangeTotal ? Math.round((rangeCorrect / rangeTotal) * 100) : 0,
      },
      knowledge,
      teacherMessage,
    };
  }
  async parentReport(code: string, days?: number) {
    const student = mockStudents.find((s) => s.parent_code === code);
    return student ? this.parentReportByStudentId(student.id, days) : null;
  }

  // P1-2: 教师寄语
  async getTeacherMessage(studentId: number) {
    return teacherMessages[Number(studentId)] || "";
  }
  async setTeacherMessage(studentId: number, message: string) {
    teacherMessages[Number(studentId)] = message.trim();
    return true;
  }

  // P1-3: 班级排行榜
  async classLeaderboard(classId: number, limit = 20) {
    const students = mockStudents.filter((s) => s.class_id === Number(classId));
    const ranked = students.map((s) => {
      const rows = mockSubmissions.filter((r) => r.student_id === s.id);
      const correct = rows.filter((r) => Number(r.is_correct) === 1).length;
      const done = new Set(rows.filter((r) => Number(r.is_correct) === 1).map((r) => r.question_id)).size;
      const points = (mockPointHistory[s.id] || []).reduce((sum, p) => sum + p.delta, 0);
      return {
        studentId: s.id,
        name: s.name,
        total: rows.length,
        correct,
        done,
        accuracy: rows.length ? Math.round((correct / rows.length) * 100) : 0,
        points,
      };
    }).sort((a, b) => b.correct - a.correct || b.accuracy - a.accuracy || b.done - a.done || b.points - a.points);
    return ranked.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
  }

  // --- Generation jobs ---
  async createGenerationJob(a: any, b?: any) {
    const data = typeof a === "number" ? { teacher_id: a, ...(b || {}) } : a;
    return { id: Date.now(), status: "pending", created_at: new Date().toISOString(), log: [], inserted: 0, failures: 0, insertedCount: 0, failureCount: 0, error: null, ...data };
  }
  async getGenerationJob(id: number, teacherId?: number) {
    return { id, status: "completed", questions: mockQuestions.slice(0, 2), created_at: isoDaysAgo(1), createdAt: isoDaysAgo(1), updatedAt: isoDaysAgo(1), finishedAt: isoDaysAgo(1), log: [], inserted: 2, failures: 0, insertedCount: 2, failureCount: 0, error: null };
  }
  async latestGenerationJob(teacherId: number) {
    return { id: 1, status: "completed", questions: mockQuestions.slice(0, 2), created_at: isoDaysAgo(1), createdAt: isoDaysAgo(1), updatedAt: isoDaysAgo(1), finishedAt: isoDaysAgo(1), log: [], inserted: 2, failures: 0, insertedCount: 2, failureCount: 0, error: null };
  }
  async listGenerationJobs() {
    return [{ id: 1, status: "completed", question_count: 2, created_at: isoDaysAgo(1) }];
  }
  async appendJobLog(jobId: number, log: string) {}
  async finishGenerationJob(jobId: number, status?: any, inserted?: any[], failures?: any[], error?: string) {}
  async recordGenerationJobQuestions(jobId: number, questions: any[]) {}
  async generationJobQuestionIds(jobId: number) { return [1, 2]; }
  async failStaleGenerationJobs() {}
  async insertQuestion(data: any, teacherId?: number) {
    return this.createQuestion({ ...data, teacher_id: teacherId ?? data.teacher_id ?? 1 });
  }
  async getGuidance(studentId: number, questionId: number) {
    return guidanceMap[`${studentId}:${questionId}`] || { level: 0, stuck_rounds: 0, history: [] };
  }
  async upsertGuidance(studentId: number, questionId: number, level: number, stuckRounds: number, history: any[]) {
    guidanceMap[`${studentId}:${questionId}`] = { level, stuck_rounds: stuckRounds, history };
    return true;
  }

  // --- Admin aggregates ---
  async adminOverview() {
    return {
      teacherCount: mockTeachers.length,
      classCount: mockClasses.length,
      studentCount: mockStudents.length,
      questionCount: mockQuestions.length,
      totalSubmissions: mockSubmissions.length,
      activeToday: new Set(mockSubmissions.filter((r) => String(r.created_at).slice(0, 10) === new Date().toISOString().slice(0, 10)).map((r) => r.student_id)).size,
      activeWeek: new Set(mockSubmissions.filter((r) => Date.now() - new Date(r.created_at).getTime() < 7 * 86400000).map((r) => r.student_id)).size,
      totalAssignments: mockAssignments.length,
      activeAssignments: mockAssignments.filter((a) => !a.ended).length,
    };
  }
  async adminTeacherRoster() {
    return mockTeachers.map((t) => ({
      id: t.id,
      username: t.username,
      name: t.name,
      active: t.active,
      classCount: mockClasses.filter((c) => c.teacher_id === t.id).length,
      studentCount: mockStudents.filter((s) => mockClasses.some((c) => c.id === s.class_id && c.teacher_id === t.id)).length,
      questionCount: mockQuestions.filter((q) => q.teacher_id === t.id).length,
      lastQuestionAt: mockQuestions.filter((q) => q.teacher_id === t.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0]?.created_at || null,
      lastActivityAt: mockSubmissions[0]?.created_at || null,
    }));
  }
  async adminQuestionsGrid() {
    return mockQuestions.map((q) => {
      const rows = mockSubmissions.filter((r) => r.question_id === q.id);
      const correct = rows.filter((r) => Number(r.is_correct) === 1).length;
      return {
        id: q.id,
        title: q.title,
        type: q.type,
        language: q.language,
        difficulty: q.difficulty,
        knowledge_point: q.knowledge_point,
        createdAt: q.created_at,
        teacherId: q.teacher_id,
        teacherName: mockTeachers.find((t) => t.id === q.teacher_id)?.name || "",
        submitCount: rows.length,
        correctCount: correct,
        overallAccuracy: rows.length ? Math.round((correct / rows.length) * 100) : 0,
        classes: mockClasses.map((c) => {
          const students = mockStudents.filter((s) => s.class_id === c.id);
          const attempted = new Set(rows.filter((r) => students.some((s) => s.id === r.student_id)).map((r) => r.student_id)).size;
          const classRows = rows.filter((r) => students.some((s) => s.id === r.student_id));
          const classCorrect = classRows.filter((r) => Number(r.is_correct) === 1).length;
          return { classId: c.id, className: c.name, studentCount: students.length, attempted, coverage: students.length ? Math.round((attempted / students.length) * 100) : 0, accuracy: classRows.length ? Math.round((classCorrect / classRows.length) * 100) : 0 };
        }),
      };
    });
  }
  async adminTeacherDetail(teacherId: number) {
    const teacher = await this.getTeacher(teacherId);
    if (!teacher) return null;
    const classes = await Promise.all((await this.listClassesByTeacher(teacherId)).map(async (c) => {
      const stats = await Promise.all(c.students.map(async (s: any) => {
        const st = await this.studentStats(s.id);
        return { studentId: s.id, name: s.name, totalProblem: st.total, correct: st.correct, accuracy: st.accuracy };
      }));
      return { id: c.id, name: c.name, code: c.code, studentCount: c.studentCount, stats };
    }));
    const assignments = (await this.listAssignmentsByTeacher(teacherId)).map((a) => ({
      id: a.id,
      title: a.title,
      className: a.className,
      deadline: a.deadline,
      itemCount: a.questionCount,
      ended: a.ended,
      completionRate: a.submitCount ? Math.round((a.completedCount / a.submitCount) * 100) : 0,
      created_at: a.created_at,
    }));
    return { teacher: { id: teacher.id, name: teacher.name, username: teacher.username }, classes, questions: await this.getQuestionsByTeacher(teacherId), assignments };
  }
  async adminClassOverview(classId: number) {
    const cls = await this.getClass(classId);
    if (!cls) return null;
    const stats = await this.classStats(classId);
    return { className: cls.name, code: cls.code, teacherId: cls.teacher_id, studentCount: stats.total_students, totalQuestions: mockQuestions.length, totalSubmissions: stats.total_submissions, avgCorrectRate: stats.avg_correct_rate, classStats: stats };
  }
  async adminArchive(teacherId?: number) {
    return {
      generated: mockQuestions.filter((q) => !teacherId || q.teacher_id === Number(teacherId)),
      assignments: mockAssignments.filter((a) => !teacherId || a.teacher_id === Number(teacherId)),
    };
  }
  async archiveQuestionsByTeacher(teacherId: number) {
    return mockQuestions.filter((q) => q.teacher_id === Number(teacherId));
  }
  async archiveAssignmentsByTeacher(teacherId: number) {
    return mockAssignments.filter((a) => a.teacher_id === Number(teacherId));
  }

  // --- Misc compatibility ---
  async getContests() { return []; }
  async getContestById(id: number) { return null; }
  async migrate() {}
  async seed() {}
  async init() {}
  async health() { return { ok: true }; }
  async ensure() {}
  async query(...args: any[]) { return { rows: [] }; }
}

let _store: MockStore | null = null;
export function getStore(): MockStore {
  if (!_store) _store = new MockStore();
  return _store;
}

export async function canStudentSeeQuestion(studentId: number, questionId: number): Promise<boolean> {
  const store = getStore();
  const q = await store.getQuestion(questionId);
  if (!q) return false;
  if (q.visibility === "public") return true;
  const student = await store.getStudent(studentId);
  if (!student) return false;
  return mockAssignments.some((a) => a.class_id === student.class_id && a.question_ids.includes(Number(questionId)));
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = String(stored).split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(hash, "hex"));
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}
