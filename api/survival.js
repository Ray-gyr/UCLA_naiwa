import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
const characters=new Set(['frog','small','mouse','bean','pink','chicken','cat']);
// v2: one row per device account. v1 (one row per run, keyed by JSON) is left untouched as a backup.
const PREFIX='naiwa:survival:v2';
const KEYS={scores:`${PREFIX}:scores`,rows:`${PREFIX}:rows`,names:`${PREFIX}:names`,accounts:`${PREFIX}:accounts`};
export const TOP=100;
// Names are exclusive: compared trimmed, width-normalised and case-insensitive.
export const nameKey=name=>name.trim().normalize('NFKC').toLowerCase();
// The account id is a random secret kept in the player's browser; it is never sent back in the leaderboard.
const validAccount=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{16,64}$/.test(value);
const validName=name=>!!name&&name.length<=24&&!/[\p{C}]/u.test(name);
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const settings=()=>({url:process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN});
function signature(data,key){return createHmac('sha256',key).update(data).digest('base64url');}
async function redis(command){const {url,token}=settings();const res=await fetch(url.replace(/\/$/,''),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error('database unavailable');const data=await res.json();if(data.error)throw Error(data.error);return data.result;}

// Claim a name for an account (KEYS: names, accounts, rows; ARGV: name key, account, display name).
// Releases the account's previous name and renames its board row. Returns 0 if someone else owns the name.
export const CLAIM_NAME="local owner=redis.call('HGET',KEYS[1],ARGV[1]) if owner and owner~=ARGV[2] then return 0 end "+
  "local before=redis.call('HGET',KEYS[2],ARGV[2]) if before and before~=ARGV[1] and redis.call('HGET',KEYS[1],before)==ARGV[2] then redis.call('HDEL',KEYS[1],before) end "+
  "redis.call('HSET',KEYS[1],ARGV[1],ARGV[2]) redis.call('HSET',KEYS[2],ARGV[2],ARGV[1]) "+
  "local row=redis.call('HGET',KEYS[3],ARGV[2]) if row then local r=cjson.decode(row) r.name=ARGV[3] redis.call('HSET',KEYS[3],ARGV[2],cjson.encode(r)) end return 1";
// Save a finished run (KEYS: run marker, scores, rows; ARGV: duration, row JSON, account).
// Rejects replays and keeps only the account's best run.
// Returns {status, previous or kept best, 0-based rank of the account's best, accounts on the board};
// status 0 = replay, 1 = new best, 2 = not better than the kept best.
export const SAVE_BEST="if not redis.call('SET',KEYS[1],'1','EX',86400,'NX') then return {0,'0',-1,0} end "+
  "local prev=redis.call('ZSCORE',KEYS[2],ARGV[3]) local status=2 "+
  "if not prev or tonumber(prev)<tonumber(ARGV[1]) then status=1 redis.call('ZADD',KEYS[2],ARGV[1],ARGV[3]) redis.call('HSET',KEYS[3],ARGV[3],ARGV[2]) end "+
  "return {status,prev or '0',redis.call('ZREVRANK',KEYS[2],ARGV[3]),redis.call('ZCARD',KEYS[2])}";

export async function GET(request){
  const {url,token}=settings();if(!url||!token)return response({enabled:false,scores:[]});
  const account=request?new URL(request.url).searchParams.get('account'):null;
  try{
    const top=await redis(['ZRANGE',KEYS.scores,0,TOP-1,'REV']),rows=top.length?await redis(['HMGET',KEYS.rows,...top]):[];
    const scores=rows.map((row,i)=>row&&{...JSON.parse(row),...(top[i]===account?{mine:true}:{})}).filter(Boolean);
    const total=await redis(['ZCARD',KEYS.scores]);let me=null;
    if(validAccount(account)){const rank=await redis(['ZREVRANK',KEYS.scores,account]);if(rank!==null){const row=JSON.parse(await redis(['HGET',KEYS.rows,account]));me={rank:rank+1,name:row.name,character:row.character,duration:row.duration};}}
    return response({enabled:true,scores,total,me});
  }catch{return response({enabled:false,error:'排行榜暂时不可用'},503);}
}
export async function POST(request){
  const {url,token}=settings();if(!url||!token)return response({enabled:false});
  let body;try{const raw=await request.text();if(raw.length>4096)return response({error:'请求过大'},413);body=JSON.parse(raw);}catch{return response({error:'请求格式有误'},400);}
  if(body.action==='start'){
    const name=typeof body.name==='string'?body.name.trim():'';if(!validName(name)||!characters.has(body.character)||!validAccount(body.account))return response({error:'名字或角色无效'},400);
    try{if(!await redis(['EVAL',CLAIM_NAME,3,KEYS.names,KEYS.accounts,KEYS.rows,nameKey(name),body.account,name]))return response({error:'这个名字已经有奶蛙用了，换一个吧。',code:'name-taken'},409);}catch{return response({enabled:false});}
    const run={id:randomUUID(),account:body.account,name,character:body.character,startedAt:Date.now()};const encoded=Buffer.from(JSON.stringify(run)).toString('base64url');return response({enabled:true,token:`${encoded}.${signature(encoded,token)}`});
  }
  if(body.action!=='finish'||typeof body.token!=='string')return response({error:'无效操作'},400);
  const [encoded,sig,...extra]=body.token.split('.');const expected=signature(encoded||'',token);if(extra.length||typeof sig!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(sig)||sig.length!==expected.length||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return response({error:'本局凭据无效'},400);
  let run;try{run=JSON.parse(Buffer.from(encoded,'base64url').toString());}catch{return response({error:'本局凭据无效'},400);}
  if(!validAccount(run.account))return response({error:'本局凭据无效'},400);
  const elapsed=(Date.now()-run.startedAt)/1000,duration=body.duration;
  if(typeof duration!=='number'||!Number.isFinite(duration)||duration<.5||duration>elapsed+1||elapsed>86400||elapsed<0)return response({error:'本局时间无效或已过期'},400);
  const score={name:run.name,character:run.character,duration:Math.round(duration*1000)/1000,endedAt:Date.now()};
  try{
    const [status,value,rank,total]=await redis(['EVAL',SAVE_BEST,3,`${PREFIX}:run:${run.id}`,KEYS.scores,KEYS.rows,score.duration,JSON.stringify(score),run.account]);
    const previous=Number(value)||0;
    return response({enabled:true,saved:status===1,replay:status===0,previous:status===1?previous:null,best:status===2?previous:score.duration,rank:rank>=0?rank+1:null,total});
  }catch{return response({enabled:false,error:'成绩暂时无法写入'},503);}
}
