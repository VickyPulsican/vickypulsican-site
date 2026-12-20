// extracted from index.html (strict CSP: no inline scripts)
/* ===== Edit networks here =====
   links: web, x, github, discord, telegram  (leave out any you do not have)
   logo: put the image in logos/ in this repo (png, square 256x256). Missing logo -> initials shown. */
let NETWORKS = [];  /* loaded from data.json */

let view="cards";
const ava=n=>n.logo?`<img src="${n.logo}" alt="${n.name} logo" data-fallback-text="${n.short}">`:n.short;
const ICONS={
 web:'<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-3a15.7 15.7 0 0 0-1.4-4A8 8 0 0 1 18.9 8ZM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4ZM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4H4.3Zm.8 2h3a15.7 15.7 0 0 0 1.4 4A8 8 0 0 1 5.1 16Zm3-8h-3a8 8 0 0 1 4.4-4 15.7 15.7 0 0 0-1.4 4ZM12 20c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4Zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4Zm.3 6a15.7 15.7 0 0 0 1.4-4h3a8 8 0 0 1-4.4 4Zm1.7-6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4h-3.4Z"/></svg>',
 x:'<svg viewBox="0 0 24 24"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z"/></svg>',
 github:'<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.4 1.1 2.9.8.1-.6.4-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2Z"/></svg>',
 discord:'<svg viewBox="0 0 24 24"><path d="M19.3 5.3A17 17 0 0 0 15 4l-.5 1a15.7 15.7 0 0 0-5 0L9 4a17 17 0 0 0-4.3 1.3C2 9.4 1.3 13.3 1.6 17.2A17.2 17.2 0 0 0 6.9 20l1.1-1.8c-.6-.2-1.2-.5-1.8-.9l.4-.3a12.2 12.2 0 0 0 10.8 0l.4.3c-.6.4-1.2.7-1.8.9l1.1 1.8a17.1 17.1 0 0 0 5.3-2.8c.4-4.5-.7-8.4-3.1-11.9ZM8.5 14.8c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm7 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z"/></svg>',
 telegram:'<svg viewBox="0 0 24 24"><path d="M21.9 4.6 18.8 19.3c-.2 1-.8 1.3-1.7.8l-4.7-3.5-2.3 2.2c-.2.3-.5.5-1 .5l.3-4.8 8.8-7.9c.4-.3-.1-.5-.6-.2L6.8 13.2 2.1 11.7c-1-.3-1-1 .2-1.5l18.4-7.1c.8-.3 1.6.2 1.2 1.5Z"/></svg>'
};
const socials=n=>{const l=n.links||{};const k=["web","x","telegram","discord"].filter(x=>l[x]);
  return k.length?`<div class="socials">${k.map(x=>`<a href="${l[x]}" target="_blank" rel="noopener" title="${x}">${ICONS[x]}</a>`).join("")}</div>`:"";};
