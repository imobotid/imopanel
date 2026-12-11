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
const normTxt=s=>(s||"").replace(/[^\w\s&]/g,"").replace(/\s+/g," ").trim();
function detectCurrentTab(){
  const body=document.body.innerText||"";
  if(body.includes("Alokasi Port Jaringan"))return "Jaringan & Port";
  if(body.includes("Backup & Snapshot Server"))return "Backup";
  if(body.includes("Jadwal Otomatis"))return "Jadwal";
  if(body.includes("Pengaturan Startup"))return "Startup & Pengaturan";
  if(body.includes("NAMA FILE")||body.includes("Direktori :"))return "Manajer File";
  if(body.includes("Latensi Koneksi")||body.includes("Terminal Langsung"))return "Konsol";
  return "";
}
document.addEventListener("click",e=>{
  const b=e.target.closest("button,a");if(!b)return;const tx=normTxt(b.textContent);
  if(/logout|keluar/i.test(tx+(b.title||""))){sessionStorage.removeItem("imo_srv_ip");sessionStorage.removeItem("imo_tab");return;}
  if(/^(kembali|servers)$/i.test(tx)){sessionStorage.removeItem("imo_srv_ip");sessionStorage.removeItem("imo_tab");restored=true;return;}
  if(/^(Konsol|Manajer File|Jaringan & Port|Backup|Jadwal|Startup & Pengaturan)$/i.test(tx))sessionStorage.setItem("imo_tab",tx);
  const card=b.closest("div");if(card&&/console|file manager/i.test(tx)){const ip=(card.innerText||"").match(/\d+\.\d+\.\d+\.\d+:\d+/);if(ip)sessionStorage.setItem("imo_srv_ip",ip[0]);sessionStorage.setItem("imo_tab",/file manager/i.test(tx)?"Manajer File":"Konsol");}
},true);
function skinPteroSurfaces(){
  document.querySelectorAll("div,section,main").forEach(el=>{
    if(el.dataset.imoSkinned||el.id==="imo-ctx-menu"||el.closest("pre")||el.closest("header"))return;
    const bg=getComputedStyle(el).backgroundColor;
    if(bg==="rgb(11, 17, 32)"||bg==="rgb(9, 13, 24)"||bg==="rgb(10, 15, 28)"){el.dataset.imoSkinned="1";el.style.setProperty("background-color","#303c48","important");}
    else if(bg==="rgb(15, 23, 42)"||bg==="rgb(17, 24, 39)"||bg==="rgb(19, 28, 46)"||bg==="rgb(21, 30, 48)"){
      el.dataset.imoSkinned="1";
      if((el.innerText||"").includes("[ImoPanel] Ready")&&el.offsetHeight>=120&&el.offsetHeight<=600&&!el.querySelector("canvas")){el.classList.add("imo-pt-term");return;}
      el.classList.add("imo-pt-card");
    }
  });
  const cpuCard=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").startsWith("Grafik CPU")&&d.querySelector("canvas"));
  if(cpuCard&&cpuCard.parentElement&&!cpuCard.parentElement.classList.contains("imo-charts-grid"))cpuCard.parentElement.classList.add("imo-charts-grid");
}
function applyProUI(){
  skinPteroSurfaces();
  document.querySelectorAll("p,div,span").forEach(el=>{if(el.children.length===0&&el.textContent.trim()==="Masuk untuk mengelola server bot WhatsApp 24/7")el.textContent="Masuk ke panel kontrol server Anda";});
  const hdr=document.querySelector("header");
  if(hdr){
    hdr.querySelectorAll("span,small,div,p").forEach(el=>{if(el.children.length===0&&/PTERODACTYL/i.test(el.textContent||""))el.classList.add("imo-hide-mob");if(el.children.length===0&&window.innerWidth<768&&/\((Admin|User)\)/i.test(el.textContent||""))el.textContent=el.textContent.replace(/\s*\((Admin|User)\)/i,"");});
    [...hdr.querySelectorAll("button,a")].forEach(b=>{
      const t=(b.textContent||"").trim();
      if(window.innerWidth<768&&/New Server/i.test(t))b.textContent="+ Baru";
      if(/logout|keluar/i.test(t+(b.title||""))){b.style.cssText="display:inline-flex!important;align-items:center!important;justify-content:center!important;flex-shrink:0!important;background:#2b3642!important;color:#fff!important;border:1px solid rgba(255,255,255,.16)!important;padding:4px 8px!important;border-radius:4px!important;font-size:11px!important";if(window.innerWidth<768)b.textContent="Keluar";}
    });
  }
  const curTab=detectCurrentTab();
  if(curTab)sessionStorage.setItem("imo_tab",curTab);
  document.querySelectorAll("button").forEach(b=>{
    const raw=(b.textContent||"").trim(),nt=normTxt(raw);
    if(/Pasang Paket/i.test(raw))b.textContent="npm install";
    if(/^Bersihkan Layar$/i.test(raw))b.textContent="Bersihkan";
    if(/^(Konsol|Manajer File|Jaringan & Port|Backup|Jadwal|Startup & Pengaturan)$/i.test(nt)&&b.parentElement){
      b.parentElement.classList.add("imo-subnav");
      b.classList.toggle("imo-tab-active",curTab!==""&&nt.toLowerCase()===curTab.toLowerCase());
    }
  });
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);
  if(sm){const ipm=(document.body.innerText||"").match(/Alamat:\s*([\d.:]+)/i);if(ipm)sessionStorage.setItem("imo_srv_ip",ipm[1]);}
  else if(!restored&&sessionStorage.getItem("imo_srv_ip")){
    const sip=sessionStorage.getItem("imo_srv_ip"),stab=sessionStorage.getItem("imo_tab");
    const card=[...document.querySelectorAll("div")].find(d=>(d.innerText||"").includes(sip)&&d.querySelector("button")&&d.children.length<=8);
    if(card){const btn=[...card.querySelectorAll("button")].find(b=>/console/i.test(b.textContent||""));if(btn){restored=true;btn.click();if(stab&&stab.toLowerCase()!=="konsol")setTimeout(()=>{const tb=[...document.querySelectorAll("button,a")].find(x=>normTxt(x.textContent).toLowerCase()===stab.toLowerCase());if(tb)tb.click();},250);}}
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
