/**
 * MockStore — 内存数据库，仅用于本地预览
 * 导出为 globalThis._mockStore，提供所有 Store 接口方法
 */
import crypto from "crypto";

const salt = "mock_salt_123456";
const hash = crypto.scryptSync("oj2026", salt, 64).toString("hex");
const HASH = `scrypt$${salt}$${hash}`;

const mockClasses = [
  { id: 1, name: "三年级(1)班", code: "481209", teacher_id: 1, student_count: 24, created_at: new Date().toISOString() },
  { id: 2, name: "四年级(2)班", code: "392104", teacher_id: 1, student_count: 30, created_at: new Date().toISOString() },
  { id: 3, name: "五年级(1)班", code: "571823", teacher_id: 1, student_count: 28, created_at: new Date().toISOString() },
];

const mockStudents = [
  { id: 1, name: "小明", class_id: 1, password: "123", last_active: new Date().toISOString() },
  { id: 2, name: "小红", class_id: 1, password: "123", last_active: new Date().toISOString() },
  { id: 3, name: "小刚", class_id: 1, password: "123", last_active: new Date().toISOString() },
  { id: 4, name: "小美", class_id: 2, password: "123", last_active: new Date().toISOString() },
  { id: 5, name: "小强", class_id: 2, password: "123", last_active: new Date().toISOString() },
];

const mockQuestions = [
  { id: 1, type: "single", language: "cpp", knowledge_point: "循环结构", difficulty: 2, title: "求和问题", stem: "输入n，输出1+2+...+n", options: null, answer: "int n; cin>>n; cout<<n*(n+1)/2;", analysis: "等差数列求和", reference_code: null, test_cases: [{input:"5\n",output:"15\n"}], time_limit_ms: 1000, memory_limit_mb: 128, submit_count: 42, correct_count: 28, status: "published", created_at: new Date().toISOString(), visibility: "public", teacher_id: 1, exam_ref: null, exam_sys: null, exam_level: null },
  { id: 2, type: "single", language: "cpp", knowledge_point: "条件判断", difficulty: 1, title: "闰年判断", stem: "输入年份，判断是否闰年", options: null, answer: "int y; cin>>y; cout<<(y%4==0&&y%100!=0||y%400==0?'闰年':'平年');", analysis: "闰年规则", reference_code: null, test_cases: [{input:"2024\n",output:"闰年\n"}], time_limit_ms: 1000, memory_limit_mb: 128, submit_count: 38, correct_count: 35, status: "published", created_at: new Date().toISOString(), visibility: "public", teacher_id: 1, exam_ref: null, exam_sys: null, exam_level: null },
  { id: 3, type: "single", language: "cpp", knowledge_point: "数组", difficulty: 3, title: "数组逆序", stem: "将数组逆序输出", options: null, answer: "int a[100],n; cin>>n; for(int i=0;i<n;i++)cin>>a[i]; for(int i=n-1;i>=0;i--)cout<<a[i]<<' ';", analysis: "双指针", reference_code: null, test_cases: [{input:"5\n1 2 3 4 5\n",output:"5 4 3 2 1 \n"}], time_limit_ms: 1000, memory_limit_mb: 128, submit_count: 35, correct_count: 20, status: "published", created_at: new Date().toISOString(), visibility: "public", teacher_id: 1, exam_ref: null, exam_sys: null, exam_level: null },
  { id: 4, type: "single", language: "cpp", knowledge_point: "字符串", difficulty: 2, title: "回文判断", stem: "判断字符串是否回文", options: null, answer: "string s; cin>>s; string t=s; reverse(t.begin(),t.end()); cout<<(s==t?'YES':'NO');", analysis: "反转比较", reference_code: null, test_cases: [{input:"level\n",output:"YES\n"}], time_limit_ms: 1000, memory_limit_mb: 128, submit_count: 30, correct_count: 22, status: "published", created_at: new Date().toISOString(), visibility: "public", teacher_id: 1, exam_ref: null, exam_sys: null, exam_level: null },
  { id: 5, type: "single", language: "cpp", knowledge_point: "函数递归", difficulty: 4, title: "斐波那契数列", stem: "输出斐波那契数列第n项", options: null, answer: "int fib(int n){return n<=2?1:fib(n-1)+fib(n-2);} int main(){int n;cin>>n;cout<<fib(n);}", analysis: "递归", reference_code: null, test_cases: [{input:"10\n",output:"55\n"}], time_limit_ms: 1000, memory_limit_mb: 128, submit_count: 28, correct_count: 15, status: "published", created_at: new Date().toISOString(), visibility: "public", teacher_id: 1, exam_ref: null, exam_sys: null, exam_level: null },
];

