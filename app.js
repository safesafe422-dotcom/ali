
const KEY="hassoun_complete_data";
let data=window.RESTAURANT_DATA;
let active=data.categories?.[0]?.id;
let cart=[];
const CART_KEY="hassoun_cart_v1";
function loadCart(){
 try{ cart=JSON.parse(sessionStorage.getItem(CART_KEY)||"[]")||[]; }catch(e){ cart=[]; }
}
function saveCart(){
 try{ sessionStorage.setItem(CART_KEY, JSON.stringify(cart)); }catch(e){}
}

let rate={};
let lang=localStorage.getItem("hassoun_lang")||"ar";
let DATA_READY=false;
function withTimeoutFast(promise, ms, fallback){
 return Promise.race([
   promise,
   new Promise(resolve=>setTimeout(()=>resolve(fallback), ms))
 ]);
}
window.addEventListener('load',()=>{document.body.classList.add('loaded'); try{localStorage.removeItem('hassoun_cart_v1')}catch(e){} });
function applyRequiredDefaults(){
 if(!data || !Array.isArray(data.categories) || data.categories.length===0){
   data = window.RESTAURANT_DATA;
 }
 data.site = data.site || {};
 const defSite = (window.RESTAURANT_DATA && window.RESTAURANT_DATA.site) || {};
 data.site = Object.assign({}, defSite, data.site || {});
 data.site.feedbackOptions = (Array.isArray(data.site.feedbackOptions) && data.site.feedbackOptions.length) ? data.site.feedbackOptions : (defSite.feedbackOptions || ['رديء','متوسط','جيد','جيد جداً','ممتاز']);
 data.site.feedbackSections = (Array.isArray(data.site.feedbackSections) && data.site.feedbackSections.length) ? data.site.feedbackSections : (defSite.feedbackSections || [
   {id:'food', icon:'🍴', name:'الطعام', nameEn:'Food'},
   {id:'service', icon:'🛎️', name:'الخدمة', nameEn:'Service'},
   {id:'captain', icon:'👨‍🍳', name:'الكابتن', nameEn:'Captain'},
   {id:'vibe', icon:'🙂', name:'الأجواء', nameEn:'Atmosphere'}
 ]);
 data.site.deliveryAreas = Array.isArray(data.site.deliveryAreas) ? data.site.deliveryAreas : [];
 active = (data.categories && data.categories[0] && data.categories[0].id) || active;
}

async function ensureData(){
 if(DATA_READY) return data;
 try{
   const fast = JSON.parse(localStorage.getItem('hassoun_complete_data_fast_cache_v2')||'null');
   if(fast && fast.d){ data = fast.d; }
 }catch(e){}

 // عرض فوري من الكاش أو data.js حتى لا يتأخر التنقل
 if(window.loadSiteDataFast) data = window.loadSiteDataFast(window.RESTAURANT_DATA);
 else {
   try{ data=JSON.parse(localStorage.getItem(KEY)||"null")||window.RESTAURANT_DATA; }catch(e){ data=window.RESTAURANT_DATA; }
 }
 applyRequiredDefaults();
 loadCart();
 DATA_READY=true;

 // تحديث هادئ من Firebase بعد ظهور الصفحة وربط مباشر مع لوحة التحكم
 if(window.loadSiteDataOnline){
   setTimeout(async ()=>{
     try{
       const latest = await window.loadSiteDataOnline(window.RESTAURANT_DATA);
       if(latest){
         data = latest; applyRequiredDefaults(); try{localStorage.setItem('hassoun_complete_data_fast_cache_v2', JSON.stringify({d:data,t:Date.now()}));}catch(e){} try{localStorage.setItem('hassoun_complete_data_fast_cache_v2', JSON.stringify({d:data,t:Date.now()}));}catch(e){}
         if(typeof setupCommon==="function") setupCommon();
         if(document.getElementById("rateGrid")) renderFeedbackForm();
         if(document.getElementById("tabs")){ renderDeliveryAreas(); renderTabs(); renderItems(); renderCart(); }
         if(document.getElementById("historyGrid")) initHistory();
         if(document.getElementById("aboutText")) initAbout();
       }
     }catch(e){ console.warn("firebase background update failed", e); }
   }, 50);
 }

 if(window.listenSettingsOnline && !window.__hassounLiveSettings){
   window.__hassounLiveSettings = true;
   setTimeout(()=>{
     try{
       window.listenSettingsOnline((latest)=>{
         data = latest || data; applyRequiredDefaults();
         setupCommon();
         if(document.getElementById("rateGrid")) renderFeedbackForm();
         if(document.getElementById("tabs")){ renderDeliveryAreas(); renderTabs(); renderItems(); renderCart(); }
       });
     }catch(e){}
   }, 400);
 }

 return data;
}


