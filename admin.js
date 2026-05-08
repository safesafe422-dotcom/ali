
// Hassoun Restaurant Admin Panel - fixed
const ADMIN_PASS_KEY = "hassoun_admin_password_v1"; // fallback فقط إذا Firebase غير متصل
let ADMIN_PASSWORD_SOURCE = "local";
let ADMIN_SESSION_OK = false; // جلسة مؤقتة فقط؛ لا نحفظ الدخول بالمتصفح

function simpleHash(str){
  // هاش بسيط لكلمة المرور حتى لا نخزنها كنص واضح في Firebase
  let h = 2166136261;
  const s = String(str || "");
  for(let i=0;i<s.length;i++){
    h ^= s.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return (h >>> 0).toString(16);
}

async function getGlobalAdminPasswordHash(){
  if(window.HAS_FIREBASE && window.db){
    try{
      const doc = await window.db.collection("admin_settings").doc("main").get({source:"server"}).catch(()=>window.db.collection("admin_settings").doc("main").get());
      ADMIN_PASSWORD_SOURCE = "firebase";
      return doc.exists ? (doc.data().passwordHash || "") : "";
    }catch(e){ console.warn("فشل قراءة كلمة المرور من Firebase", e); }
  }
  ADMIN_PASSWORD_SOURCE = "local";
  return localStorage.getItem(ADMIN_PASS_KEY) || "";
}

async function setGlobalAdminPassword(pass){
  const hash = simpleHash(pass);
  if(window.HAS_FIREBASE && window.db){
    await window.db.collection("admin_settings").doc("main").set({
      passwordHash: hash,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    ADMIN_PASSWORD_SOURCE = "firebase";
  }else{
    localStorage.setItem(ADMIN_PASS_KEY, hash);
    ADMIN_PASSWORD_SOURCE = "local";
  }
  return hash;
}

async function clearGlobalAdminPassword(){
  if(window.HAS_FIREBASE && window.db){
    await window.db.collection("admin_settings").doc("main").delete().catch(()=>{});
  }
  localStorage.removeItem(ADMIN_PASS_KEY);
}
const DATA_KEY = "hassoun_complete_data";
let adminData = window.RESTAURANT_DATA;
let ordersCache = [];
let feedbackCache = [];
const $ = id => document.getElementById(id);
function noAutofillPasswordInput(id, placeholder){
  const name = 'p_' + Math.random().toString(36).slice(2);
  return `<input id="${id}" name="${name}" class="admin-input" type="password" value="" placeholder="${placeholder}" autocomplete="new-password" autocapitalize="off" spellcheck="false" readonly onfocus="this.removeAttribute('readonly');this.value=''" onmousedown="this.removeAttribute('readonly')">`;
}
function clearPasswordFields(){
  setTimeout(()=>document.querySelectorAll('input[type=\"password\"]').forEach(i=>{ i.value=''; i.setAttribute('autocomplete','new-password'); }), 50);
  setTimeout(()=>document.querySelectorAll('input[type=\"password\"]').forEach(i=>i.value=''), 500);
}

function cleanNumber(n){ return String(n||"").replace(/[^0-9]/g,"").replace(/^00/,""); }
function money(n){ return Number(n||0).toLocaleString('en-US') + ' ' + (adminData.site.currency || 'د.ع'); }
function uid(prefix){ return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
function escapeHtml(s){ return String(s??'').replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m])); }

async function loadAdminData(){
  if(window.loadSiteDataOnline) adminData = await window.loadSiteDataOnline(window.RESTAURANT_DATA);
  else {
    try{ adminData = JSON.parse(localStorage.getItem(DATA_KEY)||'null') || window.RESTAURANT_DATA; }
    catch(e){ adminData = window.RESTAURANT_DATA; }
  }
  adminData.site = adminData.site || {};
  adminData.site.en = adminData.site.en || {};
  adminData.site.deliveryAreas = Array.isArray(adminData.site.deliveryAreas) ? adminData.site.deliveryAreas : [];
  adminData.categories = adminData.categories || [];
}

async function saveAdminData(options){
  options = options || {};
  adminData.site = adminData.site || {};
  adminData.site.orderWhatsapp = cleanNumber(adminData.site.orderWhatsapp);
  adminData.site.feedbackWhatsapp = cleanNumber(adminData.site.feedbackWhatsapp);
  adminData.site.menuVersion = Date.now();

  try{
    localStorage.setItem(DATA_KEY, JSON.stringify(adminData));
    localStorage.setItem('hassoun_complete_data_fast_cache_v2', JSON.stringify({d:adminData,t:Date.now()}));
  }catch(e){}

  try{
    if(window.saveSiteDataOnline) await window.saveSiteDataOnline(adminData);
  }catch(e){
    console.warn('Firebase save failed, local cache saved', e);
  }

  if(options.silent !== true) alert('✅ تم الحفظ بنجاح');
  if(options.rerender !== false) renderAdmin();
}

async function renderLogin(){
  const savedHash = await getGlobalAdminPasswordHash();
  const hasPass = !!savedHash;
  document.body.innerHTML = `
    <div class="login">
      <h2>🔐 لوحة التحكم</h2>
      <p class="muted">${hasPass ? 'اكتب كلمة المرور التي اخترتها أنت' : 'أول تشغيل: اكتب كلمة مرور جديدة من اختيارك'}</p>
      <p class="muted">لا توجد كلمة افتراضية داخل الكود. أنت تحدد كلمة المرور.</p>
      <p class="muted">مصدر كلمة المرور: ${ADMIN_PASSWORD_SOURCE === 'firebase' ? 'Firebase — موحّدة لكل المتصفحات' : 'محلي — فعّل Firebase حتى تتوحد بكل المتصفحات'}</p>
      ${hasPass ? `
        ${noAutofillPasswordInput("adminPass","اكتب كلمة المرور")} 
        <button class="btn" onclick="adminLogin()">دخول</button>
      ` : `
        ${noAutofillPasswordInput("newAdminPass","اكتب كلمة مرور جديدة")} 
        ${noAutofillPasswordInput("newAdminPass2","أعد كتابة كلمة المرور")} 
        <button class="btn" onclick="createAdminPassword()">حفظ كلمة المرور والدخول</button>
      `}
      <p id="loginMsg" class="muted"></p>
    </div>`;
  clearPasswordFields();
}

function showCreatePassword(overwrite){
  document.body.innerHTML = `
    <div class="login">
      <h2>🔐 إنشاء كلمة مرور جديدة</h2>
      <p class="muted">اكتب كلمة المرور التي تريدها أنت. سيتم حفظها وتطبيقها على كل المتصفحات إذا Firebase متصل.</p>
      ${overwrite ? '<p class="muted">ملاحظة: سيتم استبدال كلمة المرور القديمة.</p>' : ''}
      ${noAutofillPasswordInput("newAdminPass","كلمة مرور جديدة")} 
      ${noAutofillPasswordInput("newAdminPass2","تأكيد كلمة المرور")} 
      <button class="btn" onclick="createAdminPassword()">حفظ ودخول</button>
      <button class="btn secondary" style="margin-top:10px" onclick="renderLogin()">رجوع</button>
      <p id="loginMsg" class="muted"></p>
    </div>`;
  clearPasswordFields();
}

async function createAdminPassword(){
  const p1 = ($('newAdminPass')?.value || '').trim();
  const p2 = ($('newAdminPass2')?.value || '').trim();
  if(p1.length < 6){ $('loginMsg').textContent='كلمة المرور يجب أن تكون 6 أحرف أو أكثر'; return; }
  if(p1 !== p2){ $('loginMsg').textContent='كلمتا المرور غير متطابقتين'; return; }
  $('loginMsg').textContent='جاري حفظ كلمة المرور...';
  await setGlobalAdminPassword(p1);
  ADMIN_SESSION_OK = true;
  initAdmin();
}

async function adminLogin(){
  const pass = ($('adminPass')?.value || '').trim();
  if(pass.length < 1){ $('loginMsg').textContent='اكتب كلمة المرور'; return; }
  $('loginMsg').textContent='جاري التحقق...';
  const savedHash = await getGlobalAdminPasswordHash();
  if(!savedHash){
    showCreatePassword(false);
    return;
  }
  if(simpleHash(pass) === savedHash){
    ADMIN_SESSION_OK = true;
    initAdmin();
    return;
  }
  $('loginMsg').textContent='❌ كلمة المرور خطأ';
}
function adminLogout(){ ADMIN_SESSION_OK = false; location.reload(); }
async function changeAdminPass(){
  if(confirm('هل تريد إنشاء كلمة مرور جديدة؟ سيتم تطبيقها على كل المتصفحات إذا Firebase متصل.')){
    ADMIN_SESSION_OK = false;
    showCreatePassword(true);
  }
}

function renderAdmin(){
  document.body.innerHTML = `
  <div class="admin-page">
    <aside class="side">
      <div class="side-logo">🍴 مطاعم الحسون</div>
      <div id="firebaseStatus"></div>
      <div class="side-user">أهلاً بك في لوحة التحكم</div>
      <button class="btn" onclick="showSection('dashboard')">📊 الرئيسية</button>
      <button class="btn secondary" onclick="showSection('settings')">⚙️ إعدادات الموقع</button>
      <button class="btn secondary" onclick="showSection('appearance')">🎨 صور الواجهة والثيم</button>
      <button class="btn secondary" onclick="showSection('menu')">🍽️ المنيو والأصناف</button>
      <button class="btn secondary" onclick="showSection('ai')">🤖 مساعد الحسون AI</button>
      <button class="btn secondary" onclick="showSection('history')">🖼️ التاريخ</button>
      <button class="btn secondary" onclick="showSection('orders')">🧾 الطلبات</button>
      <button class="btn secondary" onclick="showSection('delivery')">🚚 مناطق التوصيل</button>
      <button class="btn secondary" onclick="showSection('feedback')">⭐ التقييمات</button>
      <button class="btn blue" onclick="location.href='index.html'">🌐 فتح الموقع</button>
      <button class="btn danger" onclick="adminLogout()">خروج</button>
      <button class="btn secondary" onclick="changeAdminPass()">تغيير كلمة المرور</button>
    </aside>
    <main class="main">
      <h1>لوحة التحكم</h1>
      <div id="adminContent"></div>
    </main>
  </div>`;
  if(window.showFirebaseStatus) window.showFirebaseStatus();
  showSection('dashboard');
}

function showSection(sec){
  if(sec==='dashboard') return renderDashboard();
  if(sec==='settings') return renderSettings();
  if(sec==='appearance') return renderAppearance();
  if(sec==='menu') return renderMenu();
  if(sec==='history') return renderHistoryAdmin();
  if(sec==='ai') return renderAdminAI();
  if(sec==='orders') return renderOrders();
  if(sec==='delivery') return renderDeliveryAreasSection();
  if(sec==='feedback') return renderFeedbackList();
}


function getAdminSiteDataForAI(){ return adminData || window.RESTAURANT_DATA || {}; }
async function callAdminAI(message){
  try{
    const r = await fetch('/api/admin-ai', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({message, siteData:getAdminSiteDataForAI()})});
    const j = await r.json();
    return j.reply || 'لم يصل رد من المساعد.';
  }catch(e){
    return 'مساعد الحسون غير مربوط بالسيرفر حالياً. شغّل server.js وضع OPENAI_API_KEY حتى يعمل الذكاء الكامل.';
  }
}
function renderAdminAI(){
  $('adminContent').innerHTML = `
    <div class="panel"><h2>🤖 مساعد الحسون AI</h2>
      <p class="muted">يستخدم المنيو الحالي لمساعدتك بكتابة أوصاف، عروض، ومنشورات. لا تضع المفتاح هنا؛ المفتاح يبقى في السيرفر فقط.</p>
      <div class="admin-ai-box">
        <label>اكتب طلبك للمساعد</label>
        <textarea class="admin-input" id="adminAiPrompt" rows="5" placeholder="مثال: اكتب وصف احترافي لأكلة برغر الحسون / اكتب عرض واتساب للبيتزا / اقترح أسماء وجبات"></textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn secondary" onclick="adminAiPreset('اكتب وصف قصير وجذاب لأكلة من المنيو. اسألني عن اسم الأكلة إذا لم أحددها.')">وصف أكلة</button>
          <button class="btn secondary" onclick="adminAiPreset('اكتب إعلان واتساب قصير ومقنع لعرض مطعم الحسون اليوم.')">إعلان واتساب</button>
          <button class="btn secondary" onclick="adminAiPreset('اقترح 5 عروض مطعم مناسبة من المنيو الحالي بدون اختراع أسعار غير موجودة.')">اقتراح عروض</button>
          <button class="btn secondary" onclick="adminAiPreset('راجع أسماء وأوصاف المنيو واقترح تحسينات مختصرة.')">تحسين المنيو</button>
        </div>
        <button class="btn" style="margin-top:10px" onclick="adminAiAsk()">✨ توليد</button>
        <div id="adminAiOutput" class="admin-ai-output">النتيجة تظهر هنا...</div>
      </div>
    </div>`;
}
function adminAiPreset(text){ $('adminAiPrompt').value = text; }
async function adminAiAsk(){
  const prompt = ($('adminAiPrompt')?.value || '').trim();
  if(!prompt){ alert('اكتب طلبك أولاً'); return; }
  $('adminAiOutput').textContent = 'جاري التوليد...';
  $('adminAiOutput').textContent = await callAdminAI(prompt);
}

