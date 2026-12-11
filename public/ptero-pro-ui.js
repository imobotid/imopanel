(function(){
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
const hideMenu=()=>{if(menu.style.display==="block")menu.style.display="none";};
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))hideMenu();});
window.addEventListener("scroll",hideMenu,true);window.addEventListener("resize",hideMenu);
async function postAct(sid,op,relPath,newName){
  const r=await fetch("/api/ptero/file-action/"+sid,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,relPath,newName})});
  const j=await r.json();if(j.ok)location.reload();else alert(j.error||"Gagal memproses aksi");
}
function openDotsMenu(btn,sid,rp,fn,rowEl,origBtn){
  menu.innerHTML="";const isZip=/\.zip$/i.test(fn);
  const add=(lbl,cls,fnClick)=>{const b=document.createElement("button");b.type="button";b.textContent=lbl;if(cls)b.className=cls;b.onclick=()=>{hideMenu();fnClick();};menu.appendChild(b);};
  add("Edit / Buka","",()=>{const t=rowEl.querySelector("a,span,td:nth-child(2)");if(t)t.click();});
  add("Rename","",()=>{const nn=prompt("Nama baru untuk "+fn+":",fn);if(nn&&nn.trim()&&nn!==fn)postAct(sid,"rename",rp,nn.trim());});
  add("Duplicate","",()=>postAct(sid,"duplicate",rp));
  if(isZip)add("Unarchive / Ekstrak","",()=>{if(origBtn&&/extract|ekstrak/i.test(origBtn.textContent||""))origBtn.click();});
  else add("Archive (.zip)","",()=>postAct(sid,"archive",rp));
  add("Download","",()=>{window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);});
  add("Delete","danger",()=>{if(confirm("Yakin hapus "+fn+"?"))if(origBtn&&/del|hapus/i.test(origBtn.textContent||""))origBtn.click();else postAct(sid,"delete",rp);});
  const rc=btn.getBoundingClientRect();menu.style.display="block";
  menu.style.left=Math.max(8,Math.min(window.innerWidth-180,rc.right-170))+"px";
  menu.style.top=Math.min(window.innerHeight-245,rc.bottom+4)+"px";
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
  if(hdr){
    hdr.querySelectorAll("span,small,div,p").forEach(el=>{if(el.children.length===0&&/PTERODACTYL/i.test(el.textContent||""))el.classList.add("imo-hide-mob");});
    const hBtns=[...hdr.querySelectorAll("button,a")];
    hBtns.forEach(b=>{const t=(b.textContent||"").trim();if(window.innerWidth<768&&/^\+\s*New Server$/i.test(t))b.textContent="+ Baru";});
    const lastB=hBtns[hBtns.length-1];
    if(lastB){lastB.style.cssText="display:inline-flex!important;align-items:center!important;justify-content:center!important;flex-shrink:0!important;background:#334155!important;color:#ffffff!important;border:1px solid #475569!important;padding:5px 8px!important;border-radius:4px!important;font-size:11.5px!important;cursor:pointer!important";if(window.innerWidth<768&&!(lastB.textContent||"").trim())lastB.textContent="Keluar";}
  }
  document.querySelectorAll("button").forEach(b=>{const t=(b.textContent||"").trim();if(/Pasang Paket/i.test(t))b.textContent="npm install";if(/^Bersihkan Layar$/i.test(t))b.textContent="Bersihkan";});
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);
  if(sm){const ipm=(document.body.innerText||"").match(/Alamat:\s*([\d.:]+)/i);if(ipm)sessionStorage.setItem("imo_srv_ip",ipm[1]);}
  else if(!restored&&sessionStorage.getItem("imo_srv_ip")){
    const sip=sessionStorage.getItem("imo_srv_ip"),stab=sessionStorage.getItem("imo_tab");
    const card=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").includes(sip)&&d.querySelector("button")&&d.children.length<=8);
    if(card){const btn=[...card.querySelectorAll("button")].find(b=>/console/i.test(b.textContent||""));if(btn){restored=true;btn.click();if(stab&&!/konsol|console/i.test(stab))setTimeout(()=>{const tb=[...document.querySelectorAll("button,a")].find(x=>(x.textContent||"").trim().toLowerCase()===stab.toLowerCase());if(tb)tb.click();},250);}}
  }
  document.querySelectorAll("div").forEach(c=>{const tx=c.innerText||"";if(/\d+\.\d+\.\d+\.\d+:\d+/.test(tx)&&(tx.includes("ONLINE")||tx.includes("OFFLINE"))&&c.querySelector("button")&&c.children.length<=8){c.style.setProperty("border-right",tx.includes("ONLINE")?"4px solid #10b981":"4px solid #ef4444","important");}});
  if(sm){
    const sid=sm[1],pm=(document.body.innerText||"").match(/(?:Direktori|Path|Folder)\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
    document.querySelectorAll("table").forEach(t=>{const hd=(t.querySelector("thead")?.innerText||"").toUpperCase();if(hd.includes("NAMA")||(hd.includes("UKURAN")&&hd.includes("AKSI")))t.classList.add("imo-fm-table");});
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
setInterval(applyProUI,300);window.addEventListener("load",applyProUI);
})();
