import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudent } from "@/lib/auth";

/** 学生可见任务列表（本人班级、未结束），含进度 */
export async function GET(request: NextRequest) {
  const studentId = Number(request.nextUrl.searchParams.get("studentId") || "0");
  if (!studentId) return NextResponse.json({ ok: false, error: "参数不完整" });
  if (!(await requireStudent(request)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  const list = await store.listStudentAssignments(studentId);
  return NextResponse.json({ ok: true, assignments: list });
}