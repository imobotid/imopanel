(function(){
const st=document.createElement("style");st.textContent=".imo-dots-btn{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:3px 10px;font-size:16px;font-weight:700;cursor:pointer;line-height:1.1}.imo-dots-btn:hover{background:#334155}#imo-ctx-menu{position:fixed;min-width:175px;background:#0f172a;border:1px solid #334155;border-radius:8px;box-shadow:0 10px 25px rgba(0,0,0,.75);z-index:99999;padding:5px;display:none;font-family:system-ui,sans-serif}#imo-ctx-menu button{width:100%;text-align:left;background:transparent;border:none;color:#e2e8f0;padding:8px 10px;border-radius:6px;font-size:12.5px;cursor:pointer;display:block}#imo-ctx-menu button:hover{background:#1e293b}#imo-ctx-menu button.danger{color:#f87171}#imo-ctx-menu button.danger:hover{background:rgba(239,68,68,.15)}";document.head.appendChild(st);
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))menu.style.display="none";});
async function postAct(sid,op,relPath,newName){const r=await fetch("/api/ptero/file-action/"+sid,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,relPath,newName})});const j=await r.json();if(j.ok)location.reload();else alert(j.error||"Gagal memproses aksi");}
function openDotsMenu(btn,sid,rp,fn,rowEl,origBtn){
  menu.innerHTML="";const isZip=/\.zip$/i.test(fn);
  const add=(lbl,cls,fnClick)=>{const b=document.createElement("button");b.type="button";b.textContent=lbl;if(cls)b.className=cls;b.onclick=()=>{menu.style.display="none";fnClick();};menu.appendChild(b);};
  add("Edit / Buka Item","",()=>{const t=rowEl.querySelector("a,span,td:nth-child(2)");if(t)t.click();});
  add("Rename (Ganti Nama)","",()=>{const nn=prompt("Nama baru untuk "+fn+":",fn);if(nn&&nn.trim()&&nn!==fn)postAct(sid,"rename",rp,nn.trim());});
  add("Duplicate (Salin)","",()=>postAct(sid,"duplicate",rp));
  if(isZip)add("Unarchive / Ekstrak","",()=>{if(origBtn&&/extract|ekstrak/i.test(origBtn.textContent||""))origBtn.click();else{const cb=rowEl.querySelector("input[type=checkbox]");const ex=[...document.querySelectorAll("button")].find(b=>/extract|ekstrak/i.test(b.textContent||""));if(cb&&!cb.checked)cb.click();if(ex)setTimeout(()=>ex.click(),100);}});
  else add("Archive (.zip)","",()=>postAct(sid,"archive",rp));
  add("Download / Unduh","",()=>{window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);});
  add("Delete / Hapus","danger",()=>{if(confirm("Yakin hapus "+fn+"?"))if(origBtn&&/del|hapus/i.test(origBtn.textContent||""))origBtn.click();else postAct(sid,"delete",rp);});
  const rc=btn.getBoundingClientRect();menu.style.display="block";
  menu.style.left=Math.max(8,Math.min(window.innerWidth-190,rc.right-175))+"px";
  menu.style.top=Math.min(window.innerHeight-250,rc.bottom+4)+"px";
}
let restoredOnce=false;
document.addEventListener("click",e=>{
  const b=e.target.closest("button,a");if(!b)return;const tx=(b.textContent||"").trim();
  if(/kembali|servers/i.test(tx)&&tx.length<=20){sessionStorage.removeItem("imo_srv");sessionStorage.removeItem("imo_tab");restoredOnce=true;return;}
  if(/^(konsol|console|manajer file|file manager|jaringan|network|backup|pengaturan|settings)$/i.test(tx))sessionStorage.setItem("imo_tab",tx);
  const card=b.closest("div");if(card&&/console|file manager/i.test(tx)){const ip=(card.innerText||"").match(/\d+\.\d+\.\d+\.\d+:\d+/);if(ip)sessionStorage.setItem("imo_srv_ip",ip[0]);if(/file manager/i.test(tx))sessionStorage.setItem("imo_tab","Manajer File");}
},true);
function keepServerOnRefresh(){
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);
  if(sm){sessionStorage.setItem("imo_srv",sm[1]);const ipm=(document.body.innerText||"").match(/Alamat:\s*([\d.:]+)/i);if(ipm)sessionStorage.setItem("imo_srv_ip",ipm[1]);return;}
  if(restoredOnce)return;const savedIp=sessionStorage.getItem("imo_srv_ip"),savedTab=sessionStorage.getItem("imo_tab");
  if(!savedIp)return;
  const card=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").includes(savedIp)&&d.querySelector("button")&&d.children.length<=8);
  if(card){const btn=[...card.querySelectorAll("button")].find(b=>/console/i.test(b.textContent||""));if(btn){restoredOnce=true;btn.click();if(savedTab&&!/konsol|console/i.test(savedTab))setTimeout(()=>{const tb=[...document.querySelectorAll("button,a")].find(x=>(x.textContent||"").trim().toLowerCase()===savedTab.toLowerCase());if(tb)tb.click();},250);}}
}
function runDlTools(){
  const hdr=document.querySelector("header");if(hdr&&!hdr.dataset.imoMobileFix){hdr.dataset.imoMobileFix="1";[...hdr.querySelectorAll("button,a")].forEach(b=>{if(/logout|keluar/i.test((b.textContent||"")+(b.title||""))){b.style.cssText+=";display:inline-flex!important;align-items:center!important;flex-shrink:0!important;margin-left:auto!important";if(window.innerWidth<480)b.textContent="Keluar";}});}
keepServerOnRefresh();
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);if(!sm)return;const sid=sm[1];
  const pm=(document.body.innerText||"").match(/Direktori\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
  if(document.body.innerText.includes("Direktori :"))document.querySelectorAll("tbody tr").forEach(row=>{
    if(row.dataset.imoDotsDone)return;
    const actB=[...row.querySelectorAll("button")].find(b=>/^(del|hapus|delete|extract|ekstrak)$/i.test((b.textContent||"").trim()));if(!actB)return;
    const tds=row.querySelectorAll("td"),nameCell=tds[1]||tds[0];if(!nameCell)return;
    const fn=(nameCell.textContent||"").trim().replace(/\/$/,"");if(!fn||fn==="..")return;
    row.dataset.imoDotsDone="1";const rp=curDir?(curDir+"/"+fn):fn;
    actB.style.display="none";
    const dots=document.createElement("button");dots.type="button";dots.className="imo-dots-btn";dots.textContent="⋮";
    dots.onclick=e=>{e.stopPropagation();openDotsMenu(dots,sid,rp,fn,row,actB);};
    actB.parentElement.appendChild(dots);
  });
}
setInterval(runDlTools,450);window.addEventListener("load",runDlTools);
})();
