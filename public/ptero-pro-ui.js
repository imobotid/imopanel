(function(){
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))menu.style.display="none";});
async function postAct(sid,op,relPath,newName){
  const r=await fetch("/api/ptero/file-action/"+sid,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,relPath,newName})});
  const j=await r.json();if(j.ok)location.reload();else alert(j.error||"Gagal memproses aksi");
}
function openDotsMenu(btn,sid,rp,fn,rowEl,origBtn){
  menu.innerHTML="";const isZip=/\.zip$/i.test(fn);
  const add=(lbl,cls,fnClick)=>{const b=document.createElement("button");b.type="button";b.textContent=lbl;if(cls)b.className=cls;b.onclick=()=>{menu.style.display="none";fnClick();};menu.appendChild(b);};
  add("Edit / Buka","",()=>{const t=rowEl.querySelector("a,span,td:nth-child(2)");if(t)t.click();});
  add("Rename","",()=>{const nn=prompt("Nama baru untuk "+fn+":",fn);if(nn&&nn.trim()&&nn!==fn)postAct(sid,"rename",rp,nn.trim());});
  add("Duplicate","",()=>postAct(sid,"duplicate",rp));
  if(isZip)add("Unarchive / Ekstrak","",()=>{if(origBtn&&/extract|ekstrak/i.test(origBtn.textContent||""))origBtn.click();});
  else add("Archive (.zip)","",()=>postAct(sid,"archive",rp));
  add("Download","",()=>{window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);});
  add("Delete","danger",()=>{if(confirm("Yakin hapus "+fn+"?"))if(origBtn&&/del|hapus/i.test(origBtn.textContent||""))origBtn.click();else postAct(sid,"delete",rp);});
  const rc=btn.getBoundingClientRect();menu.style.display="block";
  menu.style.left=Math.max(8,Math.min(window.innerWidth-185,rc.right-175))+"px";
  menu.style.top=Math.min(window.innerHeight-250,rc.bottom+4)+"px";
}
let restored=false;
document.addEventListener("click",e=>{
  const b=e.target.closest("button,a");if(!b)return;const tx=(b.textContent||"").trim();
  if(/kembali|servers/i.test(tx)&&tx.length<=20){sessionStorage.removeItem("imo_srv_ip");sessionStorage.removeItem("imo_tab");restored=true;return;}
  if(/^(konsol|console|manajer file|file manager|jaringan|network|backup|jadwal|startup)/i.test(tx))sessionStorage.setItem("imo_tab",tx);
  const card=b.closest("div");if(card&&/console|file manager/i.test(tx)){const ip=(card.innerText||"").match(/\d+\.\d+\.\d+\.\d+:\d+/);if(ip)sessionStorage.setItem("imo_srv_ip",ip[0]);if(/file manager/i.test(tx))sessionStorage.setItem("imo_tab","Manajer File");}
},true);
function applyProUI(){
  const hdr=document.querySelector("header");
  if(hdr&&!hdr.dataset.imoHdrFix){hdr.dataset.imoHdrFix="1";[...hdr.querySelectorAll("button,a")].forEach(b=>{if(/logout|keluar/i.test((b.textContent||"")+(b.title||""))){b.style.cssText+=";display:inline-flex!important;align-items:center!important;flex-shrink:0!important;margin-left:auto!important;background:#334155!important;color:#f8fafc!important";if(window.innerWidth<520)b.textContent="Keluar";}});}
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);
  if(sm){const ipm=(document.body.innerText||"").match(/Alamat:\s*([\d.:]+)/i);if(ipm)sessionStorage.setItem("imo_srv_ip",ipm[1]);}
  else if(!restored&&sessionStorage.getItem("imo_srv_ip")){
    const sip=sessionStorage.getItem("imo_srv_ip"),stab=sessionStorage.getItem("imo_tab");
    const card=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").includes(sip)&&d.querySelector("button")&&d.children.length<=8);
    if(card){const btn=[...card.querySelectorAll("button")].find(b=>/console/i.test(b.textContent||""));if(btn){restored=true;btn.click();if(stab&&!/konsol|console/i.test(stab))setTimeout(()=>{const tb=[...document.querySelectorAll("button,a")].find(x=>(x.textContent||"").trim().toLowerCase()===stab.toLowerCase());if(tb)tb.click();},250);}}
  }
  document.querySelectorAll("div").forEach(c=>{const tx=c.innerText||"";if(/\d+\.\d+\.\d+\.\d+:\d+/.test(tx)&&(tx.includes("ONLINE")||tx.includes("OFFLINE"))&&c.querySelector("button")&&c.children.length<=8){c.style.borderRight=tx.includes("ONLINE")?"4px solid #10b981":"4px solid #ef4444";}});
  if(sm&&document.body.innerText.includes("Direktori :")){
    const sid=sm[1],pm=(document.body.innerText||"").match(/Direktori\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
    document.querySelectorAll("table").forEach(t=>{if((t.innerText||"").includes("NAMA FILE"))t.classList.add("imo-fm-table");});
    document.querySelectorAll(".imo-fm-table tbody tr").forEach(row=>{
      const tds=row.querySelectorAll("td");if(tds[3]&&tds[3].textContent.includes("Invalid"))tds[3].textContent="—";
      if(row.dataset.imoDotsDone)return;
      const actB=[...row.querySelectorAll("button")].find(b=>/^(del|hapus|delete|extract|ekstrak)$/i.test((b.textContent||"").trim()));if(!actB)return;
      const nameCell=tds[1]||tds[0];if(!nameCell)return;const fn=(nameCell.textContent||"").trim().replace(/\/$/,"");if(!fn||fn==="..")return;
      row.dataset.imoDotsDone="1";const rp=curDir?(curDir+"/"+fn):fn;actB.style.display="none";
      const dots=document.createElement("button");dots.type="button";dots.className="imo-dots-btn";dots.textContent="⋮";
      dots.onclick=e=>{e.stopPropagation();openDotsMenu(dots,sid,rp,fn,row,actB);};
      actB.parentElement.appendChild(dots);
    });
  }
}
setInterval(applyProUI,350);window.addEventListener("load",applyProUI);
})();
