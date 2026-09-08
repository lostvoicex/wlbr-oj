import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

/** 教师维度（只读） */
export async function GET(request: Request) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, teachers: await getStore().adminTeacherRoster() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "加载失败，请稍后再试" }, { status: 500 });
  }
}