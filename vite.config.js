import { defineConfig } from 'vite';

// og:image 必须是绝对地址。Vercel 构建时会提供 VERCEL_PROJECT_PRODUCTION_URL；
// 绑定了自定义域名的话可以设置 SITE_URL 环境变量覆盖。
const siteUrl =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');

// 本地开发时模拟 /api/stats（线上是 api/stats.js + Upstash Redis），数字存在内存里，重启清零
function devStatsMock() {
  const visitors = new Set();
  const users = new Set();
  let draws = 1234; // 给个假底数，本地看起来不寂寞
  let ssr = 9;
  const snapshot = () => ({ enabled: true, visitors: visitors.size + 912, users: users.size + 666, draws, ssr });
  return {
    name: 'dev-stats-mock',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/stats', (req, res) => {
        const send = (data) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };
        if (req.method !== 'POST') return send(snapshot());
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => {
          try {
            const body = JSON.parse(raw || '{}');
            if (body.vid) visitors.add(body.vid);
            if (body.event !== 'visit') {
              if (body.vid) users.add(body.vid);
              draws++;
              if (body.tier === 'SSR') ssr++;
            }
          } catch {}
          send(snapshot());
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [
    {
      name: 'site-url',
      transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl.replace(/\/$/, '')),
    },
    devStatsMock(),
  ],
});
