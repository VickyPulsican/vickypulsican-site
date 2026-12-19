// extracted from index.html (strict CSP: no inline scripts)
/* highlight the menu item of the section on screen */
(()=>{const links=[...document.querySelectorAll(".menu a[href^='#']")];
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){links.forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#"+e.target.id));}}),{rootMargin:"-45% 0px -50% 0px"});
  links.forEach(a=>{const t=document.querySelector(a.getAttribute("href")); t&&io.observe(t);});})();
