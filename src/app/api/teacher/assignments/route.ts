import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";
import { parseScheduleDate } from "@/lib/schedule";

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
  const publishRaw = body.publishAt ? String(body.publishAt) : "";
  const deadlineRaw = body.deadline ? String(body.deadline) : "";
  const publishDate = publishRaw ? parseScheduleDate(publishRaw) : null;
  const deadlineDate = deadlineRaw ? parseScheduleDate(deadlineRaw) : null;
  const publishAt = publishDate ? publishDate.toISOString() : null;
  const deadline = deadlineDate ? deadlineDate.toISOString() : null;
  const questionIds: number[] = Array.isArray(body.questionIds)
    ? Array.from(new Set(body.questionIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0))) as number[]
    : [];

  if (!classId) return NextResponse.json({ ok: false, error: "请选择班级" });
  if (!title) return NextResponse.json({ ok: false, error: "任务名称不能为空" });
  if (title.length > 80) return NextResponse.json({ ok: false, error: "任务名称最多 80 字" });
  if ((publishRaw && !publishDate) || (deadlineRaw && !deadlineDate)) {
    return NextResponse.json({ ok: false, error: "发布时间或截止时间格式不正确" }, { status: 400 });
  }
  if (publishDate && deadlineDate && deadlineDate <= publishDate) {
    return NextResponse.json({ ok: false, error: "截止时间必须晚于发布时间" }, { status: 400 });
  }
  if (questionIds.length > 100) return NextResponse.json({ ok: false, error: "每套试卷最多 100 道题" });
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
    const id = await store.createAssignment(au.id, classId, title, deadline, questionIds, publishAt);
    return NextResponse.json({ ok: true, id, scheduled: !!publishDate && publishDate.getTime() > Date.now() });
  } catch (e) {
    console.error("[assignments] 创建任务失败 classId=%s title=%s qids=%j", classId, title, questionIds);
    console.error((e as Error)?.stack || String(e));
    return NextResponse.json({ ok: false, error: "创建任务失败，请稍后再试" }, { status: 500 });
  }
}