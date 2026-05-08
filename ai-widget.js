(function(){
  let aiHistory=[];
  const fallback = (q)=>{
    const d = window.RESTAURANT_DATA || window.data || {};
    const text = String(q||'').toLowerCase();
    const items = (d.categories||[]).flatMap(c=>(c.items||[]).map(i=>({...i, cat:c.name})));
    const found = items.filter(i=> text.includes(String(i.name||'').toLowerCase()) || text.includes(String(i.nameEn||'').toLowerCase())).slice(0,5);
    if(found.length) return 'حسب المنيو عندنا: '+found.map(i=>`${i.name} بسعر ${Number(i.price||0).toLocaleString('en-US')} ${d.site?.currency||'د.ع'}`).join('، ')+'\nتقدر تضيفها للسلة وتكمل الطلب عبر واتساب.';
    if(text.includes('منيو')||text.includes('اكل')||text.includes('أكل')||text.includes('menu')) return 'أهلاً بك، أقدر أساعدك بالمنيو والطلبات. افتح صفحة الطلب وشوف الأصناف، أو اسألني عن أكلة معينة.';
    return 'أهلاً بك، أنا مساعد الحسون. حتى أجاوبك بذكاء كامل يجب تشغيل السيرفر مع مفتاح OpenAI. حالياً أستطيع مساعدتك بشكل بسيط بالمنيو والطلب.';
  };
  function siteData(){ return window.data || window.RESTAURANT_DATA || {}; }
  async function askAI(message){
    try{
      const r = await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message, history:aiHistory, siteData:siteData()})});
      const j = await r.json();
      return j.reply || fallback(message);
    }catch(e){ return fallback(message); }
  }
  function addMsg(role, text){
    const box=document.getElementById('hassounAiMessages'); if(!box) return;
    const div=document.createElement('div'); div.className='ai-msg '+role; div.textContent=text; box.appendChild(div); box.scrollTop=box.scrollHeight;
  }
  async function send(){
    const input=document.getElementById('hassounAiInput'); if(!input) return;
    const msg=input.value.trim(); if(!msg) return;
    input.value=''; addMsg('user', msg); aiHistory.push({role:'user',content:msg});
    addMsg('bot loading','جاري التفكير...');
    const reply=await askAI(msg);
    const loading=document.querySelector('.ai-msg.loading'); if(loading) loading.remove();
    addMsg('bot', reply); aiHistory.push({role:'assistant',content:reply});
  }
  window.hassounAiSend=send;
  window.hassounAiToggle=function(){ document.body.classList.toggle('ai-open'); };
  document.addEventListener('DOMContentLoaded', function(){
    if(document.getElementById('hassounAiWidget')) return;
    const wrap=document.createElement('div'); wrap.id='hassounAiWidget'; wrap.innerHTML=`
      <button class="ai-float" aria-label="مساعد الحسون" title="مساعد الحسون" onclick="hassounAiToggle()">🤖</button>
      <section class="ai-panel">
        <div class="ai-head"><b>🤖 مساعد الحسون</b><button onclick="hassounAiToggle()">×</button></div>
        <div id="hassounAiMessages" class="ai-messages"><div class="ai-msg bot">أهلاً وسهلاً 🌹 أنا مساعد الحسون، اسألني عن المنيو، الأسعار، أو الترشيحات.</div></div>
        <div class="ai-quick"><button onclick="document.getElementById('hassounAiInput').value='رشحلي أكلة';hassounAiSend()">رشحلي أكلة</button><button onclick="document.getElementById('hassounAiInput').value='شنو عندكم منيو؟';hassounAiSend()">المنيو</button><button onclick="document.getElementById('hassounAiInput').value='شلون أطلب؟';hassounAiSend()">شلون أطلب؟</button></div>
        <div class="ai-input"><input id="hassounAiInput" placeholder="اكتب سؤالك هنا..." onkeydown="if(event.key==='Enter')hassounAiSend()"><button onclick="hassounAiSend()">إرسال</button></div>
      </section>`;
    document.body.appendChild(wrap);
  });
})();
