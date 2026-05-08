
(function(){
  const pages=["index.html","about.html","history.html","order.html","feedback.html","location.html","checkout.html"];
  function add(rel,href,as){
    if(!href || document.querySelector(`link[href="${href}"]`)) return;
    const l=document.createElement("link"); l.rel=rel; l.href=href; if(as) l.as=as; document.head.appendChild(l);
  }

  add("preload","style.css?v=ultra-fast","style");
  add("preload","data.js?v=ultra-fast","script");
  add("preload","app.js?v=ultra-fast","script");

  function warm(){
    pages.forEach(p=>add("prefetch",p,"document"));
  }
  if("requestIdleCallback" in window) requestIdleCallback(warm,{timeout:900});
  else setTimeout(warm,200);

  document.addEventListener("pointerdown",e=>{
    const a=e.target.closest&&e.target.closest("a[href$='.html']");
    if(a) add("prefetch",a.getAttribute("href"),"document");
  },{passive:true});

  })();
