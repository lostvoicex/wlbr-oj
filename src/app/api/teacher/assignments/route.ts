import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";

export async function GET(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const store = getStore();
  const classId = Number(request.nextUrl.searchParams.get("classId") || "0") || undefined;
  const list = await store.listAssignmentsByTeacher(au.id, classId);
  return NextResponse.json({ ok: true, assignments: list });
}

export async function POST(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const classId = Number(body.classId) || 0;
  const title = String(body.title ?? "").trim();
  const deadline = body.deadline ? String(body.deadline) : null;
  const questionIds: number[] = Array.isArray(body.questionIds)
    ? body.questionIds.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
    : [];

  if (!classId) return NextResponse.json({ ok: false, error: "请选择班级" });
  if (!title) return NextResponse.json({ ok: false, error: "任务名称不能为空" });
  if (questionIds.length === 0)
    return NextResponse.json({ ok: false, error: "请至少选择一道题目" });

  const store = getStore();
  try {
    if (!(await store.classBelongsToTeacher(classId, au.id)))
      return NextResponse.json({ ok: false, error: "无权对该班级布置任务" }, { status: 403 });
    // 题目属主校验：只能布置自己题库的题
    for (const qid of questionIds) {
      if (!(await store.questionBelongsToTeacher(qid, au.id)))
        return NextResponse.json({ ok: false, error: `题目 #${qid} 不属于你，不能布置` }, { status: 403 });
    }
    const id = await store.createAssignment(au.id, classId, title, deadline, questionIds);
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    console.error("[assignments] 创建任务失败 classId=%s title=%s qids=%j", classId, title, questionIds);
    console.error((e as Error)?.stack || String(e));
    return NextResponse.json({ ok: false, error: "创建任务失败，请稍后再试" }, { status: 500 });
  }
}