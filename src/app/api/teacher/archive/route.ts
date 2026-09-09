import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";

/** 教学记录 / 归档：出题记录 + 布置记录（自动生成，只读） */
export async function GET(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const store = getStore();
  const generated = await store.archiveQuestionsByTeacher(au.id);
  const assignments = await store.archiveAssignmentsByTeacher(au.id);
  return NextResponse.json({ ok: true, generated, assignments });
}