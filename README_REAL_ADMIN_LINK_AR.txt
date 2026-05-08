تم إصلاح الربط حسب المسارات الحقيقية في المشروع:
- الثيم يقرأ من site.theme ويطبق CSS variables الأصلية: --orange --orange2 --bg --panel --text.
- صورة الواجهة تقرأ من site.heroImage و site.heroBackground.
- تبويب التاريخ/نبذة يقرأ من site.history.
- إذا site.history فارغ من لوحة التحكم، الموقع يخلي قسم النبذة فارغ أيضاً ولا يعرض معلومات قديمة.
- تم تغيير النص الظاهر من التاريخ إلى نبذة.

بعد الرفع:
1) systemctl restart nginx
2) Cloudflare -> Purge Everything
3) افتح admin.html واحفظ التاريخ/الثيم مرة ثانية
4) افتح الموقع Ctrl+F5