async function refreshLatestSiteData(){
 try{
   if(window.loadSiteDataOnline){
     const latest = await window.loadSiteDataOnline(window.RESTAURANT_DATA);
     if(latest){
       data = latest;
       if(data.categories && data.categories[0]) active = active || data.categories[0].id;
     }
   }
 }catch(e){
   console.warn('Could not refresh latest settings', e);
 }
 return data;
}

const $=id=>document.getElementById(id);
const en=()=>data.site.en||{};
const isEn=()=>lang==="en";
const t=(ar,key)=>isEn()?(en()[key]||ar):ar;
const money=n=>Number(n||0).toLocaleString("en-US")+" "+(data.site.currency||"د.ع");

function getDeliveryAreas(){
 const list = data && data.site && Array.isArray(data.site.deliveryAreas) ? data.site.deliveryAreas : [];
 return list.filter(a=>a && String(a.name||'').trim());
}
function getSelectedDeliveryArea(){
 const areas=getDeliveryAreas();
 const sel=$('deliveryArea');
 if(!areas.length || !sel) return null;
 const value = String(sel.value || '');
 return areas.find(a=>String(a.id||a.name)===value || String(a.name||'')===value || String(a.nameEn||'')===value) || null;
}
function deliveryFee(){
 const area=getSelectedDeliveryArea();
 return area ? Number(area.fee||0) : 0;
}
function grandTotal(){ return total()+deliveryFee(); }
function renderDeliveryAreas(){
 const sel=$('deliveryArea');
 if(!sel) return;
 const areas=getDeliveryAreas();
 if(!areas.length){
   sel.innerHTML = `<option value="">${isEn()?"No delivery areas in admin":"لا توجد مناطق توصيل في لوحة التحكم"}</option>`;
   sel.disabled = true;
   return;
 }
 sel.disabled = false;
 const current=sel.value;
 sel.innerHTML = `<option value="">${isEn()?"Choose delivery area *":"اختر منطقة التوصيل *"}</option>` + areas.map(a=>{
   const id=String(a.id||a.name);
   const name=isEn()?(a.nameEn||a.name):a.name;
   return `<option value="${id}">${name} - ${money(a.fee||0)}</option>`;
 }).join('');
 if(current) sel.value=current;
 sel.onchange=renderCart;
}


function menuImage(item, cat){
  const id = String((item && item.id) || '').trim();
  const catId = String((cat && cat.id) || '').trim();
  const src = String((item && item.image) || '').trim();
  // صور الإنترنت تسبب بطء كبير بالهاتف، لذلك نعرض نسخة محلية فورية للمنيو
  if(id) return `images/${id}.svg`;
  if(catId) return `images/${catId}.svg`;
  return 'images/hero.svg';
}

function safeImg(src){
  src = String(src || '').trim();
  if(!src) return 'images/hero.svg';
  // روابط الصور الخارجية كانت سبب اختفاء صور نبذة على بعض الهواتف
  if(src.startsWith('http://') || src.startsWith('https://')) return 'images/hero.svg';
  return src;
}


function cleanWhatsappNumber(n){
 return String(n || "").replace(/[^0-9]/g, "").replace(/^00/, "");
}
function openWhatsapp(phone, msg){
 const cleanPhone = cleanWhatsappNumber(phone);
 if(!cleanPhone){
   alert(isEn()?"WhatsApp number is missing":"رقم الواتساب غير موجود");
   return false;
 }
 const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
 window.location.href = url;
 return true;
}


