#!/bin/bash
set -Eeuo pipefail

COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"

PORT=5000
DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-$PORT}"


start_service() {
    cd "${COZE_WORKSPACE_PATH}"
    echo "Starting HTTP service on port ${DEPLOY_RUN_PORT} for deploy..."
    # 强制生产模式：server.ts 依据 NODE_ENV 启用 Next 生产构建（关闭 HMR/turbopack dev），
    # 避免生产环境误跑 dev 导致周期性崩溃。
    NODE_ENV=production PORT=${DEPLOY_RUN_PORT} exec node dist/server.js
}

echo "Starting HTTP service on port ${DEPLOY_RUN_PORT} for deploy..."
start_service
