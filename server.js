const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 5000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

const root = __dirname;
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon'
};

function send(res, status, data, type='application/json; charset=utf-8'){
  res.writeHead(status, {'Content-Type': type, 'Cache-Control': 'no-store'});
  res.end(typeof data === 'string' ? data : JSON.stringify(data));
}
function readJson(req){
  return new Promise((resolve, reject)=>{
    let body='';
    req.on('data', chunk=>{ body += chunk; if(body.length > 120000) reject(new Error('الرسالة كبيرة جداً')); });
    req.on('end', ()=>{ try{ resolve(body ? JSON.parse(body) : {}); } catch(e){ reject(new Error('JSON غير صحيح')); } });
    req.on('error', reject);
  });
}
function buildMenuText(siteData){
  const cats = Array.isArray(siteData?.categories) ? siteData.categories : [];
  return cats.map(c=>{
    const items = (c.items||[]).map(i=>`- ${i.name || ''}${i.nameEn ? ' / '+i.nameEn : ''}: السعر ${i.price || 0} ${siteData?.site?.currency || 'د.ع'}${i.desc ? ' — '+i.desc : ''}`).join('\n');
    return `الصنف: ${c.name || c.nameEn || ''}\n${items}`;
  }).join('\n\n').slice(0, 12000);
}
async function askOpenAI({messages, maxOutputTokens=700}){
  if(!OPENAI_API_KEY){
    return { ok:false, reply:'مساعد الحسون غير مربوط حالياً. شغّل السيرفر مع OPENAI_API_KEY حتى أجاوبك بذكاء كامل.' };
  }
  const response = await fetch('https://api.openai.com/v1/responses', {
    method:'POST',
    headers:{ 'Authorization': `Bearer ${OPENAI_API_KEY}`, 'Content-Type':'application/json' },
    body: JSON.stringify({ model: OPENAI_MODEL, input: messages, max_output_tokens: maxOutputTokens })
  });
  const data = await response.json();
  if(!response.ok){
    console.error('OpenAI error:', data);
    return { ok:false, reply:'صار خطأ بربط الذكاء الاصطناعي. تأكد من المفتاح والرصيد.' };
  }
  const text = data.output_text || (data.output||[]).flatMap(o=>o.content||[]).map(c=>c.text||'').join('\n').trim();
  return { ok:true, reply: text || 'لم يصل رد واضح، حاول مرة ثانية.' };
}
async function handleChat(req, res, isAdmin=false){
  try{
    const body = await readJson(req);
    const message = String(body.message || '').trim().slice(0, 2000);
    const siteData = body.siteData || {};
    if(!message) return send(res, 400, {reply:'اكتب السؤال أولاً.'});
    const menuText = buildMenuText(siteData);
    const system = isAdmin ?
`أنت مساعد الحسون داخل لوحة التحكم. ساعد صاحب المطعم بكتابة أوصاف أكلات، عروض، منشورات، ورسائل واتساب. اكتب عربي عراقي/فصيح بسيط، احترافي، قصير، بدون مبالغة، ولا تخترع أسعاراً غير موجودة.` :
`أنت مساعد الحسون، مساعد ذكي لسلسلة مطاعم الحسون. جاوب الزبائن بلطف وبالعربية غالباً. اعتمد على المنيو والمعلومات المرسلة. ساعدهم باختيار الأكل، اشرح الأسعار، واقترح وجبات. لا تؤكد توفر شيء غير موجود بالمنيو. إذا أراد الزبون الطلب، وجّهه لاختيار الأكلات والكمية وكتابة العنوان ثم إرسال الطلب عبر واتساب من الموقع.`;
    const info = `معلومات المطعم:\nالاسم: ${siteData?.site?.restaurantName || 'سلسلة مطاعم الحسون'}\nالعنوان: ${siteData?.site?.address || '-'}\nالعملة: ${siteData?.site?.currency || 'د.ع'}\n\nالمنيو:\n${menuText || 'لا يوجد منيو مرسل.'}`;
    const result = await askOpenAI({ messages:[
      {role:'system', content: system},
      {role:'system', content: info},
      ...(Array.isArray(body.history) ? body.history.slice(-8).map(m=>({role:m.role==='assistant'?'assistant':'user', content:String(m.content||'').slice(0,1000)})) : []),
      {role:'user', content: message}
    ], maxOutputTokens: isAdmin ? 900 : 650 });
    send(res, 200, result);
  }catch(e){ console.error(e); send(res, 500, {reply:'صار خطأ بالسيرفر.'}); }
}
function serveStatic(req, res){
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if(urlPath === '/') urlPath = '/index.html';
  const filePath = path.normalize(path.join(root, urlPath));
  if(!filePath.startsWith(root)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(filePath, (err, data)=>{
    if(err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {'Content-Type': mimeTypes[ext] || 'application/octet-stream'});
    res.end(data);
  });
}
const server = http.createServer((req,res)=>{
  if(req.method === 'POST' && req.url.startsWith('/api/chat')) return handleChat(req,res,false);
  if(req.method === 'POST' && req.url.startsWith('/api/admin-ai')) return handleChat(req,res,true);
  if(req.method === 'GET' && req.url.startsWith('/api/health')) return send(res,200,{ok:true, ai:!!OPENAI_API_KEY, model:OPENAI_MODEL});
  if(req.method === 'GET') return serveStatic(req,res);
  send(res,405,{error:'Method not allowed'});
});
server.listen(PORT, ()=>console.log(`✅ Hassoun server running: http://localhost:${PORT}`));
