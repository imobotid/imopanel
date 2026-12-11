(function(){
const st=document.createElement("style");st.textContent=".imo-dots-btn{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:3px 10px;font-size:16px;font-weight:700;cursor:pointer;line-height:1.1}.imo-dots-btn:hover{background:#334155}table th:last-child,table td:last-child{position:sticky;right:0;background:#0b1120;z-index:3;text-align:center}#imo-ctx-menu{position:fixed;min-width:175px;background:#0f172a;border:1px solid #334155;border-radius:8px;box-shadow:0 10px 25px rgba(0,0,0,.75);z-index:99999;padding:5px;display:none;font-family:system-ui,sans-serif}#imo-ctx-menu button{width:100%;text-align:left;background:transparent;border:none;color:#e2e8f0;padding:8px 10px;border-radius:6px;font-size:12.5px;cursor:pointer;display:block}#imo-ctx-menu button:hover{background:#1e293b}#imo-ctx-menu button.danger{color:#f87171}#imo-ctx-menu button.danger:hover{background:rgba(239,68,68,.15)}";document.head.appendChild(st);
const menu=document.createElement("div");menu.id="imo-ctx-menu";document.body.appendChild(menu);
document.addEventListener("click",e=>{if(!e.target.closest(".imo-dots-btn")&&!e.target.closest("#imo-ctx-menu"))menu.style.display="none";});
async function postAct(sid,op,relPath,newName){const r=await fetch("/api/ptero/file-action/"+sid,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,relPath,newName})});const j=await r.json();if(j.ok)location.reload();else alert(j.error||"Gagal memproses aksi");}
function openDotsMenu(btn,sid,rp,fn,rowEl,delBtn){
  menu.innerHTML="";const isZip=/\.zip$/i.test(fn);
  const add=(lbl,cls,fnClick)=>{const b=document.createElement("button");b.type="button";b.textContent=lbl;if(cls)b.className=cls;b.onclick=()=>{menu.style.display="none";fnClick();};menu.appendChild(b);};
  add("Edit / Buka Item","",()=>{const t=rowEl.querySelector("a,span,td:nth-child(2)");if(t)t.click();});
  add("Rename (Ganti Nama)","",()=>{const nn=prompt("Nama baru untuk "+fn+":",fn);if(nn&&nn.trim()&&nn!==fn)postAct(sid,"rename",rp,nn.trim());});
  add("Duplicate (Salin)","",()=>postAct(sid,"duplicate",rp));
  if(isZip)add("Unarchive / Ekstrak","",()=>{const cb=rowEl.querySelector("input[type=checkbox]");const ex=[...document.querySelectorAll("button")].find(b=>/arsipkan|extract|ekstrak/i.test(b.textContent||""));if(cb&&!cb.checked)cb.click();if(ex)setTimeout(()=>ex.click(),100);});
  else add("Archive (.zip)","",()=>postAct(sid,"archive",rp));
  add("Download / Unduh","",()=>{window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);});
  add("Delete / Hapus","danger",()=>{if(confirm("Yakin hapus "+fn+"?"))if(delBtn)delBtn.click();else postAct(sid,"delete",rp);});
  const rc=btn.getBoundingClientRect();menu.style.display="block";
  menu.style.left=Math.max(8,Math.min(window.innerWidth-190,rc.right-175))+"px";
  menu.style.top=Math.min(window.innerHeight-250,rc.bottom+4)+"px";
}
function runDlTools(){
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);if(!sm)return;const sid=sm[1];
  const refBtn=[...document.querySelectorAll("button")].find(b=>/hapus terpilih|arsipkan/i.test(b.textContent||"")&&!b.dataset.imoDlBar);
  if(refBtn){refBtn.dataset.imoDlBar="1";const bkp=document.createElement("button");bkp.type="button";bkp.textContent="Unduh Backup (.zip)";bkp.style.cssText="margin-left:8px;padding:7px 11px;background:#0284c7;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer";bkp.onclick=()=>{window.location.href="/api/ptero/backup-download/"+sid;};refBtn.insertAdjacentElement("afterend",bkp);const srch=document.createElement("input");srch.placeholder="Cari file...";srch.style.cssText="margin-left:8px;padding:6px 10px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:7px;font-size:12px;width:135px";srch.oninput=()=>{const q=srch.value.toLowerCase();document.querySelectorAll("tbody tr").forEach(r=>{r.style.display=(r.textContent||"").toLowerCase().includes(q)?"":"none";});};bkp.insertAdjacentElement("afterend",srch);}
  const pm=(document.body.innerText||"").match(/Direktori\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
  document.querySelectorAll("tbody tr").forEach(row=>{
    if(row.dataset.imoDotsDone)return;
    const delB=[...row.querySelectorAll("button")].find(b=>/^(del|hapus|delete)$/i.test((b.textContent||"").trim()));if(!delB)return;
    const tds=row.querySelectorAll("td"),nameCell=tds[1]||tds[0];if(!nameCell)return;
    const fn=(nameCell.textContent||"").trim().replace(/\/$/,"");if(!fn||fn==="..")return;
    row.dataset.imoDotsDone="1";const rp=curDir?(curDir+"/"+fn):fn;
    delB.style.display="none";
    const dots=document.createElement("button");dots.type="button";dots.className="imo-dots-btn";dots.textContent="⋮";
    dots.onclick=e=>{e.stopPropagation();openDotsMenu(dots,sid,rp,fn,row,delB);};
    delB.parentElement.appendChild(dots);
  });
  const term=[...document.querySelectorAll("pre,div")].find(el=>(el.textContent||"").includes("[ImoPanel] Ready")&&el.offsetHeight>=120&&el.offsetHeight<=650&&!el.querySelector("canvas,input"));
  if(term&&!document.getElementById("imo-copy-log")){const cb=document.createElement("button");cb.id="imo-copy-log";cb.type="button";cb.textContent="Salin Log";cb.style.cssText="position:sticky;top:4px;float:right;padding:3px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:5px;font-size:11px;cursor:pointer;z-index:5";cb.onclick=()=>{navigator.clipboard?.writeText(term.innerText||"");cb.textContent="Tersalin!";setTimeout(()=>cb.textContent="Salin Log",1500);};term.prepend(cb);}
}
setInterval(runDlTools,800);window.addEventListener("load",runDlTools);
})();
