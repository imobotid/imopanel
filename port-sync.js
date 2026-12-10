const fs=require("fs"),path=require("path"),{exec}=require("child_process");
const BASE=__dirname,DF=path.join(BASE,"data.json"),AF=path.join(BASE,"allocations.json"),SD=path.join(BASE,"servers");
function rJ(f,fb){try{return JSON.parse(fs.readFileSync(f,"utf8"));}catch(e){return fb;}}
function syncPort(srvId){
  const d=rJ(DF,{servers:[]}),al=rJ(AF,{allocations:[]});
  const srvs=Array.isArray(d.servers)?d.servers:Object.values(d.servers||{});
  const s=srvs.find(x=>String(x.id)===String(srvId));if(!s)return null;
  const list=Array.isArray(al)?al:(al.allocations||[]);
  const mine=list.filter(a=>String(a.serverId||a.assignedTo||"")===String(s.id));
  const pri=mine.find(a=>a.primary||a.isPrimary)||mine[0];
  let ch=false;
  if(pri&&pri.port&&(Number(s.port)!==Number(pri.port)||(pri.ip&&s.ip!==pri.ip))){s.port=Number(pri.port);if(pri.ip)s.ip=pri.ip;ch=true;}
  if(ch)fs.writeFileSync(DF,JSON.stringify(d,null,2));
  const pt=Number(s.port||0),sp=path.join(SD,String(s.id));
  if(pt>0&&fs.existsSync(sp)){
    exec("ufw allow "+pt+" >/dev/null 2>&1");
    const cfg=path.join(sp,"server.cfg");if(fs.existsSync(cfg)){let t=fs.readFileSync(cfg,"utf8");t=/^port\s+\d+/m.test(t)?t.replace(/^port\s+\d+/m,"port "+pt):t+"\nport "+pt+"\n";fs.writeFileSync(cfg,t);}
    const env=path.join(sp,".env");if(fs.existsSync(env)){let t=fs.readFileSync(env,"utf8");if(/^PORT=/m.test(t)){t=t.replace(/^PORT=.*/m,"PORT="+pt);fs.writeFileSync(env,t);}}
    const cj=path.join(sp,"config.json");if(fs.existsSync(cj)){try{const o=JSON.parse(fs.readFileSync(cj,"utf8"));if(o&&typeof o==="object"&&"port" in o){o.port=pt;fs.writeFileSync(cj,JSON.stringify(o,null,2));}}catch(e){}}
  }
  return{ip:s.ip||"127.0.0.1",port:pt};
}
module.exports={syncPort};