function renderDashboard(){
  const itemCount = adminData.categories.reduce((s,c)=>s+(c.items||[]).length,0);
  $('adminContent').innerHTML = `
    <div class="stats">
      <div class="stat orange">${adminData.categories.length}<small>الأصناف</small></div>
      <div class="stat green">${itemCount}<small>المواد</small></div>
      <div class="stat blue">${ordersCache.length}<small>الطلبات</small></div>
      <div class="stat purple">${feedbackCache.length}<small>التقييمات</small></div>
    </div>
    <div class="panel"><h2>حالة النظام</h2><p>رقم الطلبات: ${escapeHtml(adminData.site.orderWhatsapp||'-')}</p><p>رقم التقييم: ${escapeHtml(adminData.site.feedbackWhatsapp||'-')}</p><p class="muted">إذا لم تظهر التعديلات على كل الأجهزة، افتح check_firebase.html للتأكد من Firebase.</p></div>`;
}


function colorInput(id,label,value){
  return `<label>${label}</label><input class="admin-input" id="${id}" type="color" value="${escapeHtml(value||'#ff9800')}">`;
}
function previewImage(path){
  const src = path || 'images/hero.svg';
  return `<div style="margin:10px 0"><img src="${escapeHtml(src)}" style="width:220px;max-width:100%;height:130px;object-fit:cover;border-radius:12px;border:1px solid #334155;background:#111"></div>`;
}
function readImageToField(input, fieldId){
  const file = input.files && input.files[0];
  if(!file) return;
  if(file.size > 900000){ alert('حجم الصورة كبير. استخدم صورة أقل من 900KB حتى تنحفظ في Firebase.'); input.value=''; return; }
  const reader = new FileReader();
  reader.onload = e => { const field=$(fieldId); if(field){ field.value=e.target.result; renderAppearancePreview(); } };
  reader.readAsDataURL(file);
}

