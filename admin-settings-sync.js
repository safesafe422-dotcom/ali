
(function(){
  function isImg(v){
    if(typeof v !== "string") return false;
    const s=v.trim();
    return !!s && (
      s.startsWith("data:image/") ||
      s.startsWith("http://") ||
      s.startsWith("https://") ||
      s.startsWith("images/") ||
      /\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(s)
    );
  }

  function isColor(v){
    return typeof v === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim());
  }

  function walk(obj,p="",out=[]){
    if(!obj || typeof obj !== "object") return out;
    Object.keys(obj).forEach(k=>{
      const v=obj[k], path=p?p+"."+k:k;
      if(v && typeof v==="object" && !Array.isArray(v)) walk(v,path,out);
      else out.push({path,pathLower:path.toLowerCase(),key:k,value:v});
    });
    return out;
  }

  function first(items, words, filter){
    words = words.map(x=>String(x).toLowerCase());
    for(const it of items){
      const h=(it.pathLower+" "+String(it.key).toLowerCase());
      if(words.some(w=>h.includes(w)) && (!filter || filter(it.value))) return it.value;
    }
    return "";
  }

  function setText(selectors, value){
    if(value === undefined || value === null || value === "") return;
    selectors.forEach(sel=>{
      document.querySelectorAll(sel).forEach(el=>{ el.textContent = value; });
    });
  }

  function setImg(selectors, url){
    if(!url) return;
    selectors.forEach(sel=>{
      document.querySelectorAll(sel).forEach(el=>{
        if(el.tagName && el.tagName.toLowerCase()==="img"){
          el.src = url;
          el.setAttribute("src", url);
          el.style.display = "";
        }else{
          el.style.backgroundImage = 'url("'+url+'")';
          el.style.backgroundSize = "cover";
          el.style.backgroundPosition = "center";
        }
      });
    });
  }

  function applySettings(s){
    if(!s) return;
    const items = walk(s);

    // الصور
    const heroImg = first(items, ["hero","home","main","cover","واجهة","الرئيسية","header"], isImg);
    const historyImg = first(items, ["history","تاريخ","نبذة","aboutinfo"], isImg);
    const aboutImg = first(items, ["about","من نحن"], isImg);
    const logoImg = first(items, ["logo","شعار"], isImg);

    setImg(["#heroPlate",".plate",".hero img",".hero-image",".main-hero img",".home-hero img","[data-hero-image]"], heroImg);
    setImg([".history img",".history-card img",".about-info img","[data-history-image]","#historyImage"], historyImg);
    setImg([".about img",".about-card img","[data-about-image]"], aboutImg);
    setImg([".logo img","#logo","[data-logo]"], logoImg);

    // الألوان
    const primary = first(items, ["primary","accent","maincolor","color","لون"], isColor);
    const secondary = first(items, ["secondary","secondcolor","ثانوي"], isColor);
    if(primary){
      document.documentElement.style.setProperty("--primary", primary);
      document.documentElement.style.setProperty("--accent", primary);
      document.documentElement.style.setProperty("--h-gold", primary);
    }
    if(secondary){
      document.documentElement.style.setProperty("--secondary", secondary);
      document.documentElement.style.setProperty("--h-gold2", secondary);
    }

    // النصوص الأساسية
    const siteName = s.restaurantName || s.siteName || s.name || (s.site && s.site.name);
    const heroTitle = s.heroTitle || s.mainTitle || s.homeTitle;
    const heroSubtitle = s.heroSubtitle || s.homeSubtitle;
    const heroDesc = s.heroDesc || s.homeDesc;
    const historyTitle = s.nabthaTitle || s.historyTitle || s.aboutInfoTitle;
    const historyText = (s.nabthaText !== undefined) ? s.nabthaText : ((s.historyText !== undefined) ? s.historyText : s.aboutText);

    setText([".brand","#brand",".site-name",".restaurant-name","[data-site-name]"], siteName);
    setText([".hero-title","h1.main-title","[data-hero-title]"], heroTitle);
    setText([".hero-subtitle",".hero-big","[data-hero-subtitle]"], heroSubtitle);
    setText([".hero-desc",".hero-description","[data-hero-desc]"], heroDesc);

    if(historyTitle){
      document.querySelectorAll("[data-history-title],.history-title,.section-title,.page-title,.title,h1,h2").forEach(el=>{
        const t=(el.textContent||"").trim();
        if(t.includes("نبذة") || t.includes("تاريخ") || t.toLowerCase().includes("history")){
          el.textContent = historyTitle;
        }
      });
    }

    // إذا النبذة فارغة باللوحة، نخليها فارغة بالموقع أيضاً
    if(historyText !== undefined){
      document.querySelectorAll(".history-text,.about-text,[data-history-text],.history p,.about-info p").forEach(el=>{
        el.textContent = historyText || "";
      });
    }

    // أرقام الواتساب/الهاتف إذا موجودة
    const orderPhone = s.orderPhone || s.whatsapp || s.whatsappOrders || s.phone || s.ordersPhone;
    if(orderPhone){
      const clean = String(orderPhone).replace(/\D/g,"");
      document.querySelectorAll("a[href*='wa.me'],a[href*='whatsapp']").forEach(a=>{
        const href=a.getAttribute("href")||"";
        if(href.includes("wa.me")) a.setAttribute("href","https://wa.me/"+clean);
      });
      window.HASSOUN_ORDER_PHONE = clean;
    }
  }

  async function loadSettings(){
    try{
      // apply default data if exists
      if(window.RESTAURANT_DATA) applySettings(window.RESTAURANT_DATA);

      // apply Firebase settings/main
      if(window.db){
        const doc = await db.collection("settings").doc("main").get();
        if(doc.exists){
          const data = doc.data();
          window.HASSOUN_ADMIN_SETTINGS = data;
          applySettings(data);
        }

        try{
          db.collection("settings").doc("main").onSnapshot(function(snap){
            if(snap.exists) applySettings(snap.data());
          });
        }catch(e){}
      }
    }catch(e){
      console.warn("admin settings sync failed", e);
    }
  }

  document.addEventListener("DOMContentLoaded", function(){
    setTimeout(loadSettings, 300);
    setTimeout(loadSettings, 1200);
    setTimeout(loadSettings, 2500);
  });
})();