const mockAssignments = [
  { id: 1, title: "第一周练习", class_id: 1, teacher_id: 1, start_at: new Date().toISOString(), end_at: new Date(Date.now()+7*86400000).toISOString(), status: "active", question_count: 3, created_at: new Date().toISOString() },
  { id: 2, title: "第二周练习", class_id: 2, teacher_id: 1, start_at: new Date().toISOString(), end_at: new Date(Date.now()+7*86400000).toISOString(), status: "active", question_count: 2, created_at: new Date().toISOString() },
];

const mockSettings: Record<string, string> = {
  "teacher_secret": crypto.randomBytes(32).toString("hex"),
};

class MockStore {
  private ready = true;

  async ensure() { return; }

  // --- Teachers ---
  async getTeacherByUsername(username: string) {
    if (username === "demo" || username === "admin") {
      return { id: 1, username, name: "演示老师", password_hash: HASH, active: true, created_at: new Date().toISOString() };
    }
    return null;
  }
  async getTeacherById(id: number) {
    return { id, username: "demo", name: "演示老师", password_hash: HASH, active: true, created_at: new Date().toISOString() };
  }
  async listTeachers() { return [this.getTeacherById(1)]; }
  async createTeacher(data: any) { return { id: Date.now(), ...data, password_hash: HASH, active: true, created_at: new Date().toISOString() }; }
  async updateTeacher(id: number, data: any) { return { id, ...data }; }
  async deleteTeacher(id: number) { return true; }

  // --- Admins ---
  async getAdminByUsername(username: string) {
    if (username === "admin") {
      return { id: 1, username, name: "超级管理员", password_hash: HASH, active: true, created_at: new Date().toISOString() };
    }
    return null;
  }
  async getAdminById(id: number) {
    return { id, username: "admin", name: "超级管理员", password_hash: HASH, active: true, created_at: new Date().toISOString() };
  }

  // --- Classes ---
  async getClassesByTeacher(teacherId: number) { return mockClasses.filter(c => c.teacher_id === teacherId); }
  async listClassesByTeacher(teacherId: number) { return mockClasses.filter(c => c.teacher_id === teacherId); }
  async getClasses() { return mockClasses; }
  async getClassById(id: number) { return mockClasses.find(c => c.id === id) || null; }
  async getClass(id: number) { return mockClasses.find(c => c.id === id) || null; }
  async classByCode(code: string) { return mockClasses.find(c => c.code === code) || null; }
  async classBelongsToTeacher(classId: number, teacherId: number) { return mockClasses.some(c => c.id === classId && c.teacher_id === teacherId); }
  async createClass(a: any, teacherId?: number, code?: string) {
    const data = typeof a === "string" ? { name: a, teacher_id: teacherId, code } : a;
    return { id: Date.now(), ...data, student_count: 0, created_at: new Date().toISOString() };
  }
  async updateClass(id: number, data: any) { return { id, ...data }; }
  async deleteClass(id: number) { return true; }
  async genClassCode() { return Math.random().toString(36).substring(2, 8).toUpperCase(); }