const sbtn=n=>(n.stake==="none"||!n.stake)?`<span class="btn" style="opacity:.55;cursor:default;white-space:nowrap">No delegation</span>`:`<a class="btn primary" href="${n.stake||"#"}" ${n.stake?`target="_blank" rel="noopener"`:""}>Stake</a>`;
const arch=n=>n.status==="archived";
/* live block height, only for networks whose public RPC we run (read straight from that RPC) */
const livePill=n=>(n.live&&n.live.length)?`<div class="live" data-src='${JSON.stringify(n.live)}'><small>Latest block</small><b><span class="ldot"></span><span class="ltxt">…</span></b></div>`:"";
async function blockOf(t,u){
  const o={cache:"no-store",signal:AbortSignal.timeout(6000)};
  if(t==="evm"){const r=await fetch(u,{...o,method:"POST",headers:{"content-type":"application/json"},body:'{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}'}); return parseInt((await r.json()).result,16);}
  const r=await fetch(u+"/status",o); return Number((await r.json()).result.sync_info.latest_block_height);
}
async function liveTick(){
  document.querySelectorAll(".live[data-src]").forEach(async el=>{
    for(const [t,u] of JSON.parse(el.dataset.src)){
      try{const h=await blockOf(t,u); if(!h)continue; el.querySelector(".ltxt").textContent=h.toLocaleString("en-US"); el.classList.add("ok"); return;}catch(e){}
    }
    if(!el.classList.contains("ok")) el.remove();
  });
}
/* accent colour per network, taken from its logo */
function accent(img){
  try{const c=document.createElement("canvas"); c.width=c.height=24; const x=c.getContext("2d"); x.drawImage(img,0,0,24,24);
    const px=x.getImageData(0,0,24,24).data; let r=0,g=0,b=0,w=0;
    for(let i=0;i<px.length;i+=4){const R=px[i],G=px[i+1],B=px[i+2],A=px[i+3]; if(A<128)continue;
      const mx=Math.max(R,G,B),mn=Math.min(R,G,B),sat=mx?(mx-mn)/mx:0; if(mx<40)continue; const wt=sat*sat+0.02; r+=R*wt;g+=G*wt;b+=B*wt;w+=wt;}
    if(!w)return null; return `rgb(${Math.round(r/w)},${Math.round(g/w)},${Math.round(b/w)})`;}catch(e){return null;}
}
function paintAccents(){
  document.querySelectorAll(".net[data-logo]").forEach(card=>{
    const img=card.querySelector(".ava img"); if(!img||card.style.getPropertyValue("--nc"))return;
    const go=()=>{const col=accent(img); if(col) card.style.setProperty("--nc",col);};
    img.complete?go():img.addEventListener("load",go,{once:true});
  });
}
const chainKey=n=>Object.keys(CHAINS).find(k=>CHAINS[k].name===n.name)||"";
const stat=(n,tag="div")=>arch(n)?`<${tag} class="status off"><span class="dot"></span> Archived${n.ended?" · "+n.ended:""}</${tag}>`:`<${tag} class="status"><span class="dot"></span> Active</${tag}>`;
const bar=()=>'<div class="bar">'+'<i></i>'.repeat(30)+'</div>';
function html(list){
  if(view==="cards") return '<div class="grid">'+list.map(n=>`
      <div class="net xc${arch(n)?" arch":""}" data-logo="${n.logo||""}"${n.color?` style="--nc:${n.color}"`:""}>
        <span class="xc-glow" aria-hidden="true"></span>
        <div class="xc-top"><div class="ava xc-ava">${ava(n)}</div><span class="xc-chip ${arch(n)?"arch":n.type==="mainnet"?"main":"test"}">${arch(n)?"Archived":n.type==="mainnet"?"Mainnet":"Testnet"}</span></div>
        <div class="xc-t"><h3>${n.name}</h3><span>${n.role}</span></div>
        ${socials(n)}
        <div class="xc-stats"><div><small>Commission</small><b>${n.commission}</b></div><div><small>${arch(n)?"Ended":"Status"}</small><b>${arch(n)?(n.ended||"—"):'<span class="xc-ok"><span class="dot"></span>Active</span>'}</b></div></div>
        <div class="net-btns">
          ${arch(n)?"":sbtn(n)}
          ${n.guide?`<a class="btn" href="guide.html?g=${n.guide}">Guide</a>`:""}${(!arch(n)&&(!n.guide||n.chain))?`<a class="btn" href="#chain" ${chainKey(n)?`data-chain="${chainKey(n)}"`:""}>Services</a>`:""}
        </div>
      </div>`).join("")+'</div>';
  return `<table><thead><tr><th>Network</th><th class="hide-sm">Role</th><th>Commission</th><th>Status</th><th></th></tr></thead><tbody>`+
    list.map(n=>`<tr><td><div style="display:flex;align-items:center;gap:10px"><div class="ava" style="width:28px;height:28px;font-size:11px;border-radius:7px">${ava(n)}</div><b>${n.name}</b></div></td>
    <td class="hide-sm" style="color:var(--muted)">${n.role}</td><td>${n.commission}</td>
    <td>${stat(n,"span")}</td>
    <td>${arch(n)?"":sbtn(n)}</td></tr>`).join("")+`</tbody></table>`;
}
function heroNets(){
  const el=document.getElementById("xhNets"); if(!el) return;
  el.innerHTML=NETWORKS.filter(n=>!arch(n)).map(n=>`<span class="xh-n"${n.color?` style="--nc:${n.color}"`:""}><span class="ava">${ava(n)}</span><b>${n.name}</b><i>${n.type==="mainnet"?"Mainnet":"Testnet"}</i><span class="dot"></span></span>`).join("");
}
function marquee(){ heroNets();
  const one=NETWORKS.filter(n=>!arch(n)).map(n=>`<span class="mq-item"><span class="ava">${ava(n)}</span>${n.name}</span>`).join("");
  document.getElementById("mqTrack").innerHTML=one+one+one+one;
}
function render(){
  const live=NETWORKS.filter(n=>!arch(n)), a=NETWORKS.filter(arch);
  const m=live.filter(n=>n.type==="mainnet"), t=live.filter(n=>n.type!=="mainnet");
  document.getElementById("view-main").innerHTML=html(m);
  document.getElementById("view-test").innerHTML=html(t);
  document.getElementById("cnt-main").textContent=m.length;
  document.getElementById("cnt-test").textContent=t.length;
  document.getElementById("arch-wrap").style.display=a.length?"":"none";
  document.getElementById("view-arch").innerHTML=a.length?html(a):"";
  document.getElementById("cnt-arch").textContent=a.length;
  paintAccents(); liveTick();
}
function seg(id,key){document.querySelectorAll(`#${id} button`).forEach(b=>b.onclick=()=>{
  document.querySelectorAll(`#${id} button`).forEach(x=>x.classList.remove("on"));b.classList.add("on");
  view=b.dataset.v;render();});}
seg("viewTabs","v");





