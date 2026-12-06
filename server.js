const http=require('http'),fs=require('fs'),path=require('path'),{spawn,execFile}=require('child_process');
const PORT=process.env.PORT||3000,PUB=path.join(__dirname,'public');
const MAXC=+process.env.MAX_CONCURRENT||2,PER_IP=+process.env.PER_IP_PER_MIN||5,GLOBAL=+process.env.GLOBAL_PER_MIN||30;
const RE=[/^https:\/\/(www\.)?instagram\.com\/(reels?|p|tv)\/[A-Za-z0-9_-]+\/?(\?.*)?$/,/^https:\/\/(www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/)[A-Za-z0-9_-]+[^\s]*$/,/^https:\/\/youtu\.be\/[A-Za-z0-9_-]+[^\s]*$/,/^https:\/\/(www\.|mobile\.)?(x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+[^\s]*$/];
let active=0;const hits=new Map();let gHits=[];
function limited(ip){const n=Date.now();gHits=gHits.filter(t=>n-t<6e4);if(gHits.length>=GLOBAL)return true;
 const a=(hits.get(ip)||[]).filter(t=>n-t<6e4);if(a.length>=PER_IP){hits.set(ip,a);return true}a.push(n);hits.set(ip,a);gHits.push(n);return false}
setInterval(()=>{const n=Date.now();for(const[k,v]of hits)if(!v.some(t=>n-t<6e4))hits.delete(k)},6e4);
const json=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
const types={'.html':'text/html; charset=utf-8','.xml':'application/xml','.txt':'text/plain'};
http.createServer((req,res)=>{
 const u=new URL(req.url,'http://x'),ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
 if(u.pathname==='/health')return json(res,200,{ok:true});
 if(u.pathname==='/api/resolve'||u.pathname==='/api/dl'){
  const link=u.searchParams.get('url')||'';
  if(!RE.some(r=>r.test(link)))return json(res,400,{error:'Paste a public Instagram, YouTube or X video link.'});
  if(limited(ip)||active>=MAXC)return json(res,429,{error:'Busy, try again in a minute.'});
  active++;let done=false;const fin=()=>{if(!done){done=true;active--}};
  if(u.pathname==='/api/resolve'){
   execFile('yt-dlp',['--no-playlist','--no-warnings','--sleep-requests','1','-j',link],{timeout:25000,maxBuffer:5e6},(e,out)=>{fin();
    if(e)return json(res,502,{error:'Could not fetch this Reel. It may be private or blocked.'});
    try{const j=JSON.parse(out);json(res,200,{title:(j.title||'Video').slice(0,120),thumb:j.thumbnail||null,dl:'/api/dl?url='+encodeURIComponent(link)})}catch{json(res,502,{error:'Unexpected response.'})}});
   return}
  const p=spawn('yt-dlp',['--no-playlist','--no-warnings','-f','mp4/best','-o','-',link]);
  const t=setTimeout(()=>p.kill(),60000);let started=false;
  p.stdout.once('data',()=>{started=true});
  res.writeHead(200,{'content-type':'video/mp4','content-disposition':'attachment; filename="video.mp4"'});
  p.stdout.pipe(res);p.on('close',()=>{clearTimeout(t);fin();res.end()});req.on('close',()=>p.kill());return}
 let f=path.normalize(path.join(PUB,u.pathname));if(!f.startsWith(PUB))return json(res,403,{});
 if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 if(!fs.existsSync(f)){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)
}).listen(PORT,()=>console.log('listening',PORT));