function renderImageChoices(ci, ii){
  const it = adminData.categories?.[ci]?.items?.[ii] || {};
  const base = encodeURIComponent(((it.nameEn || it.name || 'restaurant food') + ' real food photo').replace(/\s+/g,' '));
  return `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">
      <input class="admin-input" style="flex:1;min-width:190px" type="file" accept="image/*" onchange="readItemImageToData(this,${ci},${ii})">
      <button class="btn secondary" type="button" onclick="setRealisticItemImage(${ci},${ii},'${base}')">صورة واقعية تلقائية</button>
      <button class="btn secondary" type="button" onclick="clearItemImage(${ci},${ii})">مسح الصورة</button>
    </div>`;
}
function readItemImageToData(input, ci, ii){
  const file = input.files && input.files[0];
  if(!file) return;
  if(file.size > 900000){ alert('حجم الصورة كبير. استخدم صورة أقل من 900KB حتى تنحفظ في Firebase.'); input.value=''; return; }
  const reader = new FileReader();
  reader.onload = e => {
    adminData.categories[ci].items[ii].image = e.target.result;
    renderMenu();
  };
  reader.readAsDataURL(file);
}
function setRealisticItemImage(ci, ii, query){
  adminData.categories[ci].items[ii].image = 'https://source.unsplash.com/900x650/?' + query;
  renderMenu();
}
function clearItemImage(ci, ii){
  adminData.categories[ci].items[ii].image = 'images/food.svg';
  renderMenu();
}
function readHistoryImageToData(input, i){
  const file = input.files && input.files[0];
  if(!file) return;
  if(file.size > 900000){ alert('حجم الصورة كبير. استخدم صورة أقل من 900KB.'); input.value=''; return; }
  const reader = new FileReader();
  reader.onload = e => { adminData.site.history[i].image = e.target.result; renderHistoryAdmin(); };
  reader.readAsDataURL(file);
}
function renderFeedbackSectionEditor(){
  const sections = adminData.site.feedbackSections || [];
  return sections.map((sec,i)=>`
    <div class="item-edit" style="grid-template-columns:1fr 1fr 1fr auto">
      <input class="admin-input" placeholder="الرمز" value="${escapeHtml(sec.icon||'⭐')}" onchange="adminData.site.feedbackSections[${i}].icon=this.value">
      <input class="admin-input" placeholder="اسم التقييم عربي" value="${escapeHtml(sec.name||'')}" onchange="adminData.site.feedbackSections[${i}].name=this.value">
      <input class="admin-input" placeholder="اسم التقييم إنكليزي" value="${escapeHtml(sec.nameEn||'')}" onchange="adminData.site.feedbackSections[${i}].nameEn=this.value">
      <button class="btn danger" type="button" onclick="deleteFeedbackSection(${i})">حذف</button>
    </div>`).join('');
}
function addFeedbackSection(){
  adminData.site.feedbackSections = adminData.site.feedbackSections || [];
  adminData.site.feedbackSections.push({id:uid('rate_'),icon:'⭐',name:'تقييم جديد',nameEn:'New Rating'});
  renderSettings();
}
function deleteFeedbackSection(i){
  adminData.site.feedbackSections.splice(i,1);
  renderSettings();
}