function applySiteTheme(){
 const theme = (data.site && data.site.theme) || {};
 const root = document.documentElement;
 const site = data.site || {};
 const heroBgFinal = safeImg((site.heroBackground || site.heroImage || "images/hero.svg"), "images/hero.svg");
 root.style.setProperty("--hero-bg-url", `url("${heroBgFinal}")`);
 if(theme.primaryColor) root.style.setProperty('--orange', theme.primaryColor);
 if(theme.primaryDark) root.style.setProperty('--orange2', theme.primaryDark);
 if(theme.backgroundColor) root.style.setProperty('--bg', theme.backgroundColor);
 if(theme.panelColor) root.style.setProperty('--panel', theme.panelColor);
 if(theme.textColor) root.style.setProperty('--text', theme.textColor);
 const heroBg = heroBgFinal;
 document.querySelectorAll('.hero').forEach(el=>{
   el.style.backgroundImage = `linear-gradient(90deg,rgba(0,0,0,.88),rgba(0,0,0,.45)),url('${heroBg}')`;
   el.style.backgroundSize = 'cover';
   el.style.backgroundPosition = 'center';
 });
}

function setDirection(){
 document.documentElement.lang=isEn()?"en":"ar";
 document.documentElement.dir=isEn()?"ltr":"rtl";
 document.body.classList.toggle("lang-en",isEn());
}
function itemName(i){return isEn()?(i.nameEn||i.name):i.name}
function itemDesc(i){return isEn()?(i.descEn||i.desc||""):(i.desc||"")}
function catName(c){return isEn()?(c.nameEn||c.name):c.name}
function allItems(){return (data.categories||[]).flatMap(c=>(c.items||[]).map(i=>({...i,cat:c.name})));}

function setupCommon(){
 applySiteTheme();
 setDirection();
 const restaurantName=isEn()?(en().restaurantName||data.site.restaurantName):data.site.restaurantName;
 const tagline=isEn()?(en().tagline||data.site.tagline||""):(data.site.tagline||"");
 if($("brand")) $("brand").innerHTML=`<span class="brand-icon">🍴</span><div>${restaurantName}<small>${tagline}</small></div>`;
 if($("mobileBrand")) $("mobileBrand").innerHTML=`🍴 <div>${restaurantName}<small>${tagline}</small></div>`;
 const count=cart.reduce((s,x)=>s+x.qty,0);
 if($("cartCount")) $("cartCount").textContent=count;
 if($("mobileCartCount")) $("mobileCartCount").textContent=count;
 if($("langBtn")) $("langBtn").textContent=isEn()?"عربي":"ENGLISH";
 document.querySelectorAll("[data-i18n]").forEach(el=>{ el.textContent=t(el.getAttribute("data-ar")||el.textContent, el.dataset.i18n); });
 document.querySelectorAll("[data-ph]").forEach(el=>{ el.placeholder=t(el.getAttribute("data-ar")||el.placeholder, el.dataset.ph); });
}

async function initHome(){
 await ensureData();
 setupCommon();
 if($("heroTitle")) $("heroTitle").innerHTML=`${isEn()?en().heroTitle1:data.site.heroTitle1}<span>${isEn()?en().heroTitle2:data.site.heroTitle2}</span>`;
 if($("heroSubtitle")) $("heroSubtitle").textContent=isEn()?(en().heroSubtitle||data.site.heroSubtitle):data.site.heroSubtitle;
 if($("heroPlate")) setSafeImage($("heroPlate"), data.site.heroImage, "images/hero.svg");
}
async function initAbout(){
 await ensureData();setupCommon(); if($("aboutText")) $("aboutText").textContent=isEn()?(en().aboutText||data.site.aboutText||""):(data.site.aboutText||"");}
