# ============================================================
# wlbr小助手 · 少儿编程 OJ 刷题系统  ——  生产镜像（多阶段构建）
# 平台要求：常驻 Node 服务（不支持 Vercel/Netlify 等 Serverless）
# ============================================================

# ---------- 阶段 1：安装依赖 ----------
FROM node:24-slim AS deps
WORKDIR /app
# 判题沙箱必需的系统命令：g++(C++) 与 python3(Python)
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential python3 \
    && rm -rf /var/lib/apt/lists/*
# 启用 pnpm（仅允许 pnpm，禁止 npm/yarn）
RUN corepack enable
COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile || pnpm install

# ---------- 阶段 2：生产构建 ----------
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml* ./
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 内部会执行 next build + tsup（产物：.next / dist/server.js）
RUN pnpm build

# ---------- 阶段 3：生产运行 ----------
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
# 运行期判题沙箱同样需要 g++/python3
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential python3 curl \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable
# 复用与构建完全一致的依赖树，保证稳定性
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/next.config.* ./
# public 静态资源存在则复制
COPY --from=build /app/public ./public
# 注：favicon 等 app 路由静态资源已包含在 .next 构建产物中，无需单独 COPY

# 端口：服务端读 DEPLOY_RUN_PORT || PORT || 5000
ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fs "http://localhost:${PORT:-3000}/" -o /dev/null || exit 1
CMD ["node", "dist/server.js"]