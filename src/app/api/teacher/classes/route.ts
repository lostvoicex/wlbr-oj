import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authTeacher } from "@/lib/auth";

export type TeacherAuth = { id: number; username: string; name: string };

export async function requireTeacher(request: NextRequest): Promise<TeacherAuth | null> {
  return authTeacher(request);
}

export async function GET(request: NextRequest) {
  const auth = await requireTeacher(request);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const store = getStore();
  const list = await store.listClassesByTeacher(auth.id);
  const classes = list.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    studentCount: c.studentCount ?? c.student_count ?? 0,
    questionCount: c.questionCount ?? c.question_count ?? 0,
    assignmentCount: c.assignmentCount ?? c.assignment_count ?? 0,
    students: (c.students || []).map((s: any) => ({ id: s.id, name: s.name })),
  }));
  return NextResponse.json({ ok: true, classes });
}

export async function POST(request: NextRequest) {
  const auth = await requireTeacher(request);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ ok: false, error: "班级名不能为空" });
  const store = getStore();
  try {
    // 班级码：优先使用教师自定义的码；为空时由系统随机生成。
    // 统一为纯 6 位数字，与学生端输入校验（/^\d{6}$/）保持一致，避免学生无法输入。
    let code = String(body.code ?? "").trim();
    if (code) {
      if (!/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { ok: false, error: "班级码需为 6 位纯数字，方便学生输入" },
          { status: 400 },
        );
      }
      const exists = await store.classByCode(code);
      if (exists) {
        return NextResponse.json(
          { ok: false, error: "该班级码已被使用，请换一个" },
          { status: 409 },
        );
      }
    } else {
      code = await store.genClassCode();
    }
    const owned = await store.createClass(name, auth.id, code);
    return NextResponse.json({ ok: true, id: owned, code });
  } catch (e) {
    const msg = String((e as Error).message || e);
    if (msg.toLowerCase().includes("unique")) {
      return NextResponse.json({ ok: false, error: "已有同名班级" });
    }
    return NextResponse.json({ ok: false, error: "创建失败" }, { status: 500 });
  }
}