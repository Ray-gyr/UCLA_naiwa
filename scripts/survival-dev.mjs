import {createServer} from 'node:http';
import {createServer as createViteServer} from 'vite';
try{process.loadEnvFile('.env');}catch{}
const {GET,POST}=await import('../api/survival.js');
const vite=await createViteServer({server:{middlewareMode:true},appType:'mpa'});
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname!=='/api/survival'){
    if(url.pathname==='/')req.url='/survival.html';
    return vite.middlewares(req,res,()=>{res.writeHead(404);res.end('Not found');});
  }
  try{
    if(!['GET','POST'].includes(req.method)){res.writeHead(405);return res.end();}
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4096){res.writeHead(413);return res.end();}}
    const request=new Request(url,{method:req.method,...(req.method==='POST'?{body:raw}:{})});
    const result=await (req.method==='GET'?GET(request):POST(request));
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());
  }catch{res.writeHead(500);res.end('Server error');}
});
const port=Number(process.env.SURVIVAL_PORT||5180);
server.listen(port,'127.0.0.1',()=>console.log(`3D survival: http://127.0.0.1:${port}/survival.html\nModels: http://127.0.0.1:${port}/models.html`));
async function close(){await new Promise(resolve=>server.close(resolve));await vite.close();}
process.once('SIGINT',()=>close().then(()=>process.exit()));process.once('SIGTERM',()=>close().then(()=>process.exit()));