async function initLocation(){
 await ensureData();
 setupCommon();
 if($("locationText")) $("locationText").textContent=isEn()?(en().locationText||data.site.locationText||""):(data.site.locationText||"");
 if($("addressText")) $("addressText").textContent=isEn()?(en().address||data.site.address||""):(data.site.address||"");
 if($("mapLink")) $("mapLink").href=data.site.mapUrl||"https://maps.google.com";
}
async function initHistory(){
  await ensureData();
  setupCommon();
  if($("historyTitle")) $("historyTitle").textContent=isEn()?(en().historyTitle||data.site.historyTitle||"Hassoun History"):(data.site.historyTitle||"نبذة");
  if($("historyIntro")) $("historyIntro").textContent=isEn()?(en().historyIntro||data.site.historyIntro||""):(data.site.historyIntro||"");

  const defaultHistory = [{
    title: data.site.historyTitle || "نبذة",
    titleEn: (en().historyTitle || "About"),
    details: data.site.historyIntro || data.site.aboutText || "سلسلة مطاعم الحسون تقدم تجربة طعام مميزة بجودة عالية.",
    detailsEn: en().historyIntro || en().aboutText || "Alhassun Restaurants offers a premium dining experience.",
    image: "images/hero.svg"
  }];

  const historyItems = (data.site && Array.isArray(data.site.history) && data.site.history.length) ? data.site.history : defaultHistory;

  if($("historyGrid")) $("historyGrid").innerHTML=historyItems.map(h=>`
    <div class="history-card">
      <div class="history-body">
        <h3>${isEn()?(h.titleEn||h.title||''):h.title||''}</h3>
        <p>${isEn()?(h.detailsEn||h.details||''):h.details||''}</p>
      </div>
      <img src="${safeImg(h.image)}" loading="eager" decoding="async" onerror="this.onerror=null;this.src='images/hero.svg';this.style.display='block';">
    </div>`).join("");
}

function setupOrderRequiredFields(){
 const reqs = [
   ["name", isEn()?"Customer name *":"اسم الزبون *"],
   ["phone", isEn()?"Phone number *":"رقم الهاتف *"],
   ["notes", isEn()?"Notes":"الملاحظات"]
 ];
 reqs.forEach(([id, ph])=>{
   const el = $(id);
   if(el){
     el.placeholder = ph;
     if(id !== "notes") el.setAttribute("required","required");
   }
 });
}

async function initOrder(){
 sessionStorage.removeItem(CART_KEY); cart=[];
 // عرض المنيو فوراً من data.js أو الكاش بدون انتظار Firebase
 try{
   const cached = JSON.parse(localStorage.getItem('hassoun_complete_data_fast_cache_v2')||'null');
   if(cached && cached.d) data = cached.d;
 }catch(e){}
 if(!data || !Array.isArray(data.categories) || !data.categories.length) data = window.RESTAURANT_DATA;
 DATA_READY = true;
 setupCommon();
 setupOrderRequiredFields();
 renderDeliveryAreas();
 renderTabs();
 renderItems();
 renderCart();

 // تحديث هادئ من Firebase بعد ظهور المنيو، بدون تعطيل فتح الصفحة
 setTimeout(async ()=>{
   try{
     if(window.loadSiteDataOnline){
       DATA_READY = false;
       await ensureData();
       setupCommon();
       setupOrderRequiredFields();
       renderDeliveryAreas();
       renderTabs();
       renderItems();
       renderCart();
     }
   }catch(e){ console.warn('background menu refresh failed', e); }
 }, 900);
}
async function initFeedback(){
 await ensureData();
 setupCommon();
 renderFeedbackForm();
}

