// 全站统计：多少人抽过签、一共抽了多少签、SSR 出货多少次。
// Vercel Function（Node 运行时），数据存在 Upstash Redis（Vercel Marketplace 一键接入）。
// 需要的环境变量（接入 Upstash 后 Vercel 会自动注入其中一组）：
//   KV_REST_API_URL + KV_REST_API_TOKEN  或  UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// 没配的时候返回 { enabled: false }，前端会隐藏全站统计。
//
// GET  /api/stats            -> { enabled, users, draws, ssr }
// POST /api/stats {vid,tier} -> 记一次抽签，返回最新数字

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const K_USERS = 'naiwa:users'; // HyperLogLog：去重计人数，内存固定 ~12KB
const K_DRAWS = 'naiwa:draws';
const K_SSR = 'naiwa:ssr';

const VID_RE = /^[a-z0-9]{8,40}$/;

async function redis(commands) {
  const r = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  return (await r.json()).map((x) => x.result);
}

const READ = [['PFCOUNT', K_USERS], ['GET', K_DRAWS], ['GET', K_SSR]];

function shape([users, draws, ssr]) {
  return { enabled: true, users: Number(users) || 0, draws: Number(draws) || 0, ssr: Number(ssr) || 0 };
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function GET() {
  if (!URL_ || !TOKEN) return json({ enabled: false });
  try {
    return json(shape(await redis(READ)));
  } catch {
    return json({ enabled: false }, 503);
  }
}

export async function POST(request) {
  if (!URL_ || !TOKEN) return json({ enabled: false });
  let body = {};
  try {
    body = await request.json();
  } catch {}
  const vid = String(body.vid || '');
  if (!VID_RE.test(vid)) return json({ error: 'bad vid' }, 400);
  const writes = [
    ['PFADD', K_USERS, vid],
    ['INCR', K_DRAWS],
  ];
  if (body.tier === 'SSR') writes.push(['INCR', K_SSR]);
  try {
    const res = await redis([...writes, ...READ]);
    return json(shape(res.slice(writes.length)));
  } catch {
    return json({ enabled: false }, 503);
  }
}
