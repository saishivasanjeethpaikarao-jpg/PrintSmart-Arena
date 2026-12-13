const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const QR=require('qrcode');
const PORT=process.env.PORT||4180, ROOT=path.join(__dirname,'public'), UP=path.join(__dirname,'uploads');
fs.mkdirSync(UP,{recursive:true});
let orders=[]; const shops={demo:{id:'demo',name:'Arena Print Demo Shop',bw:2,colour:10}};
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.pdf':'application/pdf'};
function json(res,o,c=200){res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))}
function body(req){return new Promise(r=>{let d=[];req.on('data',c=>d.push(c));req.on('end',()=>r(Buffer.concat(d)))})}
// minimal multipart parser (single file + fields)
function parseMultipart(buf,ct){
 const boundary='--'+ct.split('boundary=')[1]; const parts=buf.toString('binary').split(boundary); const fields={}; let file=null;
 for(const p of parts){ if(!p.includes('Content-Disposition'))continue;
  const name=(p.match(/name="([^"]+)"/)||[])[1]; const fname=(p.match(/filename="([^"]*)"/)||[])[1];
  const start=p.indexOf('\r\n\r\n')+4; let data=p.slice(start); if(data.endsWith('\r\n'))data=data.slice(0,-2);
  if(fname){file={name:fname,data:Buffer.from(data,'binary')}} else if(name) fields[name]=data.trim();
 } return {fields,file};
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 const u=new URL(req.url,'http://x');
 try{
 if(u.pathname==='/api/shops')return json(res,Object.values(shops));
 if(u.pathname.startsWith('/api/qr/')){const id=u.pathname.split('/')[3];const origin=`http://${req.headers.host}`;const url=`${origin}/?shop=${id}`;const png=await QR.toBuffer(url,{width:420,margin:2});res.writeHead(200,{'Content-Type':'image/png'});return res.end(png)}
 if(u.pathname==='/api/orders'&&req.method==='GET')return json(res,orders.slice().reverse());
 if(u.pathname==='/api/orders'&&req.method==='POST'){
   const buf=await body(req); const {fields,file}=parseMultipart(buf,req.headers['content-type']||'');
   if(!file||!file.data.length)return json(res,{error:'file required'},400);
   if(file.data.length>25*1024*1024)return json(res,{error:'max 25MB'},413);
   const ext=path.extname(file.name).toLowerCase();
   if(!['.pdf','.png','.jpg','.jpeg'].includes(ext))return json(res,{error:'PDF/PNG/JPG only'},400);
   const id=crypto.randomBytes(4).toString('hex'); const saved=id+ext; fs.writeFileSync(path.join(UP,saved),file.data);
   const copies=Math.max(1,parseInt(fields.copies||1)), pages=Math.max(1,parseInt(fields.pages||1));
   const colour=fields.colour==='colour'; const shop=shops[fields.shop]||shops.demo;
   const price=copies*pages*(colour?shop.colour:shop.bw);
   const o={id,shop:shop.id,customer:fields.customer||'Walk-in',phone:fields.phone||'',file:file.name,saved,copies,pages,colour:colour?'Colour':'B/W',price,status:'Pending',created:new Date().toISOString()};
   orders.push(o); return json(res,o,201);
 }
 const m=u.pathname.match(/^\/api\/orders\/(\w+)\/(approve|reject|done)$/);
 if(m&&req.method==='POST'){const o=orders.find(x=>x.id===m[1]);if(!o)return json(res,{error:'not found'},404);o.status=m[2]==='approve'?'Approved':m[2]==='reject'?'Rejected':'Done';return json(res,o)}
 if(u.pathname.startsWith('/files/')){const f=path.basename(u.pathname);const p=path.join(UP,f);if(!fs.existsSync(p))return json(res,{error:'not found'},404);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Content-Disposition':u.searchParams.get('dl')?'attachment':'inline'});return fs.createReadStream(p).pipe(res)}
 let file=u.pathname==='/'?'/index.html':u.pathname; const p=path.join(ROOT,file);
 if(fs.existsSync(p)&&fs.statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'text/plain'});return fs.createReadStream(p).pipe(res)}
 json(res,{error:'not found'},404);
 }catch(e){json(res,{error:String(e.message||e)},500)}
});
if(require.main===module)server.listen(PORT,()=>console.log(`Arena Print http://localhost:${PORT}`));
module.exports=server;