function renderDeliveryAreasEditor(){
  adminData.site.deliveryAreas = adminData.site.deliveryAreas || [];
  const areas = adminData.site.deliveryAreas;
  if(!areas.length) return '<p class="muted">لا توجد مناطق حالياً — اضغط إضافة منطقة.</p>';
  return areas.map((a,i)=>`
    <div class="item-edit delivery-area-row" data-index="${i}" data-id="${escapeHtml(a.id||'')}">
      <div style="display:grid;grid-template-columns:1fr 1fr 140px auto;gap:8px;width:100%;align-items:end">
        <div><label>اسم المنطقة عربي</label><input class="admin-input delivery-name" value="${escapeHtml(a.name||'')}" oninput="adminData.site.deliveryAreas[${i}].name=this.value"></div>
        <div><label>اسم المنطقة إنكليزي</label><input class="admin-input delivery-name-en" value="${escapeHtml(a.nameEn||'')}" oninput="adminData.site.deliveryAreas[${i}].nameEn=this.value"></div>
        <div><label>مبلغ التوصيل</label><input class="admin-input delivery-fee" type="number" min="0" value="${Number(a.fee||0)}" oninput="adminData.site.deliveryAreas[${i}].fee=Number(this.value||0)"></div>
        <button class="btn danger" type="button" onclick="deleteDeliveryArea(${i})">حذف</button>
      </div>
    </div>`).join('');
}
function syncDeliveryAreasFromDom(){
  const rows = Array.from(document.querySelectorAll('.delivery-area-row'));
  if(!rows.length){
    adminData.site.deliveryAreas = adminData.site.deliveryAreas || [];
    return;
  }
  adminData.site.deliveryAreas = rows.map((row,i)=>{
    const old = adminData.site.deliveryAreas[i] || {};
    return {
      id: row.dataset.id || old.id || uid('area_'),
      name: String(row.querySelector('.delivery-name')?.value || '').trim(),
      nameEn: String(row.querySelector('.delivery-name-en')?.value || row.querySelector('.delivery-name')?.value || '').trim(),
      fee: Number(row.querySelector('.delivery-fee')?.value || 0)
    };
  }).filter(x=>x.name);
}
function refreshDeliveryEditor(){
  if($('deliveryAreasBox')) $('deliveryAreasBox').innerHTML = renderDeliveryAreasEditor();
}
function addDeliveryArea(){
  adminData.site.deliveryAreas = adminData.site.deliveryAreas || [];
  adminData.site.deliveryAreas.push({id:uid('area_'),name:'منطقة جديدة',nameEn:'New Area',fee:0});
  refreshDeliveryEditor();
}
function deleteDeliveryArea(i){
  adminData.site.deliveryAreas.splice(i,1);
  refreshDeliveryEditor();
}
async function saveDeliveryAreasOnly(){
  syncDeliveryAreasFromDom();
  await saveAdminData({rerender:false});
  refreshDeliveryEditor();
}

function renderDeliveryAreasSection(){
  $('adminContent').innerHTML = `
    <div class="panel">
      <h2>🚚 مناطق التوصيل</h2>
      <p class="muted">أضف هنا كل منطقة مع مبلغ التوصيل. هذه المناطق ستظهر مباشرة للزبون في صفحة الطلب، واختيارها إجباري قبل إرسال الطلب.</p>
      <div id="deliveryAreasBox">${renderDeliveryAreasEditor()}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
        <button class="btn secondary" type="button" onclick="addDeliveryArea()">+ إضافة منطقة</button>
        <button class="btn" type="button" onclick="saveDeliveryAreasOnly()">💾 حفظ مناطق التوصيل</button>
      </div>
      <p class="muted" style="margin-top:12px">بعد الحفظ افتح صفحة الطلب من الهاتف أو الكمبيوتر وستجد المناطق داخل حقل منطقة التوصيل.</p>
    </div>`;
}

