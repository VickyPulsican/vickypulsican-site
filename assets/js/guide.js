// extracted from guide.html (strict CSP: no inline scripts)
const app=document.getElementById("app");
const q=new URLSearchParams(location.search);
const gid=(q.get("g")||"").replace(/[^a-z0-9-]/g,"");
const esc=t=>String(t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

async function getJSON(u){const r=await fetch(u,{cache:"no-cache"});if(!r.ok)throw new Error(u+" "+r.status);return r.json();}

/* network logo for a guide: data.json network by name, else the first network named in the guide title */
let NETS=null;
async function nets(){if(!NETS){try{NETS=(await getJSON("data.json")).networks||[];}catch(e){NETS=[];}}return NETS;}
function netFor(g){
  const lc=x=>String(x||"").toLowerCase();
  return NETS.find(n=>g.network&&lc(n.name)===lc(g.network))
      || NETS.slice().sort((a,b)=>b.name.length-a.name.length).find(n=>lc(g.title).includes(lc(n.name).replace(/ network$/,"")))
      || null;
}
const glogo=(n,cls)=>{const ini=esc((n&&n.short)||"?");
  return n&&n.logo?`<span class="${cls}"><img src="${esc(n.logo)}" alt="${esc(n.name)} logo" width="52" height="52" data-fallback-text="${ini}"></span>`:`<span class="${cls}">${ini}</span>`;};

/* no guide chosen: list all guides */
async function showList(){
  let list=[];
  try{list=await getJSON("guides/list.json");}catch(e){}
  await nets();
  document.title="Guides | Vicky_Pulsican";
  app.innerHTML=`<div class="sec-head" style="margin-top:40px"><div><h2>Guides</h2><p>Tested step-by-step guides for running nodes and validators.</p></div></div>
    ${groupGuides(list)}`;
}

/* guides page: one compact card per network, grouped Mainnet / Testnet / Archive, each group on one line */
function groupGuides(list){
  if(!list.length) return '<p class="note">No guides yet.</p>';
  const groups=new Map();
  for(const g of list){const n=netFor(g); const k=n?n.name:"Other"; if(!groups.has(k))groups.set(k,{n,items:[]}); groups.get(k).items.push(g);}
  const order=k=>{const i=NETS.findIndex(n=>n.name===k); return i<0?9999:i;};
  const kind=n=>!n?"other":n.status==="archived"?"archive":(n.type==="testnet"?"testnet":"mainnet");
  const sortItems=items=>items.sort((a,b)=>(gdesc(a)!=="Setup guide")-(gdesc(b)!=="Setup guide")||a.title.localeCompare(b.title));
  const card=(k,n,items)=>{
    const [main,...more]=sortItems(items);
    return `<div class="gn"${n&&n.color?` style="--nc:${esc(n.color)}"`:""}>
      <div class="gn-top">${glogo(n,"glogo")}<div><h3>${esc(n?n.name.replace(/ Network$/,""):k)}</h3><small>${n?esc(n.role||""):""}</small></div></div>
      <a class="btn primary gn-main" href="guide.html?g=${esc(main.id)}">${esc(gdesc(main))} →</a>
      ${more.length?`<div class="gn-more">${more.map(g=>`<a href="guide.html?g=${esc(g.id)}">${esc(gdesc(g).replace(/ tool$/,"").replace("Public endpoints","Endpoints"))}</a>`).join("")}</div>`:""}
    </div>`;
  };
  const sections=[["mainnet","MAINNET","Mainnet"],["testnet","TESTNET","Testnet"],["archive","ARCHIVE","Archive · stopped networks"],["other","OTHER","Other"]];
  return sections.map(([key,tag,title])=>{
    const g=[...groups.entries()].filter(([k,{n}])=>kind(n)===key).sort((a,b)=>order(a[0])-order(b[0]));
    if(!g.length) return "";
    return `<section class="gsec">
      <h3 class="grp"><span class="tag${key==="mainnet"?" main":""}">${tag}</span> ${title} <span class="count">${g.length}</span></h3>
      <div class="gn-row">${g.map(([k,{n,items}])=>card(k,n,items)).join("")}</div>
    </section>`;
  }).join("");
}
function gdesc(g){const t=String(g.title||"").toLowerCase();
  return /bot|monitor/.test(t)?"Monitoring":/watchtower|uptime/.test(t)?"Uptime tool":/infra|endpoint|rpc/.test(t)?"Public endpoints":/validator|node|setup/.test(t)?"Setup guide":"Guide";}

/* one guide */
let IDX=null;
async function showGuide(){
  try{IDX=await getJSON(`guides/${gid}/index.json`);}catch(e){app.innerHTML='<p class="note" style="padding:40px 0">Guide not found.</p>';return;}
  await nets(); IDX.net=netFor(IDX);
  const page=(q.get("p")||IDX.pages[0].file);
  await renderPage(IDX.pages.some(p=>p.file===page)?page:IDX.pages[0].file,false);
}

function fixLinks(root,current){
  const sub=IDX.path?IDX.path.replace(/\/$/,"")+"/":""; const base=`${IDX.repo}/blob/${IDX.branch}/${sub}`;
  root.querySelectorAll("a[href]").forEach(a=>{
    const h=a.getAttribute("href");
    if(/^(https?:|mailto:|#)/.test(h)){ if(/^https?:/.test(h)){a.target="_blank";a.rel="noopener";} return; }
    const file=h.split("#")[0];
    /* link to another guide (../other-guide/page.md, ../../net/guide/page.md) -> open it on this site */
    if(/\.md$/i.test(file) && file.includes("/") && sub){
      const parts=(sub+file).split("/"), out=[]; for(const x of parts){ if(x==="..")out.pop(); else if(x&&x!==".")out.push(x); }
      const i=out.findIndex(x=>["mainnet","testnet","archive"].includes(x));
      if(i>=0 && out.length===i+4){ a.href=`guide.html?g=${encodeURIComponent(out[i+1]+"-"+out[i+2])}&p=${encodeURIComponent(out[i+3])}`; return; }
    }
    if(IDX.pages.some(p=>p.file===file)){ a.href=`guide.html?g=${gid}&p=${encodeURIComponent(file)}`;
      a.onclick=ev=>{ev.preventDefault();renderPage(file,true);}; }
    else { a.href=base+h; a.target="_blank"; a.rel="noopener"; }   /* scripts etc. -> GitHub */
  });
  root.querySelectorAll("img[src]").forEach(i=>{const s=i.getAttribute("src");
    if(!/^https?:/.test(s)) i.src=`${IDX.repo.replace("github.com","raw.githubusercontent.com")}/${IDX.branch}/${IDX.path?IDX.path.replace(/\/$/,"")+"/":""}${s}`;});
  root.querySelectorAll("pre").forEach(pre=>{const b=document.createElement("button");b.className="copy";b.textContent="Copy";
    b.onclick=()=>navigator.clipboard.writeText(pre.innerText.replace(/^Copy\s*/,"")).then(()=>{b.textContent="Copied";b.classList.add("ok");setTimeout(()=>{b.textContent="Copy";b.classList.remove("ok")},1500)});
    pre.prepend(b);});
}

async function renderPage(file,push){
  const r=await fetch(`guides/${gid}/${encodeURIComponent(file)}`,{cache:"no-cache"});
  const md=r.ok?await r.text():"# Page not found";
  const html=DOMPurify.sanitize(marked.parse(md));
  const i=IDX.pages.findIndex(p=>p.file===file), prev=IDX.pages[i-1], next=IDX.pages[i+1];
  const upd=new Date(IDX.updated).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
  app.innerHTML=`<div class="g-wrap"${IDX.net&&IDX.net.color?` style="--nc:${esc(IDX.net.color)}"`:""}>
    <aside class="g-side">${glogo(IDX.net,"glogo big")}<h3>${esc(IDX.title)}</h3><small>${esc(IDX.network||(IDX.net&&IDX.net.name)||"")} · updated ${esc(upd)}</small>
      ${IDX.pages.map(p=>`<a href="guide.html?g=${gid}&p=${encodeURIComponent(p.file)}" data-f="${esc(p.file)}" class="${p.file===file?"on":""}">${esc(p.file.toLowerCase()==="readme.md"?"Overview":p.title)}</a>`).join("")}
      <div class="src">Source: <a href="${esc(IDX.repo+(IDX.path?"/tree/"+IDX.branch+"/"+IDX.path:""))}" target="_blank" rel="noopener">GitHub</a> · <a href="guide.html">All guides</a></div>
    </aside>
    <article class="doc">${html}
      <div class="pager">${prev?`<a class="btn" data-f="${esc(prev.file)}" href="#">← ${esc(prev.title)}</a>`:"<span></span>"}
        ${next?`<a class="btn primary" data-f="${esc(next.file)}" href="#">${esc(next.title)} →</a>`:""}</div>
    </article></div>`;
  fixLinks(app.querySelector(".doc"),file);
  app.querySelectorAll(".g-side a[data-f], .pager a[data-f]").forEach(a=>a.onclick=ev=>{ev.preventDefault();renderPage(a.dataset.f,true);});
  document.title=`${IDX.pages[i].title} | ${IDX.title}`;
  if(push) history.pushState({file},"",`guide.html?g=${gid}&p=${encodeURIComponent(file)}`);
  window.scrollTo(0,0);
}
window.onpopstate=e=>{ if(e.state&&e.state.file) renderPage(e.state.file,false); };

gid?showGuide():showList();
