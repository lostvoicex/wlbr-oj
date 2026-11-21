// mammoth 未附带 TypeScript 类型声明，这里给出本项目用到的最小声明。
declare module "mammoth" {
  interface ExtractResult {
    value: string;
    messages: unknown[];
  }
  const mammoth: {
    extractRawText(input: { buffer: Buffer }): Promise<ExtractResult>;
  };
  export default mammoth;
}
