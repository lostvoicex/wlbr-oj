import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET() {
  const store = getStore();
  const classesRow = await store.listClasses();
  const classes = [];
  for (const c of classesRow) {
    const students = await store.studentsByClass(c.id);
    classes.push({
      id: c.id,
      name: c.name,
      students: students.map((s) => ({ id: s.id, name: s.name })),
    });
  }
  return NextResponse.json({ classes });
}

export const dynamic = "force-dynamic";