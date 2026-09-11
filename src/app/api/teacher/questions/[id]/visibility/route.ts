import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../../classes/route";

/**
 * 教师切换题目可见性（放入/移出自由练习池）。
 * body: { visibility: 'public' | 'private' }
 * - public：学生端练习池可自由刷；
 * - private：学生仅能通过布置的任务看到。
 * 属主校验：非本题属主教师返回 403。布置任务不改变 visibility。
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const au = await requireTeacher(request);
  if (!au)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  if (!id)
    return NextResponse.json({ ok: false, error: "题目不存在" }, { status: 404 });

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const visibility = body?.visibility === "public" ? "public" : "private";

  const store = getStore();
  const q = await store.getQuestion(id);
  if (!q)
    return NextResponse.json({ ok: false, error: "题目不存在" }, { status: 404 });
  const owns = await store.questionBelongsToTeacher(id, au.id);
  if (!owns)
    return NextResponse.json({ ok: false, error: "无权操作该题目" }, { status: 403 });

  await store.setQuestionVisibility(id, visibility);
  return NextResponse.json({ ok: true, id, visibility });
}

export const dynamic = "force-dynamic";
