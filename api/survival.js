import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
const characters=new Set(['frog','small','mouse','bean','pink','chicken','cat']);
const PREFIX='naiwa:survival:v1';
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const settings=()=>({url:process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN});
function signature(data,key){return createHmac('sha256',key).update(data).digest('base64url');}
async function redis(command){const {url,token}=settings();const res=await fetch(url.replace(/\/$/,''),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error('database unavailable');const data=await res.json();if(data.error)throw Error(data.error);return data.result;}
export async function GET(){const {url,token}=settings();if(!url||!token)return response({enabled:false,scores:[]});try{const rows=await redis(['ZRANGE',`${PREFIX}:scores`,0,19,'REV']);return response({enabled:true,scores:rows.map(r=>JSON.parse(r))});}catch{return response({enabled:false,error:'排行榜暂时不可用'},503);}}
export async function POST(request){
  const {url,token}=settings();if(!url||!token)return response({enabled:false});
  let body;try{const raw=await request.text();if(raw.length>4096)return response({error:'请求过大'},413);body=JSON.parse(raw);}catch{return response({error:'请求格式有误'},400);}
  if(body.action==='start'){
    const name=typeof body.name==='string'?body.name.trim():'';if(!name||name.length>24||/[\p{C}]/u.test(name)||!characters.has(body.character))return response({error:'名字或角色无效'},400);
    const run={id:randomUUID(),name,character:body.character,startedAt:Date.now()};const encoded=Buffer.from(JSON.stringify(run)).toString('base64url');return response({enabled:true,token:`${encoded}.${signature(encoded,token)}`});
  }
  if(body.action!=='finish'||typeof body.token!=='string')return response({error:'无效操作'},400);
  const [encoded,sig,...extra]=body.token.split('.');const expected=signature(encoded||'',token);if(extra.length||typeof sig!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(sig)||sig.length!==expected.length||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return response({error:'本局凭据无效'},400);
  let run;try{run=JSON.parse(Buffer.from(encoded,'base64url').toString());}catch{return response({error:'本局凭据无效'},400);}
  const elapsed=(Date.now()-run.startedAt)/1000,duration=body.duration;
  if(typeof duration!=='number'||!Number.isFinite(duration)||duration<.5||duration>elapsed+1||elapsed>86400||elapsed<0)return response({error:'本局时间无效或已过期'},400);
  const score={id:run.id,name:run.name,character:run.character,duration:Math.round(duration*1000)/1000,endedAt:Date.now()};
  // One atomic transaction prevents replay and retains the best 1000 runs.
  const script="if redis.call('SET',KEYS[1],'1','EX',86400,'NX') then redis.call('ZADD',KEYS[2],ARGV[1],ARGV[2]);redis.call('ZREMRANGEBYRANK',KEYS[2],0,-1001);return 1 else return 0 end";
  try{const saved=await redis(['EVAL',script,2,`${PREFIX}:run:${run.id}`,`${PREFIX}:scores`,score.duration,JSON.stringify(score)]);return response({enabled:true,saved:!!saved});}catch{return response({enabled:false,error:'成绩暂时无法写入'},503);}
}