  // --- Students ---
  async studentsByClass(classId: number) { return mockStudents.filter(s => s.class_id === classId); }
  async getStudentsByClass(classId: number) { return mockStudents.filter(s => s.class_id === classId); }
  async getStudents() { return mockStudents; }
  async getStudentById(id: number) { return mockStudents.find(s => s.id === id) || null; }
  async getStudent(id: number) { return mockStudents.find(s => s.id === id) || null; }
  async createStudent(data: any) { return { id: Date.now(), ...data, last_active: new Date().toISOString() }; }
  async updateStudent(id: number, data: any) { return { id, ...data }; }
  async deleteStudent(id: number) { return true; }
  async removeStudent(id: number) { return true; }
  async setStudentPassword(id: number, password: string) { return true; }
  async hasSolved(studentId: number, questionId: number, isCorrect?: boolean) { return false; }
  async solvedQuestionIds(studentId: number) { return []; }
  async recordsByStudent(studentId: number) { return []; }
  async checkIn(studentId: number) { return { ok: true, points: 10, totalPoints: 100 }; }
  async getPoints(studentId: number) { return 100; }
  async getPointHistory(studentId: number) { return []; }
  async getCheckInCalendar(studentId: number) { return []; }
  async getRedemptions(studentId: number) { return []; }
  async listVisibleQuestionsForStudent(studentId: number, filter: any) { return mockQuestions; }
  async wrongQuestions(studentId: number) { return []; }
  async redeemGift(studentId: number, giftId: number) { return { ok: true }; }

  // --- Questions ---
  async getQuestionsByTeacher(teacherId: number) { return mockQuestions; }
  async getQuestions() { return mockQuestions; }
  async getQuestionById(id: number) { return mockQuestions.find(q => q.id === id) || null; }
  async createQuestion(data: any) { return { id: Date.now(), submit_count: 0, correct_count: 0, status: "published", created_at: new Date().toISOString(), ...data }; }
  async updateQuestion(id: number, data: any) { return { id, ...data }; }
  async deleteQuestion(id: number) { return true; }

  // --- Assignments ---
  async getAssignmentsByTeacher(teacherId: number) { return mockAssignments; }
  async getAssignments() { return mockAssignments; }
  async getAssignmentById(id: number) { return mockAssignments.find(a => a.id === id) || null; }
  async createAssignment(data: any) { return { id: Date.now(), status: "active", question_count: 0, created_at: new Date().toISOString(), ...data }; }
  async updateAssignment(id: number, data: any) { return { id, ...data }; }
  async deleteAssignment(id: number) { return true; }

  // --- Submissions ---
  async getSubmissions() { return []; }
  async getSubmissionsByStudent(studentId: number) { return []; }
  async getSubmissionsByQuestion(questionId: number) { return []; }
  async createSubmission(data: any) { return { id: Date.now(), created_at: new Date().toISOString(), ...data }; }

  // --- Settings ---
  async getSetting(key: string) { return mockSettings[key] || null; }
  async setSetting(key: string, value: string) { mockSettings[key] = value; return true; }
  async getAllSettings() { return { ...mockSettings }; }

  // --- Stats ---
  async classStats(classId: number) {
    const students = mockStudents.filter(s => s.class_id === classId);
    return {
      total_students: students.length,
      active_students: students.length,
      total_submissions: 120,
      avg_correct_rate: 75.5,
      trend: [
        { date: "11-28", submissions: 15, correct_rate: 70 },
        { date: "11-29", submissions: 22, correct_rate: 72 },
        { date: "11-30", submissions: 18, correct_rate: 75 },
        { date: "12-01", submissions: 28, correct_rate: 78 },
        { date: "12-02", submissions: 20, correct_rate: 76 },
        { date: "12-03", submissions: 17, correct_rate: 80 },
      ],
      knowledge_points: [
        { name: "循环结构", total: 40, correct: 32, rate: 80 },
        { name: "条件判断", total: 35, correct: 30, rate: 85.7 },
        { name: "数组", total: 25, correct: 18, rate: 72 },
        { name: "函数递归", total: 20, correct: 12, rate: 60 },
      ],
      top_students: [
        { id: 1, name: "小明", correct_rate: 95, submission_count: 30 },
        { id: 2, name: "小红", correct_rate: 88, submission_count: 28 },
      ],
      weak_students: [
        { id: 3, name: "小刚", correct_rate: 55, submission_count: 22 },
      ],
    };
  }

