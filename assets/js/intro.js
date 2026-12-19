// extracted from index.html (strict CSP: no inline scripts)
(function(){
  var el=document.getElementById("intro"), seen=false;
  try{ seen=sessionStorage.getItem("introSeen")==="1"; }catch(e){}
  if(seen){ el.remove(); return; }
  var v=document.getElementById("introVid"), im=document.getElementById("introImg");
  function showV(){ v.style.display="block"; im.style.display="none"; var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){}); }
  if(v.readyState>=2) showV(); else v.addEventListener("loadeddata",showV);
  var ss=v.querySelectorAll("source"); ss[ss.length-1].addEventListener("error",function(){ v.remove(); });
  document.documentElement.style.overflow="hidden";
  var done=false;
  function close(){ if(done) return; done=true; el.classList.add("hide");
    document.documentElement.style.overflow="";
    try{ sessionStorage.setItem("introSeen","1"); }catch(e){}
    setTimeout(function(){ el.remove(); },700); }
  el.addEventListener("click",close);
  document.addEventListener("keydown",close,{once:true});
  setTimeout(close,3000);
})();
