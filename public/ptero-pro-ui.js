(function(){
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
const hideMenu=()=>{if(menu.style.display==="block")menu.style.display="none";};
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))hideMenu();});
window.addEventListener("scroll",hideMenu,true);window.addEventListener("resize",hideMenu);
const ICONS={
  ping:"<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01\"/></svg>",
  cpu:"<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\"/><path d=\"M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3\"/></svg>",
  ram:"<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><path d=\"M6 12h.01M10 12h.01M14 12h.01M18 12h.01\"/></svg>",
  disk:"<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M21 12c0 1.66-4 3-9 3s-9-1.34-9-3M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5\"/></svg>"
};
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
function skinPteroSurfaces(){
  document.querySelectorAll("div,section,main").forEach(el=>{
    if(el.id==="imo-ctx-menu"||el.closest("pre")||el.closest("header"))return;
    const bg=getComputedStyle(el).backgroundColor;
    if(bg==="rgb(11, 17, 32)"||bg==="rgb(9, 13, 24)"||bg==="rgb(10, 15, 28)")el.style.setProperty("background-color","#303c48","important");
    else if(bg==="rgb(15, 23, 42)"||bg==="rgb(17, 24, 39)"||bg==="rgb(19, 28, 46)"||bg==="rgb(21, 30, 48)"){
      if((el.innerText||"").includes("[ImoPanel] Ready")&&el.offsetHeight>=120&&el.offsetHeight<=600&&!el.querySelector("canvas")){el.classList.add("imo-pt-term");return;}
      el.classList.add("imo-pt-card");
    }
  });
  document.querySelectorAll("div").forEach(box=>{
    if(box.dataset.imoStatSkinned||box.children.length>3)return;
    const tx=(box.innerText||"").trim();let key=null;
    if(/^Latensi Koneksi\n/i.test(tx))key="ping";
    else if(/^Beban Processor \(CPU\)\n/i.test(tx))key="cpu";
    else if(/^Penggunaan Memori \(RAM\)\n/i.test(tx))key="ram";
    else if(/^Penyimpanan \(Disk\)\n/i.test(tx))key="disk";
    if(key){
      box.dataset.imoStatSkinned="1";const inner=document.createElement("div");inner.style.flex="1";
      while(box.firstChild)inner.appendChild(box.firstChild);
      const ico=document.createElement("div");ico.className="imo-stat-ico";ico.innerHTML=ICONS[key];
      box.classList.add("imo-stat-wrap");box.appendChild(ico);box.appendChild(inner);
    }
  });
  const cpuCard=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").startsWith("Grafik CPU")&&d.querySelector("canvas"));
  if(cpuCard&&cpuCard.parentElement&&!cpuCard.parentElement.classList.contains("imo-charts-grid"))cpuCard.parentElement.classList.add("imo-charts-grid");
}
function applyProUI(){
  skinPteroSurfaces();
  const hdr=document.querySelector("header");
  if(hdr){
    hdr.querySelectorAll("span,small,div,p").forEach(el=>{if(el.children.length===0&&/PTERODACTYL/i.test(el.textContent||""))el.classList.add("imo-hide-mob");if(el.children.length===0&&window.innerWidth<768&&/\((Admin|User)\)/i.test(el.textContent||""))el.textContent=el.textContent.replace(/\s*\((Admin|User)\)/i,"");});
    [...hdr.querySelectorAll("button,a")].forEach(b=>{
      const t=(b.textContent||"").trim();
      if(window.innerWidth<768&&/New Server/i.test(t))b.textContent="+ Baru";
      if(/logout|keluar/i.test(t+(b.title||""))){b.style.cssText="display:inline-flex!important;align-items:center!important;justify-content:center!important;flex-shrink:0!important;background:#2b3642!important;color:#fff!important;border:1px solid rgba(255,255,255,.16)!important;padding:4px 8px!important;border-radius:4px!important;font-size:11px!important";if(window.innerWidth<768)b.textContent="Keluar";}
    });
  }
  document.querySelectorAll("button").forEach(b=>{const t=(b.textContent||"").trim();if(/Pasang Paket/i.test(t))b.textContent="npm install";if(/^Bersihkan Layar$/i.test(t))b.textContent="Bersihkan";if(/^(Konsol|Manajer File|Jaringan & Port)$/i.test(t)&&b.parentElement){b.parentElement.classList.add("imo-subnav");const isAct=/bg-blue|bg-sky|bg-indigo|text-white/.test(b.className||"")||getComputedStyle(b).backgroundColor==="rgb(37, 99, 235)";b.classList.toggle("imo-tab-active",isAct);}});
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);
  if(sm){const ipm=(document.body.innerText||"").match(/Alamat:\s*([\d.:]+)/i);if(ipm)sessionStorage.setItem("imo_srv_ip",ipm[1]);}
  else if(!restored&&sessionStorage.getItem("imo_srv_ip")){
    const sip=sessionStorage.getItem("imo_srv_ip"),stab=sessionStorage.getItem("imo_tab");
    const card=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").includes(sip)&&d.querySelector("button")&&d.children.length<=8);
    if(card){const btn=[...card.querySelectorAll("button")].find(b=>/console/i.test(b.textContent||""));if(btn){restored=true;btn.click();if(stab&&!/konsol|console/i.test(stab))setTimeout(()=>{const tb=[...document.querySelectorAll("button,a")].find(x=>(x.textContent||"").trim().toLowerCase()===stab.toLowerCase());if(tb)tb.click();},250);}}
  }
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
