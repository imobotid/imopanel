(function(){
const st=document.createElement("style");st.textContent=".imo-dots-btn{background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:3px 9px;font-size:15px;font-weight:700;cursor:pointer;line-height:1.2}.imo-dots-btn:hover{background:#334155}#imo-ctx-menu{position:fixed;min-width:170px;background:#0f172a;border:1px solid #334155;border-radius:8px;box-shadow:0 10px 25px rgba(0,0,0,.65);z-index:99999;padding:5px;display:none;font-family:system-ui,sans-serif}#imo-ctx-menu button{width:100%;text-align:left;background:transparent;border:none;color:#e2e8f0;padding:8px 10px;border-radius:6px;font-size:12.5px;cursor:pointer;display:flex;align-items:center;gap:8px}#imo-ctx-menu button:hover{background:#1e293b}#imo-ctx-menu button.danger{color:#f87171}#imo-ctx-menu button.danger:hover{background:rgba(239,68,68,.15)}";document.head.appendChild(st);
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))menu.style.display="none";});
async function postAct(sid,op,relPath,newName){const r=await fetch("/api/ptero/file-action/"+sid,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,relPath,newName})});const j=await r.json();if(j.ok)location.reload();else alert(j.error||"Gagal memproses aksi");}
function openDotsMenu(btn,sid,rp,fn,origBtns){
  menu.innerHTML="";const isZip=/\.zip$/i.test(fn);
  const add=(lbl,cls,fnClick)=>{const b=document.createElement("button");b.type="button";b.textContent=lbl;if(cls)b.className=cls;b.onclick=()=>{menu.style.display="none";fnClick();};menu.appendChild(b);};
  if(origBtns.edit)add("Edit File","",()=>origBtns.edit.click());
  add("Rename (Ganti Nama)","",()=>{const nn=prompt("Nama baru untuk "+fn+":",fn);if(nn&&nn.trim()&&nn!==fn)postAct(sid,"rename",rp,nn.trim());});
  add("Duplicate (Salin)","",()=>postAct(sid,"duplicate",rp));
  if(isZip&&origBtns.ext)add("Unarchive / Ekstrak","",()=>origBtns.ext.click());
  else add("Archive (.zip)","",()=>postAct(sid,"archive",rp));
  add("Download / Unduh","",()=>{window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);});
  add("Delete / Hapus","danger",()=>{if(confirm("Yakin hapus "+fn+"?"))if(origBtns.del)origBtns.del.click();else postAct(sid,"delete",rp);});
  const rc=btn.getBoundingClientRect();menu.style.display="block";
  menu.style.left=Math.max(8,Math.min(window.innerWidth-185,rc.right-170))+"px";
  menu.style.top=Math.min(window.innerHeight-240,rc.bottom+4)+"px";
}
function runDlTools(){
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);if(!sm)return;const sid=sm[1];
  const upBtn=[...document.querySelectorAll("button")].find(b=>/unggah|upload/i.test(b.textContent||"")&&!b.dataset.imoDlBar);
  if(upBtn){upBtn.dataset.imoDlBar="1";const bkp=document.createElement("button");bkp.type="button";bkp.textContent="Unduh Backup (.zip)";bkp.style.cssText="margin-left:8px;padding:7px 12px;background:#0284c7;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer";bkp.onclick=()=>{window.location.href="/api/ptero/backup-download/"+sid;};upBtn.insertAdjacentElement("afterend",bkp);const srch=document.createElement("input");srch.placeholder="Cari file/folder...";srch.style.cssText="margin-left:8px;padding:6px 10px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:7px;font-size:12px;max-width:155px";srch.oninput=()=>{const q=srch.value.toLowerCase();document.querySelectorAll("tr,[data-file-row]").forEach(r=>{if(!r.querySelector("th"))r.style.display=(r.textContent||"").toLowerCase().includes(q)?"":"none";});};bkp.insertAdjacentElement("afterend",srch);}
  const pm=(document.body.innerText||"").match(/(?:Path|Folder|Direktori)\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
  document.querySelectorAll("tr,li,div").forEach(row=>{
    if(row.dataset.imoDotsDone||row.querySelector("th,input,textarea")||row.children.length>8)return;
    const btns=[...row.querySelectorAll("button")];
    const delB=btns.find(b=>/^(hapus|delete)$/i.test((b.textContent||"").trim()));
    const editB=btns.find(b=>/^(edit|ubah)$/i.test((b.textContent||"").trim()));
    const extB=btns.find(b=>/^(ekstrak|extract)$/i.test((b.textContent||"").trim()));
    if(!delB&&!editB&&!extB)return;
    const nameEl=[...row.querySelectorAll("span,a,td,div")].find(el=>el.children.length===0&&(el.textContent||"").trim().length>0&&!/^(hapus|delete|edit|ubah|rename|ekstrak|extract|unduh|folder|file|\d+\s*(B|KB|MB|GB))$/i.test((el.textContent||"").trim()));
    if(!nameEl)return;const fn=nameEl.textContent.trim().replace(/\/$/,"");if(!fn||fn==="..")return;
    row.dataset.imoDotsDone="1";const rp=curDir?(curDir+"/"+fn):fn;
    [delB,editB,extB].forEach(b=>{if(b)b.style.display="none";});
    const dots=document.createElement("button");dots.type="button";dots.className="imo-dots-btn";dots.textContent="⋮";
    dots.onclick=e=>{e.stopPropagation();openDotsMenu(dots,sid,rp,fn,{del:delB,edit:editB,ext:extB});};
    (delB||editB||extB).parentElement.appendChild(dots);
  });
  const term=[...document.querySelectorAll("pre,div")].find(el=>(el.textContent||"").includes("[ImoPanel] Ready")&&el.offsetHeight>=120&&el.offsetHeight<=650&&!el.querySelector("canvas,input"));
  if(term&&!document.getElementById("imo-copy-log")){const cb=document.createElement("button");cb.id="imo-copy-log";cb.type="button";cb.textContent="Salin Log";cb.style.cssText="position:sticky;top:4px;float:right;padding:3px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:5px;font-size:11px;cursor:pointer;z-index:5";cb.onclick=()=>{navigator.clipboard?.writeText(term.innerText||"");cb.textContent="Tersalin!";setTimeout(()=>cb.textContent="Salin Log",1500);};term.prepend(cb);}
}
setInterval(runDlTools,900);window.addEventListener("load",runDlTools);
})();
