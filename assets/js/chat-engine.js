/* ============================================================
   The Consultant — محرك تأهيل الليدز (نسخة الموقع)
   نفس المحرك اللي اتجرب: قواعد عربية، بدون أي مكتبات، شغال في المتصفح.
   ============================================================ */
(function () {
/* ============================================================
   AI Sales Agent — محرك تأهيل الليدز (The Consultant)
   محرك قواعد عربي خالص، بدون أي مكتبات أو اتصال نت.
   يشتغل في Node، في المتصفح، أو جوّه Google Apps Script بعد تحويله.
   ============================================================ */

var CONFIG = {
  minBudget: 800000,        // أقل ميزانية نعتبرها جدية (جنيه)
  hotMonths: 6,             // جاهز خلال 6 شهور = توقيت جاد
  okMonths: 12,
  maxTurnsBeforeHandoff: 8, // بعد كده بنسلّم لإنسان
  workStart: 11,
  workEnd: 19,
  priceFree: true           // ممنوع ذكر أسعار أو توفّر من غير بشر
};

/* ---------- تطبيع النص ---------- */
const AR_INDIC = '٠١٢٣٤٥٦٧٨٩';
const AR_EXT   = '۰۱۲۳۴۵۶۷۸۹';

function norm(s) {
  return String(s == null ? '' : s)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(AR_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(AR_EXT.indexOf(d)))
    .replace(/[“”«»"']/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

/* ---------- فلوس ---------- */
const UNIT_MULT = { 'مليار': 1e9, 'مليون': 1e6, 'الف': 1e3, 'k': 1e3, 'm': 1e6 };
const WORD_NUM = { 'نص': 0.5, 'ربع': 0.25, 'تلت': 1/3, 'ثلث': 1/3,
  'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربع': 4, 'اربعه': 4,
  'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تسعه': 9, 'عشره': 10 };

function preMoney(t) {
  return t
    .replace(/مليونين/g, '2 مليون')
    .replace(/ملايين/g, 'مليون')
    .replace(/(مليون|الف)\s*و\s*نص(?:ف)?/g, '1.5 $1')
    .replace(/(مليون|الف)\s*و\s*ربع/g, '1.25 $1')
    .replace(/(مليون|الف)\s*و\s*تلت/g, '1.33 $1')
    .replace(/(\d+(?:[.,]\d+)?)\s*مليون\s*و\s*(\d{1,3})(?!\d)/g,
      (_, a, b) => (Number(String(a).replace(',', '.')) + Number(b) / 1000) + ' مليون')
    .replace(/(^|\s)مليون\s*و\s*(\d{1,3})(?!\d)/g,
      (_, sp, b) => sp + (1 + Number(b) / 1000) + ' مليون')
    .replace(/(\d+)\s*الف\s*و\s*(\d{2,3})(?!\d)/g,
      (_, a, b) => (Number(a) + Number(b) / 1000) + ' الف')
    .replace(/(^|\s)(مليون|الف)(?=\s|$|،|\.)/g, (m, sp, u, off, str) => {
      const prev = str.slice(0, off).trimEnd();
      if (/(\d|نص|ربع|تلت|ثلث|اتنين|اثنين|تلاته|ثلاثه|اربع|اربعه|خمسه|سته|سبعه|تمانيه|تسعه|عشره)$/.test(prev)) return m;
      return sp + '1 ' + u;
    });
}

const MONEY_RE = /(\d+(?:[.,]\d+)?|نص|ربع|تلت|ثلث|اتنين|اثنين|تلاته|ثلاثه|اربع|اربعه|خمسه|سته|سبعه|تمانيه|تسعه|عشره)\s*(?:و\s*(نص|نص|ربع|تلت|ثلث))?\s*(مليار|مليون|الف|k|m)?/g;

function scanMoney(rawText) {
  const t = preMoney(norm(rawText));
  const out = [];
  let m;
  MONEY_RE.lastIndex = 0;
  while ((m = MONEY_RE.exec(t))) {
    if (!m[0].trim()) continue;
    let base;
    if (/\d/.test(m[1])) base = Number(m[1].replace(/,/g, ''));
    else if (WORD_NUM[m[1]] != null) base = WORD_NUM[m[1]];
    else continue;
    if (!Number.isFinite(base)) continue;
    if (m[2]) base += (m[2] === 'ربع' ? 0.25 : m[2] === 'نص' ? 0.5 : 1/3);
    const unitKey = m[3] || '';
    const mult = UNIT_MULT[unitKey] || 1;
    const value = base * mult;
    out.push({ value, unit: unitKey, start: m.index, end: m.index + m[0].length, raw: m[0].trim() });
  }
  return out;
}

const RANGE_JOIN = /^\s*(?:-|–|ل|الى|إلى|الي|و|:|من)\s*$/;

/* ---------- قوائم ---------- */
const AREAS = ['التجمع', 'التجمع الخامس', 'الشيخ زايد', 'زايد', 'العاصمه الاداريه', 'العاصمه', 'العلمين', 'الساحل', 'العين السخنه',
  'اكتوبر', '6 اكتوبر', 'المعادي', 'مدينتي', 'المستقبل', 'الرحاب', 'الشروق', 'العبور', 'نيو كايرو', 'مصر الجديده',
  'الزمالك', 'المهندسين', 'حدائق اكتوبر', 'بيت الوطن', 'جاردن سيتي', 'سيتي فيو', 'الهرم', 'فيصل', 'شبرا', 'اسكندريه', 'المنصوره', 'طنطا'];

const OPT_OUT = /(مش مهتم|مش مهتمه|مش محتاج|مش محتاجه|بلاش تراسل|متبعتليش|متبعتش|شيلوني|شيلوا رقمي|الغوا|الغو|مش عايز حاجه|مش عايزه حاجه|ابعدوني|وقفوا الرسايل)/;
const WRONG_NUM = /(الرقم غلط|رقم غلط|مش رقمي|مش بتاعي|مين ده|مين دا|مفيش حد بالاسم|غلط الرقم|بتاع مين|رقم مين|مش سايب رقمي|سايب رقمي|الرقم مش بتاعي|مين اللي)/;
const HUMAN = /(عايز اكلم حد|عايزه اكلم حد|كلمني|اتصل بيا|اتصلوا بيا|رقم المستشار|عايز مدير|مسؤول|حد يرد|مش عايز بوت|انت بوت|انت روبوت|رد عليا حد)/;
const PRICE = /(بكام|السعر|سعر|كام|تكلفه|الاسعار|price)/;
const VIEWING = /(معاينه|اعاين|عايز اشوف|اشوف الوحده|زياره|زيارة|ميعاد|موعد|اجي|ازور|الموقع فين|فين المكان|معرض)/;
const ANGRY = /(شكوى|زعلان|مضايق|بتزعجوني|اسلوب|وحش|مش محترم|هبلغ|spam)/;
const WHO = /(انتوا مين|انتو مين|انتوا شركه|شركه ايه|مين انت|انت مين|انتم مين|مش فاهم انتوا)/;
const INVEST = /(استثمار|استثماري|للبيع|تأجير|ايجار|عائد)/;
const RESIDE = /(سكن|اسكن|اعيش|لسكن|بيت العيله|استلم واسكن)/;

function detectTiming(t) {
  let m;
  if (/(مش مستعجل|مش مستعجله|مش دلوقتي|مش قريب|مش عايز استعجل|مش ضروري دلوقتي|لسه بدري|بستفسر|بسأل|مش متأكد|مش متاكد|هفكر|مش عارف|مش محدده|مش محددة|مستقبلا|بعد كده|اي وقت|وقت ما|مفيش توقيت|مش مهم التوقيت)/.test(t)) {
    return { months: 99, label: 'مش محدد' };
  }
  if ((m = t.match(/بعد\s*(20\d\d)/))) return { months: Math.max(1, (Number(m[1]) - 2026) * 12 + 12), label: `بعد ${m[1]}` };
  if ((m = t.match(/(?:بعد|خلال|في حدود|في)\s*(\d+)\s*(?:شهور|شهر)/))) return { months: Number(m[1]), label: `بعد ${m[1]} ${Number(m[1]) >= 3 && Number(m[1]) <= 10 ? 'شهور' : 'شهر'}` };
  if (/(شهرين)/.test(t)) return { months: 2, label: 'بعد شهرين' };
  if (/(تلات شهور|ثلاث شهور|3 شهور|ربع سنه)/.test(t)) return { months: 3, label: 'بعد 3 شهور' };
  if (/(سته شهور|ست شهور|6 شهور|نص سنه)/.test(t)) return { months: 6, label: 'بعد 6 شهور' };
  if (/(السنه الجايه|السنه الجاية|السنه القادمه|العام الجاي|السنة الجاية)/.test(t)) return { months: 12, label: 'السنة الجاية' };
  if (/(سنتين)/.test(t)) return { months: 24, label: 'بعد سنتين' };
  if (/(سنه|سنة|12 شهر|عام)/.test(t)) return { months: 12, label: 'بعد سنة' };
  if ((m = t.match(/(20\d\d)/))) return { months: Math.max(1, (Number(m[1]) - 2026) * 12), label: `استلام ${m[1]}` };
  if (/(دلوقتي|حالا|فورا|في اسرع وقت|بسرعه|مستعجل|الشهر ده|هذا الشهر|خلال شهر|قريب|الاسبوع ده)/.test(t)) return { months: 0, label: 'دلوقتي' };
  return null;
}

/* ---------- استخراج الحقائق ---------- */
function extract(raw) {
  const t = norm(raw);
  const f = {
    budgetFrom: null, budgetTo: null, budgetRaw: null, budgetVague: false,
    payMethod: null, downPayment: null, downPct: null,
    timingMonths: null, timingLabel: null, purpose: null, areas: [],
    intents: [], priceAsk: false
  };

  const money = scanMoney(raw);
  const budgetHint = /(ميزانيه|ميزانية|بحدود|حدود|معايا|مبلغ|مستعد|اقدر|مرتاح|budget|ميزانيتي|بميزانيه)/;
  const downHint = /(مقدم|اوفر|over|دفعه اولي|دفعة اولى|حجز|اقدم)/;

  // المقدم
  let downIdx = t.search(downHint);
  if (downIdx >= 0) {
    const pct = t.slice(Math.max(0, downIdx - 40), downIdx + 60).match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (pct) f.downPct = Number(pct[1].replace(',', '.'));
    let best = null, bestD = Infinity;
    for (const tok of money) {
      const d = Math.min(Math.abs(tok.start - downIdx), Math.abs(tok.end - downIdx));
      if (d < bestD && d <= 45) { bestD = d; best = tok; }
    }
    if (best && best.value >= 50000) f.downPayment = best.value;
  }

  // الميزانية: توكنات قريبة من كلمة ميزانية، أو أكبر توكنات
  const candidates = money.filter((tok) => !(f.downPayment != null && tok.value === f.downPayment && downIdx >= 0 && Math.abs(tok.start - downIdx) <= 45));
  const budgetIdx = t.search(budgetHint);
  if (candidates.length >= 2) {
    const [a, b] = candidates;
    const gap = t.slice(a.end, b.start);
    if (RANGE_JOIN.test(gap) || /^\s*(?:ل|الى|الي)\s*$/.test(gap)) {
      const mult = (t2) => (t2.unit ? (UNIT_MULT[t2.unit] || 1) : 0);
      let av = a.value, bv = b.value;
      if (!a.unit && b.unit && av < 1000) av = av * (UNIT_MULT[b.unit] || 1);
      if (!b.unit && a.unit && bv < 1000) bv = bv * (UNIT_MULT[a.unit] || 1);
      f.budgetFrom = Math.min(av, bv);
      f.budgetTo = Math.max(av, bv);
      f.budgetRaw = `${a.raw} - ${b.raw}`;
    }
  }
  if (f.budgetFrom == null && candidates.length) {
    let chosen = null;
    if (budgetIdx >= 0) {
      let bestScore = Infinity;
      for (const tok of candidates) {
        const after = tok.start >= budgetIdx;
        const dist = after ? tok.start - budgetIdx : 500 + (budgetIdx - tok.end);
        const score = dist + (tok.unit ? 0 : 200);
        if (score < bestScore) { bestScore = score; chosen = tok; }
      }
      if (bestScore > 260) chosen = null;
    }
    if (!chosen) chosen = candidates.reduce((x, y) => (y.value > x.value ? y : x));
    if (chosen && chosen.value >= 50000) {
      f.budgetFrom = chosen.value;
      f.budgetTo = chosen.value;
      f.budgetRaw = chosen.raw;
    }
  }
  if (f.budgetFrom == null && /(مش عارف|مش متأكد|مش متاكد|علي حسب|على حسب|حسب الحاجه|مش محدد)/.test(t) && budgetIdx >= 0) {
    f.budgetVague = true;
  }

  // طريقة الدفع
  const cash = /(^|\s)كاش(\s|$|،|\.)|دفع كامل|معايا كاش|هحاسب كاش|كاش فور|فلوس كاش/.test(t);
  const instNegated = /(مش عايز|مش عايزه|مش بحب|مش هقدر|مش ممكن|مش عاوز)\s*(اقساط|تقسيط|اقسط|قسط)/.test(t);
  const inst = /(تقسيط|اقساط|اقسط|قسط|بالاقساط|مقدم)/.test(t) && !instNegated;
  if (cash && !inst) f.payMethod = 'كاش';
  else if (inst && !cash) f.payMethod = 'تقسيط';
  else if (cash && inst) f.payMethod = null; // ذكر الاتنين: محتاج توضيح

  const tm = detectTiming(t);
  if (tm) { f.timingMonths = tm.months; f.timingLabel = tm.label; }

  if (INVEST.test(t)) f.purpose = 'استثماري';
  else if (RESIDE.test(t)) f.purpose = 'سكني';

  for (const a of AREAS) if (new RegExp('(^|\\s)' + a.replace(/ /g, '\\s') + '(\\s|$)').test(t)) f.areas.push(a);

  if (OPT_OUT.test(t)) f.intents.push('opt_out');
  if (WRONG_NUM.test(t)) f.intents.push('wrong_number');
  if (HUMAN.test(t)) f.intents.push('human');
  if (VIEWING.test(t)) f.intents.push('viewing');
  if (ANGRY.test(t)) f.intents.push('angry');
  if (WHO.test(t)) f.intents.push('who');
  f.priceAsk = PRICE.test(t);

  return f;
}

/* ---------- الجلسة ---------- */
function createSession(lead = {}) {
  return {
    lead: { id: lead.id || '', name: lead.name || '', phone: lead.phone || '', source: lead.source || '', project: lead.project || '' },
    history: [],
    answers: { budgetFrom: null, budgetTo: null, budgetRaw: null, budgetVague: false,
      payMethod: null, downPayment: null, downPct: null,
      timingMonths: null, timingLabel: null, purpose: null, areas: [] },
    asked: { budget: 0, pay: 0, timing: 0 },
    turns: 0,
    step: 'budget',          // budget | pay | timing | done
    status: 'active',        // active | qualified | nurture | lost | handoff
    handoff: null,           // { reason, urgency }
    classification: null,    // { label, score, reasons }
    log: []
  };
}

function mergeFacts(s, f) {
  const a = s.answers;
  if (f.budgetFrom != null) { a.budgetFrom = f.budgetFrom; a.budgetTo = f.budgetTo; a.budgetRaw = f.budgetRaw; a.budgetVague = false; }
  else if (f.budgetVague && a.budgetFrom == null) a.budgetVague = true;
  if (f.payMethod) a.payMethod = f.payMethod;
  if (f.downPayment != null) a.downPayment = f.downPayment;
  if (f.downPct != null) a.downPct = f.downPct;
  if (f.timingMonths != null) { a.timingMonths = f.timingMonths; a.timingLabel = f.timingLabel; }
  if (f.purpose) a.purpose = f.purpose;
  for (const x of f.areas) if (!a.areas.includes(x)) a.areas.push(x);
}

function priorityOf(a) {
  if (a.timingMonths == null) return 'غير معروف';
  if (a.timingMonths <= 3) return 'عاجل';
  if (a.timingMonths <= CONFIG.okMonths) return 'قريب';
  return 'بعيد';
}

function classify(s) {
  const a = s.answers;
  const reasons = [];
  const hasBudget = a.budgetFrom != null;
  const budgetTop = a.budgetTo || a.budgetFrom || 0;
  const budgetOk = hasBudget && budgetTop >= CONFIG.minBudget;
  const payOk = !!a.payMethod && a.timingMonths != null;

  if (hasBudget) reasons.push(budgetOk ? 'ميزانية مناسبة' : 'ميزانية أقل من الحد');
  else if (a.budgetVague) reasons.push('ميزانية غير محددة');
  if (a.payMethod) reasons.push('طريقة الدفع واضحة');
  if (a.payMethod === 'تقسيط' && (a.downPayment != null || a.downPct != null)) reasons.push('مقدم محدد');
  if (a.timingMonths != null) reasons.push('الأولوية: ' + priorityOf(a));
  if (a.purpose === 'استثماري') reasons.push('غرض استثماري');

  let score = 0;
  if (budgetOk) score += 2;
  if (a.payMethod) score += 1;
  if (a.payMethod === 'تقسيط' && (a.downPayment != null || a.downPct != null)) score += 0.5;
  if (a.timingMonths != null && a.timingMonths <= CONFIG.hotMonths) score += 1;
  if (a.purpose === 'استثماري') score += 0.5;

  let label;
  if (!hasBudget) label = 'مش جاد';
  else if (!budgetOk) label = 'مش جاد';
  else if (payOk) label = 'جاد';
  else label = 'محتاج متابعة';

  return { label, score: Math.round(score * 10) / 10, priority: priorityOf(a), reasons };
}

/* ---------- الرسائل ---------- */
function firstName(lead) {
  const n = String(lead.name || '').trim();
  if (!n) return '';
  return n.split(/\s+/)[0];
}
const g = (name) => (name ? ' ' + name : '');

function money(n) {
  if (n == null || !Number.isFinite(n)) return '';
  if (n >= 1e6) {
    const v = Math.round((n / 1e6) * 100) / 100;
    return (Number.isInteger(v) ? String(v) : String(v).replace('.', '.')) + ' مليون';
  }
  if (n >= 1000) return Math.round(n / 1000) + ' ألف';
  return String(Math.round(n));
}

function summaryLine(s) {
  const a = s.answers;
  const bits = [];
  if (a.budgetFrom != null) bits.push(`الميزانية ${a.budgetFrom === a.budgetTo ? money(a.budgetFrom) : money(a.budgetFrom) + ' - ' + money(a.budgetTo)}`);
  if (a.payMethod) bits.push(a.payMethod === 'تقسيط' ? `تقسيط${a.downPct ? ' بمقدم ' + a.downPct + '%' : a.downPayment ? ' بمقدم ' + money(a.downPayment) : ''}` : 'كاش');
  if (a.timingLabel) bits.push(a.timingLabel);
  return bits.join(' · ');
}

function pick(list, seed) {
  let h = 0;
  const str = String(seed || '');
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 9973;
  return list[h % list.length];
}

const GREET = [
  (n, p) => `أهلاً${g(n)}، أنا مساعد المستشار العقاري، وصلتني بياناتك${p ? ' من إعلان ' + p : ''}.`,
  (n, p) => `أهلاً${g(n)}، معاك مساعد المستشار العقاري${p ? ' بخصوص ' + p : ''}.`
];

const ASK_BUDGET = [
  'عشان أرشحلك اللي يستاهل تشوفه: بتدور على وحدة في حدود ميزانية كام؟',
  'تبدأ معايا بالمهم: الميزانية اللي مرتاح فيها في حدود كام؟'
];
const ASK_BUDGET_AGAIN = [
  'مفيش مشكلة لو الرقم لسه مش ثابت — قولّي حتى مدى تقريبي، وأنا أظبط الترشيحات عليه.',
  'لو مش محدد رقم، قولّي الحد الأقصى اللي مش هتعديه، وبكده أقدر أفيدك.'
];
const ASK_PAY = [
  'بتفضل كاش ولا تقسيط؟ ولو تقسيط، المقدم اللي تقدر عليه كام؟',
  'تحب الدفع يبقى كاش ولا تقسيط؟ ولو تقسيط، المقدم المتاح معاك كام؟'
];
const ASK_TIMING = [
  'آخر حاجة: بتدور تستلم امتى؟ (دلوقتي / خلال 3-6 شهور / بعد كده)',
  'وبتحب تستلم في توقيت قريب ولا لسه في وقت؟'
];
const PRICE_REPLY = [
  'الأسعار بتختلف على حسب المنطقة والمساحة وخطة السداد، ومش بحب أبعتهالك رقم مش دقيق. قولّي الميزانية اللي مرتاح فيها وأنا أرشحلك الأنسب.',
  'السعر بيفرق جداً من مشروع لمشروع. ابعتلي الميزانية اللي في دماغك، وأنا أديك الخيارات اللي تستاهل فعلاً.'
];
const CLOSE_QUALIFIED = [
  (n, sm) => `تمام${g(n)}، سجلت: ${sm}. هبعت بياناتك للمستشار، وهيكلمك خلال ساعات العمل (11 ص - 7 م) بترشيحات مناسبة.`,
  (n, sm) => `شكراً${g(n)}. ملخص اللي فهمته: ${sm}. المستشار هيتواصل معاك في ساعات العمل بترشيحات على مقاسك.`
];
const CLOSE_NURTURE = [
  (n) => `ماشي${g(n)}، سجلت اللي قلته. لو الميزانية أو التوقيت اتغيروا ابعتيلي في أي وقت، وأنا أظبطلك الترشيحات.`,
  (n) => `تمام${g(n)}. خليت بياناتك عندي، وأول ما تحب نكمل كلمني.`
];
const CLOSE_LOST = [
  (n) => `تمام${g(n)}، مفيش مشكلة. شكراً لوقتك وأي وقت تحتاج حاجة ابعتلي.`,
  (n) => `وصلني${g(n)}. تحياتي، ولو احتجت أي حاجة في السوق العقاري أنا موجود.`
];
const OPT_OUT_REPLY = 'تمام، آسف على الإزعاج. مش هبعتلك تاني. تحياتي';
const WRONG_REPLY = 'المعذرة، واضح إن الرقم وصل غلط. مش هبعتلك تاني، يومك سعيد.';
const HUMAN_REPLY = 'تمام، هبلغ المستشار يرد عليك بنفسه في أقرب وقت (ساعات العمل 11 ص - 7 م).';
const VIEWING_REPLY = 'تمام، أقدر أظبطلك معاينة. هبلغ المستشار ينسق معاك الميعاد المناسب.';

/* ---------- الرد ---------- */
function ackOf(s) {
  const a = s.answers;
  if (a.budgetFrom != null) return `تمام، سجلت الميزانية (${money(a.budgetTo || a.budgetFrom)}).`;
  if (a.payMethod) return `تمام، ${a.payMethod}.`;
  return '';
}

function respond(session, incoming, now = new Date()) {
  const s = session;
  const text = String(incoming || '');
  s.history.push({ role: 'client', text, at: now.toISOString() });
  const messages = [];
  const say = (m) => { if (m) messages.push(m); };
  const finish = () => {
    if (messages.length) s.history.push({ role: 'agent', text: messages.join(' '), at: now.toISOString() });
    return { messages, session: s };
  };

  if (s.status === 'lost') {
    s.log.push('رسالة بعد إيقاف التواصل — لم يُرد عليها');
    return { messages: [], session: s };
  }

  const f = extract(text);
  mergeFacts(s, f);
  s.turns += 1;
  if (f.priceAsk) s.priceAsks = (s.priceAsks || 0) + 1;

  const n = firstName(s.lead);
  const proj = s.lead.project || '';
  const isFirst = s.history.filter((h) => h.role === 'client').length === 1;

  /* 1) إيقاف التواصل أو رقم غلط */
  if (f.intents.includes('opt_out')) {
    s.status = 'lost';
    s.classification = { label: 'مش مهتم', score: 0, reasons: ['طلب إيقاف التواصل'] };
    s.handoff = null;
    say(OPT_OUT_REPLY);
    return finish();
  }
  if (f.intents.includes('wrong_number')) {
    s.status = 'lost';
    s.classification = { label: 'رقم غلط', score: 0, reasons: ['الرقم مش بتاع العميل'] };
    s.handoff = null;
    say(WRONG_REPLY);
    return finish();
  }

  /* 2) تحويل بشري فوري */
  if (f.intents.includes('angry') || f.intents.includes('human')) {
    s.handoff = { reason: f.intents.includes('angry') ? 'عميل متضايق' : 'طلب التحدث مع إنسان', urgency: 'high' };
    s.status = 'handoff';
    s.classification = s.classification || { label: 'محتاج متابعة', score: 0, reasons: [s.handoff.reason] };
    say(HUMAN_REPLY);
    return finish();
  }
  if (f.intents.includes('viewing')) {
    s.handoff = { reason: 'طلب معاينة', urgency: 'high' };
    s.status = 'handoff';
    s.classification = s.classification || { label: 'محتاج متابعة', score: 0, reasons: ['طلب معاينة'] };
    say(VIEWING_REPLY);
    return finish();
  }

  /* 3) بعد التحويل أو الإغلاق: نسمع ونرد مرة واحدة، مفيش أسئلة تانية */
  if (s.status === 'nurture') return finish();
  if (s.status === 'handoff' || s.status === 'qualified') {
    if (!s.handoffAcked) {
      s.handoffAcked = true;
      say('تمام، سجلت اللي قلته وهبعت للمستشار. هيتواصل معاك في أقرب وقت.');
    }
    return finish();
  }

  if (isFirst && !f.priceAsk && !s.greeted) say(pick(GREET, s.lead.phone)(n, proj));
  if (f.intents.includes('who')) {
    say('إحنا The Consultant للمقارنة والتسويق العقاري — بنساعدك تختار بين المشروعات وترشح الأنسب لميزانيتك، مش مطور معين.');
    s.whoAnswered = true;
  }

  /* 4) سؤال سعر قبل التأهيل: بدون رقم، وبعد مرتين بنحوّل لبشري */
  if (f.priceAsk && s.answers.budgetFrom == null) {
    say(pick(PRICE_REPLY, s.lead.phone + s.turns));
    if ((s.priceAsks || 0) >= 3) {
      s.handoff = { reason: 'أصرّ على السعر', urgency: 'normal' };
      s.status = 'handoff';
      s.classification = s.classification || { label: 'محتاج متابعة', score: 0, reasons: ['سأل السعر مرتين'] };
      return finish();
    }
  }

  const a = s.answers;
  const closeOut = () => {
    s.classification = classify(s);
    s.step = 'done';
    const sm = summaryLine(s);
    if (s.classification.label === 'جاد') {
      s.status = 'qualified';
      s.handoff = { reason: 'ليد جاد', urgency: 'high' };
      say(CLOSE_QUALIFIED[0](n, sm));
    } else if (s.classification.label === 'محتاج متابعة') {
      s.status = 'handoff';
      s.handoff = { reason: 'محتاج متابعة بشرية', urgency: 'normal' };
      say(CLOSE_NURTURE[1](n));
    } else {
      s.status = 'nurture';
      say(CLOSE_LOST[0](n));
    }
    return finish();
  };

  /* 5) الأسئلة: واحد في المرة، وبحد أقصى سؤالين لنفس النقطة */
  const stuck = s.turns >= 3 && a.budgetFrom == null;
  if (a.budgetFrom == null && !a.budgetVague) {
    if (s.asked.budget < 2) {
      s.asked.budget += 1;
      say(s.asked.budget === 1 || f.priceAsk ? pick(ASK_BUDGET, s.lead.phone) : pick(ASK_BUDGET_AGAIN, s.lead.phone));
      s.step = 'budget';
      return finish();
    }
    a.budgetVague = true;
  }
  if (!a.payMethod) {
    if (s.asked.pay < 2 && !stuck) {
      s.asked.pay += 1;
      const ack = ackOf(s);
      say((ack ? ack + ' ' : '') + pick(ASK_PAY, s.lead.phone + s.turns));
      s.step = 'pay';
      return finish();
    }
    a.payMethod = 'غير محدد';
  }
  if (a.timingMonths == null) {
    if (s.asked.timing < 2 && !stuck) {
      s.asked.timing += 1;
      say(pick(ASK_TIMING, s.lead.phone + s.turns));
      s.step = 'timing';
      return finish();
    }
    a.timingMonths = 99;
    a.timingLabel = 'مش محدد';
  }

  /* 6) كفاية: نقيّم ونقفل */
  if ((a.budgetFrom != null || a.budgetVague) && a.payMethod && a.timingMonths != null) return closeOut();

  if (s.turns >= CONFIG.maxTurnsBeforeHandoff) {
    s.classification = classify(s);
    s.handoff = { reason: 'محادثة طويلة بدون تأهيل', urgency: 'normal' };
    s.status = 'handoff';
    say(CLOSE_NURTURE[0](n));
  }
  return finish();
}

/* ---------- أول سؤال بعد ما نعرف بيانات التواصل ---------- */
function start(session) {
  const s = session;
  s.greeted = true;
  const a = s.answers;
  if (a.budgetFrom == null && !a.budgetVague) {
    s.asked.budget = 1;
    s.step = 'budget';
    return [pick(ASK_BUDGET, s.lead.phone)];
  }
  return [];
}

/* ---------- مخرجات للـCRM ---------- */
function toCrmRow(s, now = new Date()) {
  const a = s.answers;
  const c = s.classification || classify(s);
  const notes = [
    '[AI Sales Agent]',
    a.budgetFrom != null ? `ميزانية: ${a.budgetFrom === a.budgetTo ? money(a.budgetFrom) : money(a.budgetFrom) + ' - ' + money(a.budgetTo)}` : (a.budgetVague ? 'ميزانية: غير محددة' : 'ميزانية: —'),
    `الدفع: ${a.payMethod || '—'}${a.downPct ? ' · مقدم ' + a.downPct + '%' : a.downPayment ? ' · مقدم ' + money(a.downPayment) : ''}`,
    `التوقيت: ${a.timingLabel || '—'}`,
    `الغرض: ${a.purpose || '—'}`,
    a.areas.length ? `مناطق: ${a.areas.join('، ')}` : '',
    `التقييم: ${s.classification ? c.label + ' (' + c.score + ')' : 'لسه'}`, `الأولوية: ${c.priority || '—'}`,
    s.handoff ? `تدخل بشري: ${s.handoff.reason}` : 'تدخل بشري: لا'
  ].filter(Boolean).join(' · ');

  let stage = 'contacted';
  if (s.status === 'lost') stage = 'lost';
  else if (s.handoff && s.handoff.reason === 'طلب معاينة') stage = 'meeting';
  else if (s.status === 'qualified') stage = 'contacted';

  const followUp = s.handoff && s.handoff.urgency === 'high'
    ? new Date(now.getTime() + 30 * 60000)
    : new Date(now.getTime() + 24 * 3600000);

  return {
    id: s.lead.id, name: s.lead.name, phone: s.lead.phone, project: s.lead.project || '',
    unit: '', price: '', source: s.lead.source || '', owner: '',
    stage, follow_up: followUp.toISOString(), notes,
    updatedAt: String(now.getTime()), deleted: '', fieldTimes: JSON.stringify({ notes: now.getTime(), stage: now.getTime() })
  };
}
window.TC_ENGINE = {
  CONFIG: CONFIG,
  createSession: createSession,
  respond: respond,
  start: start,
  extract: extract,
  classify: classify,
  money: money,
  toCrmRow: toCrmRow,
  norm: norm
};
})();