function getFeedbackSections(){
 return (data.site && Array.isArray(data.site.feedbackSections) && data.site.feedbackSections.length)
   ? data.site.feedbackSections
   : [
     {id:'food', icon:'🍴', name:'الطعام', nameEn:'Food'},
     {id:'service', icon:'🛎️', name:'الخدمة', nameEn:'Service'},
     {id:'captain', icon:'👨‍🍳', name:'الكابتن', nameEn:'Captain'},
     {id:'vibe', icon:'🙂', name:'الأجواء', nameEn:'Atmosphere'}
   ];
}
function getFeedbackOptions(){
 let opts = (data.site && data.site.feedbackOptions) || [];
 if(typeof opts === "string") opts = opts.split(",");
 opts = Array.isArray(opts) ? opts.map(x=>String(x).trim()).filter(Boolean) : [];
 return opts.length ? opts : ['رديء','متوسط','جيد','جيد جداً','ممتاز'];
}
function renderFeedbackForm(){
 if(!$('rateGrid')) return;
 const sections=getFeedbackSections();
 const options=getFeedbackOptions();
 $('rateGrid').innerHTML=sections.map(sec=>`
  <div class="rate-card rating-box">
    <div class="icon">${sec.icon||'⭐'}</div>
    <h3>${isEn()?(sec.nameEn||sec.name):sec.name}</h3>
    <div class="rate-options">
      ${options.map(opt=>`<button type="button" onclick="setRate('${sec.id}','${String(opt).replace(/'/g,"\'")}',this)">${opt}</button>`).join('')}
    </div>
  </div>`).join('');
}

function renderTabs(){
 if(!$("tabs"))return;
 $("tabs").innerHTML=(data.categories||[]).map(c=>`
   <button class="tab ${c.id===active?'active':''}" onclick="active='${c.id}';renderTabs();renderItems()">${catName(c)}</button>
 `).join("");
}

function renderItems(){
 if(!$("items"))return;
 const c=(data.categories||[]).find(x=>x.id===active)||(data.categories||[])[0];
 if(!c){ $("items").innerHTML="<div class='muted'>المنيو غير موجود</div>"; return; }

 $("items").innerHTML=(c.items||[]).map(i=>{
   const q=(cart.find(x=>x.id===i.id)||{}).qty||0;
   const img = safeImg(i.image || "images/food.svg", "images/food.svg");
   return `
   <div class="card">
     <div class="item-img-wrap">
       <img src="${img}" alt="${itemName(i)}" loading="lazy" decoding="async" onerror="this.src='images/food.svg'">
       ${q>0?`<span class="item-count">${q}</span>`:''}
     </div>
     <div class="card-body">
       <h3>${itemName(i)}</h3>
       <div class="muted">${itemDesc(i)}</div>
       <div class="price">${money(i.price)}</div>

       <div style="margin-top:14px">
         ${q>0 ? `
         <div class="item-counter">
           <button type="button" onclick="addCart('${i.id}')">+</button>
           <b>${q}</b>
           <button type="button" onclick="decreaseItem('${i.id}')">-</button>
         </div>` : `
         <button type="button" class="add-plus" onclick="addCart('${i.id}')">+</button>`}
       </div>
     </div>
   </div>`;
 }).join("");
}

function addCart(id){
 const i=allItems().find(x=>x.id===id);
 if(!i)return;
 const f=cart.find(x=>x.id===id);
 if(f) f.qty++;
 else cart.push({id:i.id,name:i.name,nameEn:i.nameEn||i.name,price:+i.price,qty:1});
 saveCart();
 setupCommon();
 renderCart();
 renderItems();
}

function decreaseItem(id){
 const f=cart.find(x=>x.id===id);
 if(!f)return;
 f.qty--;
 if(f.qty<=0) cart=cart.filter(x=>x.id!==id);
 saveCart();
 setupCommon();
 renderCart();
 renderItems();
}

function qty(id,d){
 if(d>0) return addCart(id);
 return decreaseItem(id);
}

function total(){return cart.reduce((s,x)=>s+x.price*x.qty,0)}
function updateMobileConfirmBar(){
 const btn=document.querySelector(".mobile-confirm-bar .btn");
 if(!btn) return;
 const count=cart.reduce((s,x)=>s+x.qty,0);
 btn.textContent = count ? `تأكيد الطلب (${count}) - ${money(total())}` : "تأكيد الطلب";
 btn.disabled = !count;
}


function renderCart(){
 if(!$("cartItems"))return;
 $("cartItems").innerHTML=cart.length?cart.map(x=>`
   <div class="cart-row">
     <div><b>${isEn()?(x.nameEn||x.name):x.name}</b><div class="muted">${money(x.price)} × ${x.qty}</div></div>
     <div class="qty">
       <button type="button" onclick="addCart('${x.id}')">+</button>
       <b>${x.qty}</b>
       <button type="button" onclick="decreaseItem('${x.id}')">-</button>
       <button type="button" class="x" onclick="removeItem('${x.id}')">×</button>
     </div>
   </div>`).join(""):`<div class='muted'>${t('السلة فارغة','emptyCart')}</div>`;
 const fee=deliveryFee();
 const area=getSelectedDeliveryArea();
 if($('total')){
   if($('deliveryArea')){
     $('total').innerHTML = `
       <div>${isEn()?"Invoice amount":"مبلغ الفاتورة"}: ${money(total())}</div>
       <div>${isEn()?"Delivery":"مبلغ التوصيل"}${area?` - ${isEn()?(area.nameEn||area.name):area.name}`:''}: ${money(fee)}</div>
       <div><b>${isEn()?"Grand total":"المجموع الكلي"}: ${money(grandTotal())}</b></div>`;
   }else{
     $('total').innerHTML = `<div><b>${isEn()?"Invoice amount":"مبلغ الفاتورة"}: ${money(total())}</b></div>`;
   }
 }
 updateMobileConfirmBar();
}

function removeItem(id){
 cart=cart.filter(x=>x.id!==id);
 saveCart();
 setupCommon();
 renderCart();
 renderItems();
}

function getGPS(){
 if(!navigator.geolocation)return alert(isEn()?"GPS is not supported":"GPS غير مدعوم");
 navigator.geolocation.getCurrentPosition(p=>{
   $("location").value=`https://maps.google.com/?q=${p.coords.latitude},${p.coords.longitude}`;
 },()=>alert(isEn()?"Location permission denied":"لم يتم السماح بالموقع"));
}