function setPresetImage(path, fieldId){ const field=$(fieldId); if(field){ field.value=path; renderAppearancePreview(); } }
function setPresetTheme(primary, dark, bg, panel, text){
  $('themePrimary').value=primary; $('themeDark').value=dark; $('themeBg').value=bg; $('themePanel').value=panel; $('themeText').value=text;
  renderAppearancePreview();
}
function renderAppearancePreview(){
  const box=$('appearancePreview'); if(!box) return;
  const hero = $('heroImageAdmin')?.value || 'images/hero.svg';
  const bg = $('heroBackgroundAdmin')?.value || hero;
  box.innerHTML = `
    <div style="margin-top:14px;background:${$('themeBg')?.value||'#05070b'};color:${$('themeText')?.value||'#fff'};border:1px solid #334155;border-radius:14px;overflow:hidden">
      <div style="height:160px;background:linear-gradient(90deg,rgba(0,0,0,.80),rgba(0,0,0,.25)),url('${bg}');background-size:cover;background-position:center;padding:18px;display:flex;align-items:end">
        <div><b style="font-size:24px;color:${$('themePrimary')?.value||'#ff9800'}">مطاعم الحسون</b><p style="margin:8px 0 0">معاينة الثيم وصورة الواجهة</p></div>
      </div>
      <div style="padding:15px;background:${$('themePanel')?.value||'#101722'}"><img src="${hero}" style="width:90px;height:70px;object-fit:cover;border-radius:10px;margin-left:10px;vertical-align:middle"><button class="btn" style="background:${$('themePrimary')?.value||'#ff9800'}">زر تجريبي</button></div>
    </div>`;
}
function renderAppearance(){
  const s = adminData.site; s.theme=s.theme||{};
  $('adminContent').innerHTML = `
    <div class="panel"><h2>🎨 صور الواجهة وثيم الموقع</h2>
      <p class="muted">من هنا تغيّر صورة الواجهة الرئيسية وألوان الموقع. بعد الحفظ ستظهر التعديلات بكل الصفحات والمتصفحات إذا Firebase متصل.</p>
      <label>صورة الواجهة الرئيسية</label>
      ${previewImage(s.heroImage||'images/hero.svg')}
      <input class="admin-input" id="heroImageAdmin" value="${escapeHtml(s.heroImage||'images/hero.svg')}" oninput="renderAppearancePreview()">
      <input class="admin-input" type="file" accept="image/*" onchange="readImageToField(this,'heroImageAdmin')">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 16px">
        <button class="btn secondary" onclick="setPresetImage('images/hero.svg','heroImageAdmin')">Hero</button>
        <button class="btn secondary" onclick="setPresetImage('images/burger.svg','heroImageAdmin')">بركر</button>
        <button class="btn secondary" onclick="setPresetImage('images/pizza.svg','heroImageAdmin')">بيتزا</button>
        <button class="btn secondary" onclick="setPresetImage('images/grill.svg','heroImageAdmin')">مشاوي</button>
        <button class="btn secondary" onclick="setPresetImage('images/drinks.svg','heroImageAdmin')">مشروبات</button>
      </div>

      <label>خلفية الهيدر / الواجهة</label>
      ${previewImage(s.heroBackground||s.heroImage||'images/hero.svg')}
      <input class="admin-input" id="heroBackgroundAdmin" value="${escapeHtml(s.heroBackground||s.heroImage||'images/hero.svg')}" oninput="renderAppearancePreview()">
      <input class="admin-input" type="file" accept="image/*" onchange="readImageToField(this,'heroBackgroundAdmin')">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 16px">
        <button class="btn secondary" onclick="setPresetImage('images/hero.svg','heroBackgroundAdmin')">Hero</button>
        <button class="btn secondary" onclick="setPresetImage('images/burger.svg','heroBackgroundAdmin')">بركر</button>
        <button class="btn secondary" onclick="setPresetImage('images/pizza.svg','heroBackgroundAdmin')">بيتزا</button>
        <button class="btn secondary" onclick="setPresetImage('images/grill.svg','heroBackgroundAdmin')">مشاوي</button>
        <button class="btn secondary" onclick="setPresetImage('images/drinks.svg','heroBackgroundAdmin')">مشروبات</button>
      </div>

      <div class="row">
        <div>${colorInput('themePrimary','اللون الرئيسي',s.theme.primaryColor||'#ff9800')}</div>
        <div>${colorInput('themeDark','لون الزر الثاني',s.theme.primaryDark||'#d97706')}</div>
      </div>
      <div class="row">
        <div>${colorInput('themeBg','لون الخلفية',s.theme.backgroundColor||'#05070b')}</div>
        <div>${colorInput('themePanel','لون الكروت/اللوحات',s.theme.panelColor||'#101722')}</div>
      </div>
      <div class="row"><div>${colorInput('themeText','لون النص',s.theme.textColor||'#f8fafc')}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
        <button class="btn secondary" onclick="setPresetTheme('#ff9800','#d97706','#05070b','#101722','#f8fafc')">ثيم برتقالي</button>
        <button class="btn secondary" onclick="setPresetTheme('#22c55e','#15803d','#03140b','#0b1b12','#f8fafc')">ثيم أخضر</button>
        <button class="btn secondary" onclick="setPresetTheme('#38bdf8','#075985','#06111f','#0d1b2d','#f8fafc')">ثيم أزرق</button>
        <button class="btn secondary" onclick="setPresetTheme('#ef4444','#991b1b','#130607','#1f1010','#f8fafc')">ثيم أحمر</button>
      </div>
      <div id="appearancePreview"></div>
      <button class="btn" onclick="saveAppearance()">💾 حفظ الصور والثيم</button>
    </div>`;
  renderAppearancePreview();
}
async function saveAppearance(){
  const s=adminData.site; s.theme=s.theme||{};
  s.heroImage=$('heroImageAdmin').value || 'images/hero.svg';
  s.heroBackground=$('heroBackgroundAdmin').value || s.heroImage;
  s.theme.primaryColor=$('themePrimary').value;
  s.theme.primaryDark=$('themeDark').value;
  s.theme.backgroundColor=$('themeBg').value;
  s.theme.panelColor=$('themePanel').value;
  s.theme.textColor=$('themeText').value;
  await saveAdminData();
}

