import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const studentId = Number(request.nextUrl.searchParams.get("studentId"));
  if (!studentId) {
    return NextResponse.json({ ok: false, error: "缺少学生 ID" });
  }
  if (!(await requireStudentAuth(request, studentId))) {
    return NextResponse.json({ ok: false, error: "登录已失效，请重新登录" }, { status: 401 });
  }
  const store = getStore();
  const student = await store.getStudent(studentId);
  if (!student) {
    return NextResponse.json({ ok: false, error: "学生不存在" });
  }
  const leaderboard = await store.classLeaderboard(student.class_id);
  const myRank = leaderboard.find((r: any) => r.studentId === studentId)?.rank || null;
  return NextResponse.json({ ok: true, leaderboard, myRank, className: student.className || "" });
}
