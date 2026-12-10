const cp=require("child_process"),path=require("path");
const {syncPort}=require("./port-sync");
global.__imoLogs=global.__imoLogs||{};
function pushLog(id,chunk){
  if(!id||!chunk)return;
  const arr=global.__imoLogs[id]=global.__imoLogs[id]||[];
  String(chunk).replace(/\r\n/g,"\n").split("\n").forEach(l=>{if(l.trim())arr.push(l);});
  if(arr.length>400)arr.splice(0,arr.length-400);
}
const origSpawn=cp.spawn;
cp.spawn=function(cmd,args,opts){
  if(!Array.isArray(args)&&typeof args==="object"&&args!==null){opts=args;args=[];}
  opts=Object.assign({},opts||{});
  const cwd=String(opts.cwd||""),m=cwd.match(/servers\/([^\/]+)/),srvId=m?m[1]:null;
  if(srvId){
    const pInfo=syncPort(srvId)||{};
    opts.env=Object.assign({},process.env,opts.env||{},{FORCE_COLOR:"0",PYTHONUNBUFFERED:"1"});
    if(pInfo.port>0){opts.env.PORT=String(pInfo.port);opts.env.SERVER_PORT=String(pInfo.port);opts.env.APP_PORT=String(pInfo.port);}
    if(!/install/.test((args||[]).join(" ")))global.__imoLogs[srvId]=[];
  }
  const ch=origSpawn.call(this,cmd,args,opts);
  if(srvId){if(ch.stdout)ch.stdout.on("data",d=>pushLog(srvId,d));if(ch.stderr)ch.stderr.on("data",d=>pushLog(srvId,d));}
  return ch;
};
module.exports={pushLog};