function buildOrderMessage(name, phone, address, notes, selectedArea){
 const fee = deliveryFee();
 const lines = cart.map(x=>`- ${isEn()?(x.nameEn||x.name):x.name} × ${x.qty} = ${money(x.price*x.qty)}`).join("\n");
 const areaName = selectedArea ? (isEn()?(selectedArea.nameEn||selectedArea.name):selectedArea.name) : "-";
 return isEn()
 ? `New order from ${en().restaurantName||data.site.restaurantName}

Customer: ${name}
Phone: ${phone||"-"}
Delivery address: ${address||"-"}
Delivery area: ${areaName}
Notes: ${notes||"-"}

Order:
${lines}

Items total: ${money(total())}
Delivery: ${money(fee)}
Grand total: ${money(grandTotal())}`
 : `طلب جديد من ${data.site.restaurantName}

الزبون: ${name}
الهاتف: ${phone||"-"}
عنوان التوصيل: ${address||"-"}
منطقة التوصيل: ${areaName}
الملاحظات: ${notes||"-"}

الطلب:
${lines}

مجموع الطلبات: ${money(total())}
مبلغ التوصيل: ${money(fee)}
المجموع الكلي: ${money(grandTotal())}`;
}

function showOrderConfirmModal({name, phone, notes, selectedArea, msg, orderWhatsapp, orderData}){
 const old=document.getElementById("orderConfirmModal");
 if(old) old.remove();
 const areaName = selectedArea ? (isEn()?(selectedArea.nameEn||selectedArea.name):selectedArea.name) : "-";
 const itemsHtml = cart.map(x=>`
   <div class="confirm-row">
     <span>${isEn()?(x.nameEn||x.name):x.name} × ${x.qty}</span>
     <b>${money(x.price*x.qty)}</b>
   </div>`).join("");
 const modal=document.createElement("div");
 modal.id="orderConfirmModal";
 modal.className="order-confirm-backdrop";
 modal.innerHTML=`
  <div class="order-confirm-box">
    <h2>${isEn()?"Confirm invoice":"تأكيد الفاتورة"}</h2>
    <p class="confirm-muted">${isEn()?"Review the invoice before sending to WhatsApp.":"راجع مبلغ الفاتورة قبل الإرسال إلى واتساب."}</p>
    <div class="confirm-customer">
      <div><b>${isEn()?"Name":"الاسم"}:</b> ${name}</div>
      <div><b>${isEn()?"Phone":"الهاتف"}:</b> ${phone || "-"}</div>
      <div><b>${isEn()?"Delivery address":"عنوان التوصيل"}:</b> ${(orderData && orderData.address) || "-"}</div>
      <div><b>${isEn()?"Delivery area":"منطقة التوصيل"}:</b> ${areaName}</div>
    </div>
    <div class="confirm-items">${itemsHtml}</div>
    <div class="confirm-total">
      <div><span>${isEn()?"Invoice amount":"مبلغ الفاتورة"}</span><b>${money(total())}</b></div>
      <div><span>${isEn()?"Delivery fee":"مبلغ التوصيل"}</span><b>${money(deliveryFee())}</b></div>
      <div class="grand"><span>${isEn()?"Final total":"المجموع النهائي"}</span><b>${money(grandTotal())}</b></div>
    </div>
    <div class="confirm-actions">
      <button type="button" class="btn secondary" id="cancelOrderConfirm">${isEn()?"Back":"رجوع"}</button>
      <button type="button" class="btn" id="sendOrderConfirm">${isEn()?"Send WhatsApp":"إرسال واتساب"}</button>
    </div>
  </div>`;
 document.body.appendChild(modal);
 document.body.classList.add("modal-open");
 document.getElementById("cancelOrderConfirm").onclick=()=>{
   modal.remove(); document.body.classList.remove("modal-open");
 };
 document.getElementById("sendOrderConfirm").onclick=()=>{
   const btn=document.getElementById("sendOrderConfirm");
   if(btn){ btn.disabled=true; btn.textContent=isEn()?"Opening WhatsApp...":"جاري فتح واتساب..."; }

   // فتح واتساب فوراً بدون انتظار حفظ الطلب
   const opened = openWhatsapp(orderWhatsapp, msg);
   if(!opened){
     if(btn){ btn.disabled=false; btn.textContent=isEn()?"Send WhatsApp":"إرسال واتساب"; }
     return;
   }

   // تفريغ السلة وإغلاق النافذة فوراً حتى لا يشعر الزبون بالبطء
   const orderToSave = JSON.parse(JSON.stringify(orderData));
   cart=[];
   saveCart();
   try{sessionStorage.removeItem(CART_KEY)}catch(e){}
   setupCommon();
   renderCart();
   renderItems();
   modal.remove();
   document.body.classList.remove("modal-open");

   // حفظ الطلب بلوحة التحكم بالخلفية بدون تعطيل واتساب
   setTimeout(()=>{
     try{
       const localOrders=JSON.parse(localStorage.getItem("hassoun_orders_pending")||"[]");
       localOrders.push(orderToSave);
       localStorage.setItem("hassoun_orders_pending",JSON.stringify(localOrders));
     }catch(e){}

     if(window.saveOrderOnline){
       Promise.resolve(saveOrderOnline(orderToSave)).then(()=>{
         try{ localStorage.removeItem("hassoun_orders_pending"); }catch(e){}
       }).catch(e=>console.warn("Order background save failed", e));
     }else{
       try{
         const orders=JSON.parse(localStorage.getItem("hassoun_orders")||"[]");
         orders.push(orderToSave);
         localStorage.setItem("hassoun_orders",JSON.stringify(orders));
       }catch(e){}
     }
   }, 20);
 };
}


