#!/usr/bin/env bash
# 一键部署脚本（在一台装了 Docker + Docker Compose 的 Linux 服务器上运行）
# 用法：
#   1. 把本项目代码放到服务器（git clone 或上传）
#   2. cp .env.example .env  并填入 LLM_API_KEY、数据库密码等
#   3. bash deploy.sh
set -euo pipefail

cd "$(dirname "$0")"

echo "==> 1/4 检查 .env"
if [ ! -f .env ]; then
  echo "未找到 .env，正在从 .env.example 复制，请编辑后重新运行："
  cp .env.example .env
  echo "  cp .env.example .env  ->  填写 LLM_API_KEY / POSTGRES_PASSWORD 后再 bash deploy.sh"
  exit 1
fi

echo "==> 2/4 构建镜像（首次较慢，含 pnpm build）"
docker compose build app

echo "==> 3/4 启动数据库 + 应用"
docker compose up -d

echo "==> 4/4 等待健康检查"
sleep 8
PORT_APP="$(grep -E '^APP_PORT=' .env | cut -d= -f2 || true)"
PORT_APP="${PORT_APP:-8080}"
echo "应用端口：${PORT_APP}"
for i in $(seq 1 15); do
  if curl -sf "http://localhost:${PORT_APP}/" >/dev/null; then
    echo "✅ 部署成功！访问 http://<服务器IP>:${PORT_APP}"
    echo "   管理员账号 admin，密码见 .env 的 ADMIN_PASSWORD（默认 admin123，请登录后修改）"
    docker compose ps
    exit 0
  fi
  echo "  等待应用就绪... ($i/15)"
  sleep 3
done

echo "⚠️ 未探活成功，查看日志：docker compose logs -f app"
docker compose logs --tail=50 app
exit 1