function renderSettings(){
  const s = adminData.site;
  $('adminContent').innerHTML = `
    <div class="panel"><h2>إعدادات الموقع</h2>
      <label>اسم المطعم عربي</label><input class="admin-input" id="restaurantName" value="${escapeHtml(s.restaurantName||'')}">
      <label>اسم المطعم إنكليزي</label><input class="admin-input" id="restaurantNameEn" value="${escapeHtml(s.en?.restaurantName||'')}">
      <label>الشعار/الوصف عربي</label><input class="admin-input" id="tagline" value="${escapeHtml(s.tagline||'')}">
      <label>الشعار/الوصف إنكليزي</label><input class="admin-input" id="taglineEn" value="${escapeHtml(s.en?.tagline||'')}">
      <label>رقم واتساب الطلبات — بدون + وبدون صفر</label><input class="admin-input" id="orderWhatsapp" value="${escapeHtml(s.orderWhatsapp||'')}">
      <label>رقم واتساب التقييم — بدون + وبدون صفر</label><input class="admin-input" id="feedbackWhatsapp" value="${escapeHtml(s.feedbackWhatsapp||'')}">
      <label>العنوان</label><input class="admin-input" id="address" value="${escapeHtml(s.address||'')}">
      <label>رابط الخريطة</label><input class="admin-input" id="mapUrl" value="${escapeHtml(s.mapUrl||'')}">
      <label>صورة الواجهة</label><input class="admin-input" id="heroImage" value="${escapeHtml(s.heroImage||'images/hero.svg')}">
      <div class="panel" style="background:#0b111b;margin:12px 0">
        <h3>🚚 مناطق التوصيل</h3>
        <p class="muted">هذه المناطق تظهر في صفحة الطلب، وعند اختيار الزبون للمنطقة ينضاف مبلغ التوصيل للفاتورة والواتساب.</p>
        <div id="deliveryAreasBox">${renderDeliveryAreasEditor()}</div>
        <button class="btn secondary" type="button" onclick="addDeliveryArea()">+ إضافة منطقة</button>
      </div>
      <div class="panel" style="background:#0b111b;margin:12px 0">
        <h3>⭐ التحكم بالتقييم</h3>
        <label>خيارات التقييم — افصل بينها بفاصلة</label><input class="admin-input" id="feedbackOptions" value="${escapeHtml((s.feedbackOptions||['رديء','متوسط','جيد','جيد جداً','ممتاز']).join(','))}">
        <p class="muted">مثال: رديء,متوسط,جيد جداً,ممتاز — تستطيع تبديلها بأي كلمات تريدها.</p>
        <h4>أقسام التقييم التي تظهر للزبون</h4>
        <div>${renderFeedbackSectionEditor()}</div>
        <button class="btn secondary" type="button" onclick="addFeedbackSection()">+ إضافة نوع تقييم</button>
      </div>
      <label>نبذة عن المطعم</label><textarea class="admin-input" id="aboutText" rows="5">${escapeHtml(s.aboutText||'')}</textarea>
      <button class="btn" onclick="saveSettings()">💾 حفظ الإعدادات</button>
    </div>`;
}
async function saveSettings(){
  const s=adminData.site; s.en=s.en||{};
  s.restaurantName=$('restaurantName').value; s.en.restaurantName=$('restaurantNameEn').value;
  s.tagline=$('tagline').value; s.en.tagline=$('taglineEn').value;
  s.orderWhatsapp=cleanNumber($('orderWhatsapp').value); s.feedbackWhatsapp=cleanNumber($('feedbackWhatsapp').value);
  s.address=$('address').value; s.mapUrl=$('mapUrl').value; s.heroImage=$('heroImage').value; s.aboutText=$('aboutText').value;
  s.feedbackOptions = $('feedbackOptions').value.split(',').map(x=>x.trim()).filter(Boolean);
  syncDeliveryAreasFromDom();
  s.deliveryAreas = adminData.site.deliveryAreas;
  s.feedbackSections = (s.feedbackSections || []).map((x,i)=>({
    id: x.id || uid('rate_'), icon: x.icon || '⭐', name: x.name || ('تقييم '+(i+1)), nameEn: x.nameEn || ('Rating '+(i+1))
  }));
  await saveAdminData();
}

function renderMenu(){
  adminData.categories = adminData.categories || [];
  $('adminContent').innerHTML = `
    <div class="panel menu-admin-head">
      <h2>🍽️ المنيو على شكل أقسام</h2>
      <p class="muted">افتح كل قسم وعدّل المواد والصور والأسعار. الصور تظهر مباشرة في المنيو بالموقع.</p>
      <button class="btn" onclick="addCategory()">+ إضافة قسم</button>
      <button class="btn secondary" onclick="saveAdminData()">💾 حفظ المنيو</button>
    </div>
    <div class="menu-sections-admin">
    ${adminData.categories.map((c,ci)=>`
      <details class="panel menu-section-admin" ${ci===0?'open':''}>
        <summary>
          <b>${escapeHtml(c.name||'قسم بدون اسم')}</b>
          <span>${(c.items||[]).length} مادة</span>
        </summary>
        <div class="row">
          <input class="admin-input" placeholder="اسم القسم عربي" value="${escapeHtml(c.name||'')}" onchange="adminData.categories[${ci}].name=this.value">
          <input class="admin-input" placeholder="اسم القسم إنكليزي" value="${escapeHtml(c.nameEn||'')}" onchange="adminData.categories[${ci}].nameEn=this.value">
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">
          <button class="btn secondary" onclick="addItem(${ci})">+ إضافة مادة داخل هذا القسم</button>
          <button class="btn danger" onclick="deleteCategory(${ci})">حذف القسم</button>
        </div>
        ${(c.items||[]).map((it,ii)=>`
          <div class="item-edit menu-item-admin">
            <img src="${escapeHtml(it.image||'images/food.svg')}" loading="lazy" onerror="this.src='images/food.svg'">
            <div>
              <input class="admin-input" placeholder="الاسم عربي" value="${escapeHtml(it.name||'')}" onchange="adminData.categories[${ci}].items[${ii}].name=this.value">
              <input class="admin-input" placeholder="الاسم إنكليزي" value="${escapeHtml(it.nameEn||'')}" onchange="adminData.categories[${ci}].items[${ii}].nameEn=this.value">
              <input class="admin-input" placeholder="الوصف" value="${escapeHtml(it.desc||'')}" onchange="adminData.categories[${ci}].items[${ii}].desc=this.value">
              <input class="admin-input" type="number" placeholder="السعر" value="${escapeHtml(it.price||0)}" onchange="adminData.categories[${ci}].items[${ii}].price=Number(this.value||0)">
              <label>صورة المادة في المنيو</label>
              <input class="admin-input" placeholder="رابط الصورة أو Data URL" value="${escapeHtml(it.image||'')}" onchange="adminData.categories[${ci}].items[${ii}].image=this.value; renderMenu();">
              ${renderImageChoices(ci,ii)}
            </div>
            <div><button class="btn danger" onclick="deleteItem(${ci},${ii})">حذف المادة</button></div>
          </div>`).join('')}
      </details>`).join('')}
    </div>
    <button class="btn" onclick="saveAdminData()">💾 حفظ المنيو</button>`;
}
function addCategory(){ adminData.categories.push({id:uid('cat_'),name:'صنف جديد',nameEn:'New Category',items:[]}); renderMenu(); }
function deleteCategory(i){ if(confirm('حذف الصنف؟')){ adminData.categories.splice(i,1); renderMenu(); } }
function addItem(ci){ adminData.categories[ci].items = adminData.categories[ci].items || []; adminData.categories[ci].items.push({id:uid('item_'),name:'مادة جديدة',nameEn:'New Item',desc:'',descEn:'',price:0,image:'images/hero.svg'}); renderMenu(); }
function deleteItem(ci,ii){ if(confirm('حذف المادة؟')){ adminData.categories[ci].items.splice(ii,1); renderMenu(); } }

