import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';

// 生产构建（next build + tsup）后 NODE_ENV=production；开发（tsx watch）下为 development。
// 必须以 NODE_ENV 为准判断模式：否则生产环境若未注入 COZE_PROJECT_ENV，
// 会误以 dev 模式启动（turbopack HMR、下发源码路径），导致页面周期性崩溃。
const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = parseInt(process.env.DEPLOY_RUN_PORT || process.env.PORT || '5000', 10);

console.log(
  `[server] mode=${dev ? 'development' : 'production'} NODE_ENV=${
    process.env.NODE_ENV || '(unset)'
  } port=${port}`,
);

// Create Next.js app
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url!, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('Internal server error');
    }
  });
  server.once('error', err => {
    console.error(err);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(
      `> Server listening at http://${hostname}:${port} as ${
        dev ? 'development' : 'production'
      }`,
    );
  });
});
