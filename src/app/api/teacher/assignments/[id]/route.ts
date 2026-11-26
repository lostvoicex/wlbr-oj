import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  if (!id) return NextResponse.json({ ok: false, error: "任务不存在" }, { status: 404 });

  const store = getStore();
  if (!(await store.assignmentBelongsToTeacher(id, au.id)))
    return NextResponse.json({ ok: false, error: "无权查看该任务" }, { status: 403 });
  const a = await store.getAssignment(id);
  if (!a) return NextResponse.json({ ok: false, error: "任务不存在" }, { status: 404 });
  const cls = await store.getClass(a.class_id);
  // 取任务内题目简略信息（用于题干预览/卷子）
  const items: any[] = [];
  for (const qid of a.question_ids) {
    const q = await store.getQuestion(qid);
    if (q) {
      items.push({
        id: q.id,
        type: q.type,
        language: q.language,
        difficulty: q.difficulty,
        title: q.title,
        stem: q.stem,
        exam_ref: q.exam_ref || "",
      });
    }
  }
  return NextResponse.json({
    ok: true,
    assignment: {
      id: a.id,
      class_id: a.class_id,
      className: cls ? String(cls.name) : "",
      title: a.title,
      publish_at: a.publish_at,
      deadline: a.deadline,
      ended: a.ended,
      created_at: a.created_at,
      items,
    },
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  const store = getStore();
  if (!(await store.assignmentBelongsToTeacher(id, au.id)))
    return NextResponse.json({ ok: false, error: "无权删除该任务" }, { status: 403 });
  await store.deleteAssignment(id);
  return NextResponse.json({ ok: true });
}

/** PATCH: 结束/恢复任务（ended） */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  const body = await request.json().catch(() => ({}));
  const store = getStore();
  if (!(await store.assignmentBelongsToTeacher(id, au.id)))
    return NextResponse.json({ ok: false, error: "无权操作该任务" }, { status: 403 });
  await store.setAssignmentEnded(id, body.ended === true);
  return NextResponse.json({ ok: true });
}