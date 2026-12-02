import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const studentId = Number(req.nextUrl.searchParams.get("studentId") || "0");
  if (!studentId || !(await requireStudentAuth(req, studentId)))
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 });
  const store = getStore();
  const result = await store.checkIn(studentId);
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}

export async function GET(req: NextRequest) {
  const studentId = Number(req.nextUrl.searchParams.get("studentId") || "0");
  if (!studentId || !(await requireStudentAuth(req, studentId)))
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 });
  const store = getStore();
  const [points, history, calendar, redemptions] = await Promise.all([
    store.getPoints(studentId),
    store.getPointHistory(studentId),
    store.getCheckInCalendar(studentId),
    store.getRedemptions(studentId),
  ]);
  return NextResponse.json({ ok: true, points, history, checkInDays: calendar, redemptions });
}
