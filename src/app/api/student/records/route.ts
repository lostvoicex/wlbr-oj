import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const studentId = Number(
    request.nextUrl.searchParams.get("studentId") || "0"
  );
  if (studentId && !(await requireStudentAuth(request, studentId)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  if (!studentId) return NextResponse.json({ records: [] });
  const rows = await store.recordsByStudent(studentId);
  const typeLabel: Record<string, string> = {
    choice: "单选",
    multi: "多选",
    judge: "判断",
    program: "编程",
  };
  const records = rows.map((r) => ({
    id: r.id,
    questionId: r.question_id,
    questionTitle: r.title ?? "",
    type: r.type,
    typeLabel: typeLabel[r.type] ?? r.type,
    result: r.result,
    longResult:
      r.result === "AC" || r.result === "correct"
        ? "答对"
        : ["WA", "TLE", "RE", "CE"].includes(r.result)
          ? "未通过"
          : "答错",
    isCorrect: (r.is_correct as unknown as number) === 1,
    createdAt: r.created_at,
    difficulty: r.difficulty,
    knowledge_point: r.knowledge_point,
  }));
  return NextResponse.json({ records });
}