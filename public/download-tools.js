(function(){
function runDlTools(){
  const sm=(document.body.innerText||"").match(/ID:\s*(srv_[a-zA-Z0-9_-]+)/i);if(!sm)return;const sid=sm[1];
  const upBtn=[...document.querySelectorAll("button")].find(b=>/unggah|upload/i.test(b.textContent||"")&&!b.dataset.imoDlBar);
  if(upBtn){
    upBtn.dataset.imoDlBar="1";
    const bkp=document.createElement("button");bkp.type="button";bkp.textContent="Unduh Backup (.zip)";
    bkp.style.cssText="margin-left:8px;padding:7px 12px;background:#0284c7;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer";
    bkp.onclick=()=>{window.location.href="/api/ptero/backup-download/"+sid;};
    upBtn.insertAdjacentElement("afterend",bkp);
    const srch=document.createElement("input");srch.placeholder="Cari file/folder...";
    srch.style.cssText="margin-left:8px;padding:6px 10px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:7px;font-size:12px;max-width:155px";
    srch.oninput=()=>{const q=srch.value.toLowerCase();document.querySelectorAll("tr,[data-file-row]").forEach(r=>{if(!r.querySelector("th"))r.style.display=(r.textContent||"").toLowerCase().includes(q)?"":"none";});};
    bkp.insertAdjacentElement("afterend",srch);
  }
  const pm=(document.body.innerText||"").match(/(?:Path|Folder|Direktori)\s*:\s*([^\n]+)/i),curDir=pm?pm[1].trim().replace(/^\/+|\/+$/g,""):"";
  document.querySelectorAll("tr,li,div").forEach(row=>{
    if(row.dataset.imoHasDl||row.querySelector("th,input,textarea")||row.children.length>8)return;
    const actBtn=[...row.querySelectorAll("button")].find(b=>/^(hapus|delete|edit|ubah|rename|ekstrak|extract)$/i.test((b.textContent||"").trim()));if(!actBtn)return;
    const nameEl=[...row.querySelectorAll("span,a,td,div")].find(el=>el.children.length===0&&(el.textContent||"").trim().length>0&&!/^(hapus|delete|edit|ubah|rename|ekstrak|extract|unduh|folder|file|\d+\s*(B|KB|MB|GB))$/i.test((el.textContent||"").trim()));if(!nameEl)return;
    const fn=nameEl.textContent.trim().replace(/\/$/,"");if(!fn||fn==="..")return;row.dataset.imoHasDl="1";
    const dl=document.createElement("button");dl.type="button";dl.textContent="Unduh";
    dl.style.cssText="margin-right:6px;padding:4px 9px;background:#1d4ed8;color:#fff;border:none;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer";
    dl.onclick=e=>{e.stopPropagation();const rp=curDir?(curDir+"/"+fn):fn;window.location.href="/api/ptero/download/"+sid+"?path="+encodeURIComponent(rp);};
    actBtn.parentElement.insertBefore(dl,actBtn);
  });
  const term=[...document.querySelectorAll("pre,div")].find(el=>(el.textContent||"").includes("[ImoPanel] Ready")&&el.offsetHeight>=120&&el.offsetHeight<=650&&!el.querySelector("canvas,input"));
  if(term&&!document.getElementById("imo-copy-log")){const cb=document.createElement("button");cb.id="imo-copy-log";cb.type="button";cb.textContent="Salin Log";cb.style.cssText="position:sticky;top:4px;float:right;padding:3px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:5px;font-size:11px;cursor:pointer;z-index:5";cb.onclick=()=>{navigator.clipboard?.writeText(term.innerText||"");cb.textContent="Tersalin!";setTimeout(()=>cb.textContent="Salin Log",1500);};term.prepend(cb);}
}
setInterval(runDlTools,1000);window.addEventListener("load",runDlTools);
})();