function goCheckout(){
 saveCart();
 if(!cart.length) return alert(isEn()?"Add items to cart first":"أضف أكلات للسلة أولاً");
 window.location.href="checkout.html";
}

async function initCheckout(){
 await ensureData();
 setupCommon();
 renderCheckoutCart();
 renderDeliveryAreas();
 renderCart();
}

function renderCheckoutCart(){
 const box=document.getElementById("checkoutItems");
 if(!box) return;
 box.innerHTML = cart.length ? cart.map(x=>`
   <div class="cart-row">
     <div><b>${isEn()?(x.nameEn||x.name):x.name}</b><div class="muted">${money(x.price)} × ${x.qty}</div></div>
     <b>${money(x.price*x.qty)}</b>
   </div>`).join("") : `<div class='muted'>${t('السلة فارغة','emptyCart')}</div>`;
}

function updateCheckoutTotals(){
 renderCart();
}

async function sendOrder(){
 loadCart();
 renderDeliveryAreas();
 renderCart();

 if(!cart.length)return alert(isEn()?"Add items to the cart":"أضف أكلات للسلة");

 const name=$("name").value.trim();
 const phone=$("phone").value.trim();
 const address=($("address") ? $("address").value.trim() : "");
 const notes=$("notes").value.trim();
 const selectedArea=getSelectedDeliveryArea();
 const fee=deliveryFee();

 if(!name){
   $("name").focus();
   return alert(isEn()?"Write customer name":"اكتب اسم الزبون");
 }
 if(!phone){
   $("phone").focus();
   return alert(isEn()?"Write phone number":"اكتب رقم الهاتف");
 }
 if(!address){
   if($("address")) $("address").focus();
   return alert(isEn()?"Write delivery address":"اكتب عنوان التوصيل");
 }
 if(!selectedArea){
   if($("deliveryArea")) $("deliveryArea").focus();
   return alert(isEn()?"Choose delivery area":"اختر منطقة التوصيل");
 }

 const orderWhatsapp = data && data.site ? data.site.orderWhatsapp : "";
 if(!cleanWhatsappNumber(orderWhatsapp)){
   alert(isEn()?"Order WhatsApp number is missing in admin panel":"رقم واتساب الطلبات غير موجود في لوحة التحكم");
   return;
 }

 const msg = buildOrderMessage(name, phone, address, notes, selectedArea);
 const orderData={
   date:new Date().toLocaleString(),
   name, phone, address,
   deliveryArea:selectedArea||null,
   deliveryFee:fee,
   notes,
   items:[...cart],
   itemsTotal:total(),
   total:grandTotal(),
   grandTotal:grandTotal(),
   message:msg
 };

 // في الهاتف والكمبيوتر: يظهر للزبون مبلغ الفاتورة والتوصيل قبل واتساب
 showOrderConfirmModal({name, phone, notes, selectedArea, msg, orderWhatsapp, orderData});
}

