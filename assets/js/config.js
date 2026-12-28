/* ============================================================
   The Consultant — إعدادات الموقع
   عدّل من هنا بس. مش محتاج تلمس أي ملف تاني.
   ============================================================ */
window.TC_CONFIG = {
  /* رقم الواتساب بصيغة دولية بدون + وبدون مسافات */
  whatsapp: "201284974848",

  /* رقم الاتصال كما يظهر للزائر (أرقام إنجليزية) */
  phoneDisplay: "01284974848",
  phoneDial: "+201284974848",

  /* الحاسبة العامة */
  calculatorUrl: "https://sbarogaak-ctrl.github.io/consultant-calc/qest/",

  /* -------------------- ربط النموذج بالـCRM --------------------
     متوصل ببوابة الـCRM (Apps Script) والليد بيتسجل في شيت الـCRM
     ويظهر في التطبيق زي أي ليد تاني.
     النموذج بيبعت POST JSON:
     { name, phone, area, budget, message, source, page, ts }
     لو الربط فشل، الزائر بيشوف رسالة خطأ + زرار واتساب، والبيانات بتفضل محفوظة عنده.
     المفتاح اللي في اللينك بيسمح بإنشاء ليد واحد بس — مش بيقرا ولا بيعدّل حاجة.
  ------------------------------------------------------------- */
  crm: {
    endpoint: "https://script.google.com/macros/s/AKfycbx48-SwOxp74EQNN4rk78JnDoIz_IRjnaqKtSkxLSr8KW8q2q6TvcPG8e5nWLU06CqY/exec?action=lead.form&k=d435fff031d6868882e33d985b0cac13",
    method: "POST",
    apiKey: "",
    timeoutMs: 12000
  },

  /* اسم المصدر اللي بيتسجل مع كل ليد */
  leadSource: "landing-page",

  /* حفظ مسودة النموذج على جهاز الزائر */
  saveDraft: true
};
