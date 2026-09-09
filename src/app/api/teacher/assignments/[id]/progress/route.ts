import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../../classes/route";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const id = Number((await params).id);
  const store = getStore();
  if (!(await store.assignmentBelongsToTeacher(id, au.id)))
    return NextResponse.json({ ok: false, error: "无权查看该任务" }, { status: 403 });
  const rows = await store.listAssignmentProgress(id);
  return NextResponse.json({ ok: true, students: rows });
}