function setRate(part,val,btn){
 rate[part]=val;
 [...btn.parentElement.querySelectorAll("button")].forEach(b=>b.classList.remove("active"));
 btn.classList.add("active");
}

async function sendFeedback(){
 const name=$('fbName').value.trim(),phone=$('fbPhone').value.trim(),comment=$('fbComment').value.trim();
 const feedbackWhatsapp = data && data.site ? data.site.feedbackWhatsapp : "";
 if(!cleanWhatsappNumber(feedbackWhatsapp)){
   alert(isEn()?"Feedback WhatsApp number is missing in admin panel":"رقم واتساب التقييم غير موجود في لوحة التحكم");
   return;
 }
 const sections=getFeedbackSections();
 const ratingLines=sections.map(sec=>`${isEn()?(sec.nameEn||sec.name):sec.name}: ${rate[sec.id]||'-'}`).join("\n");
 const msg=isEn()
 ?`New feedback\nName: ${name||"-"}\nPhone: ${phone||"-"}\n${ratingLines}\nComment: ${comment||"-"}`
 :`تقييم جديد\nالاسم: ${name||"-"}\nالهاتف: ${phone||"-"}\n${ratingLines}\nالتعليق: ${comment||"-"}`;
 const feedbackData={date:new Date().toLocaleString(),name,phone,comment,ratings:{...rate},message:msg};
 if(window.saveFeedbackOnline){ await saveFeedbackOnline(feedbackData); }
 else{
   const list=JSON.parse(localStorage.getItem("hassoun_feedback")||"[]");
   list.push(feedbackData);
   localStorage.setItem("hassoun_feedback",JSON.stringify(list));
 }
 openWhatsapp(feedbackWhatsapp, msg);
}

function toggleLang(){
 lang=isEn()?"ar":"en";
 localStorage.setItem("hassoun_lang",lang);
 location.reload();
}





async function initMenu(){
  // منع كسر الموقع إذا الصفحة لا تحتوي منيو منفصل
  return true;
}



document.addEventListener('DOMContentLoaded', ()=>{
  setTimeout(()=>{
    const notes = document.getElementById('notes');
    const location = document.getElementById('location');
    if(notes && location && notes.parentNode){
      notes.parentNode.insertAdjacentElement('afterend', location);
    }
  },300);
});


document.addEventListener('DOMContentLoaded', ()=>{
  setTimeout(()=>{
    const name = document.getElementById('name');
    const phone = document.getElementById('phone');
    const notes = document.getElementById('notes');
    const location = document.getElementById('location');
    const sendBtn = document.querySelector('.send-order-btn,.order-send-btn,#sendOrder,.send-btn');

    if(name && phone && notes && location){
      const parent = name.parentNode;

      parent.appendChild(name);
      parent.appendChild(phone);
      parent.appendChild(location);
      parent.appendChild(notes);

      if(sendBtn){
        parent.appendChild(sendBtn);
      }
    }
  },500);
});
