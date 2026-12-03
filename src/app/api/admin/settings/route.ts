import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

const DEFAULT_SETTINGS = {
  siteName: "瓦力贝尔成长智学平台",
  allowRegister: false,
  maintenanceMode: false,
  defaultLanguage: "zh-CN",
  maxFileSize: 10,
};

/** 获取系统设置 */
export async function GET(request: Request) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const store = getStore();
    const settings: Record<string, any> = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const v = await store.getSetting(key);
      settings[key] = v !== null ? (v === "true" ? true : v === "false" ? false : isNaN(Number(v)) ? v : Number(v)) : DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS];
    }
    return NextResponse.json({ ok: true, settings });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "加载失败，请稍后再试" }, { status: 500 });
  }
}

/** 更新系统设置 */
export async function PUT(request: Request) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const body = await request.json().catch(() => ({}));
    const store = getStore();
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (body[key] !== undefined) {
        await store.setSetting(key, String(body[key]));
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "保存失败，请稍后再试" }, { status: 500 });
  }
}