/* ===== Chain services: edit endpoints here ===== */
let CHAINS = {};  /* loaded from data.json */

const row=(k,v)=>`<div class="row ep"><span class="ep-k">${k}</span><div class="ep-v"><code>${v}</code><button class="copy">Copy</button></div></div>`;
let curChain="genesisl1", curPane="ep";
function chainRender(){
  const c=CHAINS[curChain];
  const panes=[["ep","Endpoints"]];
  if(c.peers.length) panes.push(["peer","Peers"]);
  if(c.install) panes.push(["install","Installation"]);
  panes.push(["val","Validator"]);
  if(!panes.find(p=>p[0]===curPane)) curPane="ep";
  let body="";
  if(curPane==="ep"){
    body=c.endpoints.map(e=>row(e[0],e[1])).join("");
    if(c.backup.length) body+=`<div class="divider">Backup node</div>`+c.backup.map(e=>row(e[0],e[1])).join("");
    if(c.note) body+=`<div class="notice"><span class="i">✓</span><div><b>Verified listing</b><br><span style="color:var(--muted)">${c.note}</span></div></div>`;
  } else if(curPane==="peer"){
    body=`<p class="note">Add to <code>persistent_peers</code> in config.toml:</p>`+c.peers.map(p=>row("Public peer",p)).join("");
  } else if(curPane==="install"){
    body=`<p class="note">Build the binary and initialise the node:</p><pre><button class="copy">Copy</button>${c.install}</pre>`;
  } else {
    body=row("Validator",c.validator.addr)+`<div class="kv" style="grid-template-columns:repeat(3,1fr)">
      <div><small>Commission</small><b>${c.validator.commission}</b></div>
      <div><small>Status</small><b style="color:var(--ok)">Active</b></div>
      <div><small>Missed blocks</small><b>0</b></div></div>`;
  }
  const box=document.getElementById("chainBox"), nc=(NETWORKS.find(n=>n.name===c.name)||{}).color; nc?box.style.setProperty("--nc",nc):box.style.removeProperty("--nc");
  box.innerHTML=`
    <div class="detail-head">
      <div class="net-top"><div class="ava">${ava(c)}</div>
        <div><h3>${c.name}</h3><span class="tag main">${c.type}</span> <span class="mono" style="color:var(--muted);font-size:13px;margin-left:6px">${c.id}</span></div></div>
      <a class="btn primary" href="${c.stake||"#networks"}" ${c.stake?`target="_blank" rel="noopener"`:""}>Stake with us →</a>
    </div>
    <div class="dtabs">${panes.map(p=>`<button data-p="${p[0]}" class="${p[0]===curPane?"on":""}">${p[1]}</button>`).join("")}</div>
    <div class="dpane on">${body}</div>`;
  document.querySelectorAll("#chainBox .dtabs button").forEach(b=>b.onclick=()=>{curPane=b.dataset.p;chainRender();});
  document.getElementById("chainTabs").innerHTML=Object.keys(CHAINS).map(k=>`<button data-c="${k}" class="${k===curChain?"on":""}">${CHAINS[k].name}</button>`).join("");
  document.querySelectorAll("#chainTabs button").forEach(b=>b.onclick=()=>{curChain=b.dataset.c;chainRender();});
}
fetch("data.json",{cache:"no-cache"}).then(r=>r.json()).then(d=>{
  NETWORKS=d.networks||[]; CHAINS=d.chains||{};
  if(!CHAINS[curChain]) curChain=Object.keys(CHAINS)[0];
  render(); marquee(); chainRender(); setInterval(liveTick,10000);
  document.getElementById("s-net").textContent=NETWORKS.filter(n=>!arch(n)).length;
  document.getElementById("s-main").textContent=NETWORKS.filter(n=>n.type==="mainnet"&&!arch(n)).length;
}).catch(e=>{ document.getElementById("view-main").innerHTML='<p class="note">Could not load data.json</p>'; console.error(e); });

document.addEventListener("click",e=>{
  const sv=e.target.closest("[data-chain]");
  const fp=e.target.closest("a[data-pane]");
  if(fp){ curPane=fp.dataset.pane; if(curPane==="peer"&&!(CHAINS[curChain].peers||[]).length) curChain=Object.keys(CHAINS).find(k=>(CHAINS[k].peers||[]).length)||curChain; chainRender(); }
  if(sv && CHAINS[sv.dataset.chain]){ curChain=sv.dataset.chain; curPane="ep"; chainRender(); }
});
document.addEventListener("click",e=>{
  if(!e.target.classList.contains("copy"))return;
  const box=e.target.closest(".row,pre");
  const txt=box.tagName==="PRE"?box.innerText.replace(/^Copy\s*/,""):box.querySelector("code").innerText;
  navigator.clipboard.writeText(txt).then(()=>{e.target.textContent="Copied";e.target.classList.add("ok");
    setTimeout(()=>{e.target.textContent="Copy";e.target.classList.remove("ok")},1500);});
});
