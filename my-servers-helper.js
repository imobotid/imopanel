module.exports=(d,un,curId)=>{
const L=c=>Array.isArray(c)?c:Object.values(c||{}),srvs=L(d.servers),usrs=L(d.users);
let usr=usrs.find(x=>String(x.username||x.name||"").toLowerCase()===un);
if(!usr&&curId){const cs=srvs.find(s=>String(s.id)===String(curId));const ow=cs&&String(cs.owner||cs.username||cs.user||cs.ownerId||"").toLowerCase();if(ow)usr=usrs.find(x=>String(x.username||x.name||x.id||"").toLowerCase()===ow);}
const ef=usr?String(usr.username||usr.name||"").toLowerCase():un,uid=usr?String(usr.id||"").toLowerCase():"";
const adm=usr?(usr.role==="admin"||usr.isAdmin===true||ef==="admin"):(ef==="admin");
const own=adm?srvs:srvs.filter(s=>{const ow=[s.owner,s.ownerId,s.userId,s.username,s.user,s.createdBy].map(v=>String(v||"").toLowerCase()),ul=Array.isArray(usr&&usr.servers)?usr.servers.map(String):[];return(ef&&ow.includes(ef))||(uid&&ow.includes(uid))||ul.includes(String(s.id))||(curId&&String(s.id)===String(curId));});
return{isAdmin:adm,allowedIds:own.map(s=>String(s.id))};};
