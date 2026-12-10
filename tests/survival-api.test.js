import test from 'node:test';
import assert from 'node:assert/strict';
import {GET,POST,nameKey,TOP} from '../api/survival.js';
const post=body=>POST(new Request('http://localhost/api/survival',{method:'POST',body:JSON.stringify(body)}));
const ACCOUNT='a'.repeat(32),OTHER='b'.repeat(32);
// Fake Upstash: answers EVAL calls in order from `results`, records every command.
async function withRedis(results,fn){const original=globalThis.fetch,commands=[];let i=0;globalThis.fetch=async(url,options)=>{assert.equal(url,'https://database.invalid');const command=JSON.parse(options.body);commands.push(command);const result=typeof results==='function'?results(command):results[i++];return new Response(JSON.stringify({result}),{status:200});};try{await fn(commands);}finally{globalThis.fetch=original;}}
const env=()=>{process.env.UPSTASH_REDIS_REST_URL='https://database.invalid';process.env.UPSTASH_REDIS_REST_TOKEN='test-only-secret';};

test('missing credentials disables the global leaderboard without leaking secrets',async()=>{delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;delete process.env.KV_REST_API_URL;delete process.env.KV_REST_API_TOKEN;assert.deepEqual(await (await GET()).json(),{enabled:false,scores:[]});});

test('API validates account, name, character, signed run and plausible elapsed time',async()=>{env();
  assert.equal((await post({action:'start',name:'hi',character:'dog',account:ACCOUNT})).status,400);
  assert.equal((await post({action:'start',name:'a'.repeat(25),character:'frog',account:ACCOUNT})).status,400);
  assert.equal((await post({action:'start',name:'hi',character:'frog'})).status,400,'account required');
  assert.equal((await post({action:'start',name:'hi',character:'frog',account:'short'})).status,400);
  await withRedis(()=>1,async()=>{const start=await (await post({action:'start',name:'Tester',character:'frog',account:ACCOUNT})).json();assert.ok(start.token);
    assert.equal((await post({action:'finish',token:start.token+'x',duration:1})).status,400);
    assert.equal((await post({action:'finish',token:start.token,duration:900})).status,400);
    const forged=start.token.split('.')[0]+'.'+'😀'.repeat(21)+'a';assert.equal((await post({action:'finish',token:forged,duration:1})).status,400);});
});

test('a name owned by another account is refused with 409',async()=>{env();await withRedis([0],async commands=>{const res=await post({action:'start',name:'  ＴＥＳＴＥＲ ',character:'frog',account:OTHER});assert.equal(res.status,409);assert.equal((await res.json()).code,'name-taken');assert.equal(commands[0][0],'EVAL');assert.equal(commands[0].at(-3),'tester');assert.equal(commands[0].at(-2),OTHER);});});

test('finish saves one row per account in the v2 namespace and reports rank',async()=>{env();await withRedis([1,[1,'40',4,9]],async commands=>{
  const start=await (await post({action:'start',name:'Tester',character:'cat',account:ACCOUNT})).json();
  const data=await (await post({action:'finish',token:start.token,duration:.5})).json();
  const save=commands[1];assert.match(save[3],/^naiwa:survival:v2:run:/);assert.equal(save[4],'naiwa:survival:v2:scores');assert.equal(save[5],'naiwa:survival:v2:rows');assert.equal(save.at(-1),ACCOUNT,'account is the sorted-set member');
  const row=JSON.parse(save.at(-2));assert.deepEqual([row.name,row.character,row.duration],['Tester','cat',.5]);assert.equal(row.account,undefined,'account id is not stored in the public row');
  assert.deepEqual([data.saved,data.previous,data.rank,data.total],[true,40,5,9]);});});

test('a run that does not beat the account best reports the kept best and its rank',async()=>{env();await withRedis([1,[2,'61.5',120,300]],async()=>{const start=await (await post({action:'start',name:'Tester',character:'frog',account:ACCOUNT})).json();const data=await (await post({action:'finish',token:start.token,duration:.5})).json();assert.deepEqual([data.saved,data.best,data.replay,data.rank,data.total],[false,61.5,false,121,300]);});});

test(`leaderboard returns top ${TOP} without account ids, marks your row and gives your rank`,async()=>{env();
  const top=[OTHER,ACCOUNT],rows=[JSON.stringify({name:'B',character:'frog',duration:80}),JSON.stringify({name:'A',character:'cat',duration:70})];
  await withRedis(command=>({ZRANGE:top,HMGET:rows,ZCARD:2,ZREVRANK:1,HGET:rows[1]})[command[0]],async commands=>{
    const data=await (await GET(new Request(`http://localhost/api/survival?account=${ACCOUNT}`))).json();
    assert.deepEqual(commands[0],['ZRANGE','naiwa:survival:v2:scores',0,TOP-1,'REV']);
    assert.equal(JSON.stringify(data).includes(ACCOUNT),false);assert.equal(JSON.stringify(data).includes(OTHER),false);
    assert.deepEqual(data.scores.map(r=>[r.name,!!r.mine]),[['B',false],['A',true]]);assert.deepEqual(data.me,{rank:2,name:'A',character:'cat',duration:70});assert.equal(data.total,2);});});

test('name keys ignore case, width and surrounding spaces',()=>{assert.equal(nameKey('  ＡＢｃ '),'abc');});