  async studentStats(studentId: number) {
    return {
      total_submissions: 25,
      correct_count: 20,
      correct_rate: 80,
      rank_in_class: 5,
      strengths: ["循环结构", "条件判断"],
      weaknesses: ["函数递归"],
      recent_submissions: [],
    };
  }

  async adminOverview() {
    return {
      total_teachers: 1,
      total_students: 5,
      total_classes: 3,
      total_questions: 5,
      total_submissions: 120,
      teacher_list: [{ id: 1, name: "演示老师", username: "demo", class_count: 3, student_count: 5 }],
    };
  }
  async adminClassOverview(classId: number) {
    const classObj = mockClasses.find(c => c.id === classId) || null;
    if (!classObj) return null;
    const students = mockStudents.filter(s => s.class_id === classId);
    const questions = mockQuestions.filter(q => q.teacher_id === 1);
    let totalSubmissions = 0;
    let totalCorrect = 0;
    const kpRates: Record<string, number> = {};
    const kpCounts: Record<string, number> = {};
    questions.forEach(q => {
      const s = students.filter(s => /* 简化：按知识点统计 */ 1);
      totalSubmissions += 10; // 模拟数据
      totalCorrect += 8;
    });
    return {
      className: classObj.name,
      code: classObj.code,
      teacherId: classObj.teacher_id,
      studentCount: students.length,
      totalQuestions: questions.length,
      totalSubmissions,
      avgCorrectRate: students.length > 0 ? (totalCorrect / (questions.length * students.length) * 100).toFixed(1) : "0",
      classStats: await this.classStats(classId),
    };
  }

  async adminQuestionsGrid() {
    return mockQuestions.map(q => ({
      ...q,
      teacher_name: "演示老师",
      class_name: "三年级(1)班",
      submission_count: q.submit_count,
      correct_count: q.correct_count,
    }));
  }
  async adminArchive(teacherId?: number) {
    return { generated: mockQuestions.slice(0, 3), assignments: mockAssignments };
  }
  async adminTeacherRoster() {
    return [{ id: 1, name: "演示老师", username: "demo", class_count: 3, student_count: 5, question_count: 5 }];
  }
  async adminTeacherDetail(teacherId: number) {
    return {
      id: teacherId,
      name: "演示老师",
      username: "demo",
      classes: mockClasses.map(c => ({ id: c.id, name: c.name, code: c.code, student_count: c.student_count })),
      questions: mockQuestions.map(q => ({ id: q.id, title: q.title, type: q.type, knowledge_point: q.knowledge_point, submit_count: q.submit_count, correct_count: q.correct_count })),
    };
  }

  // --- Generation jobs ---
  async createGenerationJob(data: any) { return { id: Date.now(), status: "pending", created_at: new Date().toISOString(), ...data }; }
  async getGenerationJob(id: number) { return { id, status: "completed", questions: mockQuestions.slice(0, 2), created_at: new Date().toISOString() }; }
  async listGenerationJobs() { return []; }

  // --- Contest ---
  async getContests() { return []; }
  async getContestById(id: number) { return null; }

  // --- Misc ---
  async failStaleGenerationJobs() { return; }
  async migrate() { return; }
  async seed() { return; }
  async init() { return; }

  // --- Health ---
  async health() { return { ok: true }; }

  // --- raw query passthrough (for any direct SQL) ---
  async query(...args: any[]) { return { rows: [] }; }
}

export function getStore() {
  return new MockStore() as any;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, s, h] = stored.split("$");
    if (scheme !== "scrypt" || !s || !h) return false;
    const candidate = crypto.scryptSync(password, s, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(h, "hex"));
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const s = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(password, s, 64).toString("hex");
  return `scrypt$${s}$${h}`;
}