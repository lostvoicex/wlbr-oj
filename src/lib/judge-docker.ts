// Docker 判题机预留接口：未来用容器化判题替换 src/lib/judge.ts 的子进程实现时，
// 只需实现本接口并在 route 中切换，判题协议保持一致。
import type { RunResult, TestCase } from "./judge";

export interface DockerJudgeOptions {
  language: "cpp" | "python";
  code: string;
  testCases: TestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
  image?: string;
}

export interface DockerJudge {
  judge(opts: DockerJudgeOptions): Promise<RunResult>;
}
