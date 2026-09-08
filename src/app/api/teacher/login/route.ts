import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { signTeacherToken } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const { password } = await request.json();
  const store = getStore();
  const hash = store.getSetting("teacher_password_hash");
  if (!hash || !verifyPassword(String(password || ""), hash)) {
    return NextResponse.json({ ok: false, error: "老师密码不正确" });
  }
  return NextResponse.json({ ok: true, token: signTeacherToken() });
}