function renderHistoryAdmin(){
  adminData.site.history = adminData.site.history || [];
  $('adminContent').innerHTML = `<div class="panel"><h2>نبذة</h2><button class="btn" onclick="addHistory()">+ إضافة بطاقة</button></div>
    ${adminData.site.history.map((h,i)=>`<div class="panel">
      <input class="admin-input" placeholder="العنوان" value="${escapeHtml(h.title||'')}" onchange="adminData.site.history[${i}].title=this.value">
      <textarea class="admin-input" rows="3" placeholder="التفاصيل" onchange="adminData.site.history[${i}].details=this.value">${escapeHtml(h.details||'')}</textarea>
      <input class="admin-input" placeholder="الصورة" value="${escapeHtml(h.image||'images/hero.svg')}" onchange="adminData.site.history[${i}].image=this.value">
      <input class="admin-input" type="file" accept="image/*" onchange="readHistoryImageToData(this,${i})">
      <button class="btn danger" onclick="deleteHistory(${i})">حذف</button>
    </div>`).join('')}
    <button class="btn" onclick="saveAdminData()">💾 حفظ التاريخ</button>`;
}
function addHistory(){ adminData.site.history.push({id:uid('h_'),title:'عنوان جديد',details:'تفاصيل',image:'images/hero.svg'}); renderHistoryAdmin(); }
function deleteHistory(i){ adminData.site.history.splice(i,1); renderHistoryAdmin(); }


