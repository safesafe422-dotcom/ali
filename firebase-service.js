(function(){
  window.HAS_FIREBASE = false;
  window.FIREBASE_ERROR = "";
  window.db = null;
  window.SETTINGS_SOURCE = "default";
  const DATA_KEY = "hassoun_complete_data_cache_v3";

  function validConfig(cfg){
    return cfg && cfg.apiKey && !String(cfg.apiKey).includes("PUT_YOUR") && !String(cfg.apiKey).includes("ضع_") &&
           cfg.projectId && !String(cfg.projectId).includes("PUT_YOUR") && !String(cfg.projectId).includes("ضع_") &&
           cfg.appId && !String(cfg.appId).includes("PUT_YOUR") && !String(cfg.appId).includes("ضع_");
  }

  function setError(msg){ window.FIREBASE_ERROR = msg; console.error(msg); }

  try{
    if(!window.firebase){
      setError("مكتبة Firebase لم يتم تحميلها. تأكد أن الجهاز متصل بالإنترنت وأن روابط Firebase غير محجوبة.");
    } else if(!validConfig(window.FIREBASE_CONFIG || window.firebaseConfig)){
      setError("firebase-config.js ما زال فارغاً أو غير صحيح. يجب وضع بيانات مشروع Firebase الحقيقية.");
    } else {
      if(!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG || window.firebaseConfig);
      window.db = firebase.firestore();
      window.HAS_FIREBASE = true;
      console.log("Firebase connected", (window.FIREBASE_CONFIG || window.firebaseConfig).projectId);
    }
  }catch(e){ setError("خطأ تشغيل Firebase: " + (e.message || e)); }

  window.firebaseStatusText = function(){
    return window.HAS_FIREBASE
      ? "✅ Firebase متصل — الحفظ والقراءة من السحابة لكل المتصفحات"
      : "❌ Firebase غير متصل — " + (window.FIREBASE_ERROR || "راجع firebase-config.js");
  };

  window.showFirebaseStatus = function(){
    const el = document.getElementById("firebaseStatus") || document.getElementById("cloudStatus");
    if(el){
      el.textContent = firebaseStatusText() + " | مصدر الإعدادات: " + (window.SETTINGS_SOURCE || "default");
      el.style.padding = "10px"; el.style.borderRadius = "12px"; el.style.margin = "10px 0";
      el.style.background = window.HAS_FIREBASE ? "#052e16" : "#450a0a";
      el.style.color = "#fff";
    }
  };


  window.loadSiteDataFast = function(defaultData){
    const base = defaultData || window.RESTAURANT_DATA;
    try{
      const cached = JSON.parse(localStorage.getItem(DATA_KEY) || "null");
      if(cached && cached.site) return cached;
    }catch(e){}
    return base;
  };

  function mergeSafeData(defaultData, remoteData){
    const def = defaultData || window.RESTAURANT_DATA || {};
    const remote = remoteData || {};
    const merged = Object.assign({}, def, remote);
    merged.site = Object.assign({}, def.site || {}, remote.site || {});
    merged.site.feedbackOptions = (Array.isArray(merged.site.feedbackOptions) && merged.site.feedbackOptions.length)
      ? merged.site.feedbackOptions
      : (((def.site||{}).feedbackOptions) || ['رديء','متوسط','جيد','جيد جداً','ممتاز']);
    merged.site.feedbackSections = (Array.isArray(merged.site.feedbackSections) && merged.site.feedbackSections.length)
      ? merged.site.feedbackSections
      : (((def.site||{}).feedbackSections) || [
        {id:'food', icon:'🍴', name:'الطعام', nameEn:'Food'},
        {id:'service', icon:'🛎️', name:'الخدمة', nameEn:'Service'},
        {id:'captain', icon:'👨‍🍳', name:'الكابتن', nameEn:'Captain'},
        {id:'vibe', icon:'🙂', name:'الأجواء', nameEn:'Atmosphere'}
      ]);
    const defItems = ((def.categories)||[]).reduce((s,c)=>s+((c.items||[]).length),0);
    const remItems = ((remote.categories)||[]).reduce((s,c)=>s+((c.items||[]).length),0);
    if(!Array.isArray(remote.categories) || remItems < 1) merged.categories = def.categories || [];
    return merged;
  };

  // قراءة الإعدادات: إذا Firebase متصل فالقراءة تكون من Firestore فقط.
  // لا نستعمل localStorage كمصدر للإعدادات حتى لا يختلف متصفح عن آخر.
  window.loadSiteDataOnline = async function(defaultData){
    let data = defaultData || window.RESTAURANT_DATA;
    window.SETTINGS_SOURCE = "default";

    if(!window.HAS_FIREBASE){
      showFirebaseStatus();
      return data;
    }

    try{
      const ref = window.db.collection("settings").doc("main");
      const doc = await ref.get({source:"server"}).catch(()=>ref.get());
      if(doc.exists){
        const remoteData = doc.data() || {};
        const defaultItems = ((defaultData && defaultData.categories) || []).reduce((s,c)=>s+((c.items||[]).length),0);
        const remoteItems = ((remoteData && remoteData.categories) || []).reduce((s,c)=>s+((c.items||[]).length),0);
        const remoteVersion = Number((remoteData.site && remoteData.site.menuVersion) || 0);
        const defaultVersion = Number((defaultData.site && defaultData.site.menuVersion) || 0);
        // إذا كان منيو Firebase قديم أو ناقص، نأخذ منيو data.js الجديد ونحافظ على الاسم والأرقام والثيم.
        if(!Array.isArray(remoteData.categories) || remoteData.categories.length===0 || remoteItems < 1){
          data = Object.assign({}, defaultData || {}, remoteData || {});
          data.site = Object.assign({}, (defaultData||{}).site || {}, remoteData.site || {});
          data.categories = (defaultData && defaultData.categories) ? defaultData.categories : [];
          try{ await ref.set(data, {merge:false}); }catch(e){}
          window.SETTINGS_SOURCE = "firebase/settings/main - تم إنشاء المنيو الافتراضي";
        }else{
          data = mergeSafeData(defaultData, remoteData);
          data.categories = remoteData.categories || data.categories || [];
          window.SETTINGS_SOURCE = "firebase/settings/main";
        }
        try{ localStorage.setItem(DATA_KEY, JSON.stringify(data)); }catch(e){}
      }else{
        // أول تشغيل: نرفع data.js إلى Firestore حتى تصبح النسخة واحدة لكل الأجهزة.
        await ref.set(data, {merge:false});
        window.SETTINGS_SOURCE = "firebase/settings/main - تم الإنشاء الآن";
        try{ localStorage.setItem(DATA_KEY, JSON.stringify(data)); }catch(e){}
      }
    }catch(e){
      setError("فشل قراءة settings من Firebase: " + (e.message || e) + " — تأكد من نشر قواعد firestore.rules.txt ومن صحة projectId");
      window.SETTINGS_SOURCE = "default بسبب خطأ Firebase";
    }
    showFirebaseStatus();
    return data;
  };

  // حفظ الإعدادات: ممنوع الحفظ المحلي كبديل، حتى لا يخدعنا متصفح واحد.
  window.saveSiteDataOnline = async function(data){
    if(!window.HAS_FIREBASE){
      showFirebaseStatus();
      throw new Error(window.FIREBASE_ERROR || "Firebase غير متصل، لذلك لن أحفظ محلياً حتى لا تظهر الإعدادات بمتصفح واحد فقط.");
    }
    try{
      await window.db.collection("settings").doc("main").set(data, {merge:false});
      try{ localStorage.setItem(DATA_KEY, JSON.stringify(data)); }catch(e){}
      window.SETTINGS_SOURCE = "firebase/settings/main - آخر حفظ ناجح";
      showFirebaseStatus();
      return true;
    }catch(e){
      setError("فشل حفظ settings في Firebase: " + (e.message || e) + " — انشر قواعد firestore.rules.txt");
      showFirebaseStatus();
      throw e;
    }
  };

  window.listenSettingsOnline = function(callback){
    if(!window.HAS_FIREBASE) return null;
    return window.db.collection("settings").doc("main").onSnapshot(
      doc=>{ if(doc.exists){ window.SETTINGS_SOURCE="firebase/live"; callback(doc.data()); showFirebaseStatus(); }},
      e=>{ setError("فشل التحديث المباشر للإعدادات: "+e.message); showFirebaseStatus(); }
    );
  };

  window.testFirebaseWrite = async function(){
    if(!window.HAS_FIREBASE) throw new Error(window.FIREBASE_ERROR || "Firebase غير متصل");
    const ref = window.db.collection("settings").doc("connection_test");
    await ref.set({ok:true, time: firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
    const snap = await ref.get({source:"server"}).catch(()=>ref.get());
    return snap.exists;
  };

  window.saveOrderOnline = async function(order){
    if(!window.HAS_FIREBASE) return false;
    await window.db.collection("orders").add({...order, createdAt: firebase.firestore.FieldValue.serverTimestamp()});
    return true;
  };
  window.saveFeedbackOnline = async function(feedback){
    if(!window.HAS_FIREBASE) return false;
    await window.db.collection("feedback").add({...feedback, createdAt: firebase.firestore.FieldValue.serverTimestamp()});
    return true;
  };
  window.listenOrdersOnline = function(callback){
    if(!window.HAS_FIREBASE) return null;
    return window.db.collection("orders").orderBy("createdAt","desc").onSnapshot(
      s=>callback(s.docs.map(doc=>({id:doc.id,...doc.data()}))),
      e=>{setError("فشل قراءة الطلبات: "+e.message); showFirebaseStatus();}
    );
  };
  window.listenFeedbackOnline = function(callback){
    if(!window.HAS_FIREBASE) return null;
    return window.db.collection("feedback").orderBy("createdAt","desc").onSnapshot(
      s=>callback(s.docs.map(doc=>({id:doc.id,...doc.data()}))),
      e=>{setError("فشل قراءة التقييمات: "+e.message); showFirebaseStatus();}
    );
  };
  window.deleteAllOrdersOnline = async function(){
    if(!window.HAS_FIREBASE) return false;
    const snap=await window.db.collection("orders").get(); const batch=window.db.batch(); snap.forEach(doc=>batch.delete(doc.ref)); await batch.commit(); return true;
  };
  window.deleteAllFeedbackOnline = async function(){
    if(!window.HAS_FIREBASE) return false;
    const snap=await window.db.collection("feedback").get(); const batch=window.db.batch(); snap.forEach(doc=>batch.delete(doc.ref)); await batch.commit(); return true;
  };
})();
