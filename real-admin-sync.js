
(function(){
  function val(v){ return typeof v === "string" ? v.trim() : v; }
  function setText(sel, text, allowEmpty=false){
    if(text === undefined || text === null) return;
    if(!allowEmpty && text === "") return;
    document.querySelectorAll(sel).forEach(el=>{ el.textContent = text || ""; });
  }
  function setImg(sel, src){
    src = val(src);
    if(!src) return;
    document.querySelectorAll(sel).forEach(el=>{
      if(el.tagName && el.tagName.toLowerCase()==="img"){
        el.src = src; el.setAttribute("src", src); el.style.display = "";
      }else{
        el.style.backgroundImage = 'url("'+src+'")';
        el.style.backgroundSize = "cover";
        el.style.backgroundPosition = "center";
      }
    });
  }
  function applyTheme(site){
    const theme = (site && site.theme) || {};
    const root = document.documentElement;
    if(theme.primaryColor) root.style.setProperty("--orange", theme.primaryColor);
    if(theme.primaryDark) root.style.setProperty("--orange2", theme.primaryDark);
    if(theme.backgroundColor) root.style.setProperty("--bg", theme.backgroundColor);
    if(theme.panelColor) root.style.setProperty("--panel", theme.panelColor);
    if(theme.textColor) root.style.setProperty("--text", theme.textColor);

    if(theme.backgroundColor) document.body.style.background = theme.backgroundColor;
    if(theme.textColor) document.body.style.color = theme.textColor;
  }
  function applyHero(site){
    if(!site) return;
    setImg("#heroPlate,.plate,.hero img,.hero-image,.main-hero img,.home-hero img,[data-hero-image]", site.heroImage);
    setImg(".hero,.hero-bg,[data-hero-bg]", site.heroBackground);
    setText(".brand,#brand,.site-name,.restaurant-name,[data-site-name]", site.restaurantName);
    setText(".tagline,[data-tagline]", site.tagline);
    // keep removed hero writings removed if empty in data
    setText(".hero-title,[data-hero-title]", site.heroTitle1, true);
    setText(".hero-subtitle,.hero-big,[data-hero-subtitle]", site.heroTitle2, true);
    setText(".hero-desc,.hero-description,[data-hero-desc]", site.heroSubtitle, true);
  }
  function applyHistory(site){
    const history = (site && Array.isArray(site.history)) ? site.history : [];
    // Title visible should be نبذة
    document.querySelectorAll("a,button,h1,h2,h3,.title,.section-title,.page-title,[data-history-title]").forEach(el=>{
      const t=(el.textContent||"").trim();
      if(t.includes("تاريخ الحسون") || t === "التاريخ" || t === "تاريخ" || t.toLowerCase().includes("history")){
        el.textContent = "نبذة";
      }
    });

    // If admin history list is empty, clear site history cards/paragraphs.
    const containers = document.querySelectorAll("#history,.history,.history-grid,.history-list,.history-section,[data-history-list]");
    if(history.length === 0){
      containers.forEach(c=>{
        // Keep heading if inside, but remove cards/items and old text
        c.querySelectorAll(".card,.history-card,.item,.about-card").forEach(x=>x.remove());
        c.querySelectorAll("p,.history-text,.about-text,[data-history-text]").forEach(x=>x.textContent="");
      });
      return;
    }

    // Apply first history item to common visible card if existing.
    const first = history[0] || {};
    setText(".history-card h3,.history .card h3,[data-history-card-title]", first.title || first.name || "", true);
    setText(".history-card p,.history .card p,.history-text,.about-text,[data-history-text]", first.text || first.desc || first.details || "", true);
    setImg(".history-card img,.history .card img,[data-history-image],#historyImage", first.image);

    // Rebuild simple history list if a target container exists.
    const target = document.querySelector("[data-history-list]") || document.querySelector(".history-grid") || document.querySelector(".history-list");
    if(target){
      target.innerHTML = history.map(item=>{
        const img = item.image ? `<img src="${item.image}" style="width:100%;height:190px;object-fit:cover;border-radius:12px">` : "";
        const title = item.title || item.name || "";
        const text = item.text || item.desc || item.details || "";
        return `<div class="history-card card">${img}<h3>${title}</h3><p>${text}</p></div>`;
      }).join("");
    }
  }
  function applyAll(data){
    const site = data && data.site ? data.site : data;
    if(!site) return;
    applyTheme(site);
    applyHero(site);
    applyHistory(site);
  }
  async function load(){
    try{
      if(window.RESTAURANT_DATA) applyAll(window.RESTAURANT_DATA);

      if(window.db){
        const snap = await db.collection("settings").doc("main").get();
        if(snap.exists) applyAll(snap.data());
        try{
          db.collection("settings").doc("main").onSnapshot(s=>{ if(s.exists) applyAll(s.data()); });
        }catch(e){}
      }
    }catch(e){ console.warn("real settings sync failed", e); }
  }
  document.addEventListener("DOMContentLoaded",()=>{setTimeout(load,200);setTimeout(load,1000);setTimeout(load,2500);});
})();