function normalizeOrderDate(dateValue){
  const raw = String(dateValue || '').trim();
  if(!raw) return '';

  let m = raw.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if(m) return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;

  m = raw.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if(m) return `${m[3]}-${String(m[1]).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`;

  const d = new Date(raw);
  if(!isNaN(d.getTime())){
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  return raw;
}

function todayKey(){
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function renderOrders(list){
  ordersCache = (ordersCache||[]).map((o,i)=>({...o,__orderIndex:i}));
  const shownOrders = Array.isArray(list) ? list : ordersCache;
  const selectedDate = $('orderDateFilter') ? $('orderDateFilter').value : '';

  const todayOrders = ordersCache.filter(o => normalizeOrderDate(o.date) === todayKey());
  const todayAmount = todayOrders.reduce((s,o)=>s+Number(o.grandTotal||o.total||0),0);
  const shownAmount = shownOrders.reduce((s,o)=>s+Number(o.grandTotal||o.total||0),0);

  $('adminContent').innerHTML = `
    <div class="panel">
      <h2>الطلبات</h2>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:15px;align-items:center">
        <input type="date" id="orderDateFilter" class="admin-input" style="max-width:220px" value="${escapeHtml(selectedDate||'')}">
        <button class="btn secondary" onclick="filterOrdersByDate()">فلترة</button>
        <button class="btn secondary" onclick="renderOrders()">كل الطلبات</button>
      </div>

      ${shownOrders.length ? `
      <table class="table">
        <tr>
          <th>التاريخ</th>
          <th>الزبون</th>
          <th>الهاتف</th>
          <th>المجموع</th>
        </tr>
        ${shownOrders.map((o,i)=>`
          <tr onclick="showOrderDetailsById('${escapeHtml(o.__orderIndex)}')" style="cursor:pointer">
            <td>${escapeHtml(o.date||'')}</td>
            <td>${escapeHtml(o.name||'')}</td>
            <td>${escapeHtml(o.phone||'')}</td>
            <td>${money(o.grandTotal||o.total||0)}</td>
          </tr>
        `).join('')}
      </table>` : '<p class="muted">لا توجد طلبات بهذا التاريخ</p>'}

      <div class="panel" style="margin-top:20px;background:#0b111b">
        <h3>📊 مجموع الظاهر حالياً</h3>
        <p><b>عدد الطلبات:</b> ${shownOrders.length}</p>
        <p><b>مجموع المبلغ:</b> ${money(shownAmount)}</p>
      </div>

      <div class="panel" style="margin-top:15px;background:#0b111b">
        <h3>📅 إحصائيات اليوم</h3>
        <p><b>عدد طلبات اليوم:</b> ${todayOrders.length}</p>
        <p><b>مبلغ اليوم:</b> ${money(todayAmount)}</p>
      </div>

      <div class="panel" style="margin-top:15px;background:#0b111b">
        <h3>🚚 مناطق التوصيل</h3>
        <p class="muted">أضف المناطق وأسعار التوصيل هنا. هذه القائمة تظهر للزبون في صفحة الطلب، واختيار المنطقة إجباري.</p>
        <div id="deliveryAreasBox">${renderDeliveryAreasEditor()}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
          <button class="btn secondary" type="button" onclick="addDeliveryArea()">+ إضافة منطقة</button>
          <button class="btn" type="button" onclick="saveDeliveryAreasOnly()">💾 حفظ مناطق التوصيل</button>
        </div>
      </div>
    </div>

    <div id="orderModal" style="display:none;position:fixed;inset:0;background:#0009;z-index:9999;padding:20px">
      <div style="max-width:760px;margin:auto;background:#101722;border-radius:18px;padding:20px;border:1px solid #334155;max-height:90vh;overflow:auto">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h2>تفاصيل الطلب</h2>
          <button class="btn danger" onclick="closeOrderDetails()">إغلاق</button>
        </div>
        <div id="orderModalContent"></div>
      </div>
    </div>
  `;
}

function filterOrdersByDate(){
  const val = $('orderDateFilter') ? $('orderDateFilter').value : '';
  if(!val) return renderOrders();

  const filtered = ordersCache
    .map((o,i)=>({...o,__orderIndex:i}))
    .filter(o => normalizeOrderDate(o.date) === val);

  renderOrders(filtered);
  if($('orderDateFilter')) $('orderDateFilter').value = val;
}

function showOrderDetailsById(index){
  const o = ordersCache[Number(index)];
  if(!o) return;

  const itemsRows = (o.items||[]).map(it=>`
    <tr>
      <td>${escapeHtml(it.name||it.nameEn||'-')}</td>
      <td>${it.qty||0}</td>
      <td>${money(it.price||0)}</td>
      <td>${money((Number(it.price||0))*(Number(it.qty||0)))}</td>
    </tr>
  `).join('');

  $('orderModalContent').innerHTML = `
    <div class="panel">
      <h3>👤 معلومات الزبون</h3>
      <p><b>الاسم:</b> ${escapeHtml(o.name||'-')}</p>
      <p><b>الهاتف:</b> ${escapeHtml(o.phone||'-')}</p>
      <p><b>منطقة التوصيل:</b> ${escapeHtml(o.deliveryArea ? ((o.deliveryArea.name||'') + (o.deliveryFee ? ' - ' + money(o.deliveryFee) : '')) : '-')}</p>
      <p><b>ملاحظات:</b> ${escapeHtml(o.notes||'-')}</p>
      <p><b>التاريخ:</b> ${escapeHtml(o.date||'-')}</p>
    </div>

    <div class="panel">
      <h3>🍽️ تفاصيل الطلب</h3>
      <table class="table">
        <tr>
          <th>المادة</th>
          <th>الكمية</th>
          <th>السعر</th>
          <th>المجموع</th>
        </tr>
        ${itemsRows || '<tr><td colspan="4">لا توجد تفاصيل مواد</td></tr>'}
      </table>

      <div style="margin-top:15px;font-size:18px;font-weight:bold;color:#ff9800;line-height:1.9">
        <div>مجموع الطلبات: ${money(o.itemsTotal || (Number(o.total||0) - Number(o.deliveryFee||0)))}</div>
        <div>مبلغ التوصيل: ${money(o.deliveryFee||0)}</div>
        <div style="font-size:22px">المجموع النهائي: ${money(o.grandTotal||o.total||0)}</div>
      </div>
    </div>
  `;

  $('orderModal').style.display = 'block';
}

function closeOrderDetails(){
  $('orderModal').style.display = 'none';
}


function renderFeedbackList(){
  $('adminContent').innerHTML = `<div class="panel"><h2>التقييمات</h2>${feedbackCache.length?`<table class="table"><tr><th>نبذة</th><th>الاسم</th><th>الهاتف</th><th>التقييم</th><th>التعليق</th></tr>${feedbackCache.map(f=>{ const rs=f.ratings?Object.entries(f.ratings).map(([k,v])=>k+': '+v).join(' / '):[f.food,f.service,f.captain,f.vibe].filter(Boolean).join(' / '); return `<tr><td>${escapeHtml(f.date||'')}</td><td>${escapeHtml(f.name||'')}</td><td>${escapeHtml(f.phone||'')}</td><td>${escapeHtml(rs||'')}</td><td>${escapeHtml(f.comment||'')}</td></tr>`}).join('')}</table>`:'<p class="muted">لا توجد تقييمات حالياً</p>'}</div>`;
}

async function initAdmin(){
  // يطلب كلمة المرور دائماً عند فتح صفحة لوحة التحكم.
  // لا يتم حفظ حالة الدخول في المتصفح حتى لا تبقى اللوحة مفتوحة.
  if(!ADMIN_SESSION_OK){
    if(window.showFirebaseStatus) window.showFirebaseStatus();
    return renderLogin();
  }
  await loadAdminData();
  try{ ordersCache = JSON.parse(localStorage.getItem('hassoun_orders')||'[]'); }catch(e){}
  try{ feedbackCache = JSON.parse(localStorage.getItem('hassoun_feedback')||'[]'); }catch(e){}
  renderAdmin();
  if(window.listenOrdersOnline) window.listenOrdersOnline(list=>{ ordersCache=list; if($('adminContent')) renderDashboard(); });
  if(window.listenFeedbackOnline) window.listenFeedbackOnline(list=>{ feedbackCache=list; });
}

document.addEventListener('DOMContentLoaded', initAdmin);
