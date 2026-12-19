"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TeacherClassDetailPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/teacher");
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center text-slate-500">
      正在跳转到教师工作台...
    </div>
  );
}
