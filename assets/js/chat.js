/* ============================================================
   The Consultant — شات مساعد التأهيل
   بيرد على الزائر، يسأل التلات أسئلة، وبيسجّل الليد في نفس
   شيت الليدز بنفس حقول نموذج الطلب.
   ============================================================ */
(function () {
  var E = window.TC_ENGINE;
  var CFG = window.TC_CONFIG || {};
  if (!E || !document.body) return;

  var PHONE_RE = /^01[0125][0-9]{8}$/;
  var WA = (CFG.whatsapp || "201284974848");
  var IDLE_MS = 180000;

  var S = {
    open: false, started: false, stage: "name",
    name: "", phone: "", nameTries: 0, phoneTries: 0,
    session: null, posted: false, done: false, typing: false, idleTimer: null
  };

  /* ---------- build the UI ---------- */
  var wrap = document.createElement("div");
  wrap.className = "tc-chat-wrap";
  wrap.innerHTML =
    '<section class="tc-chat" id="tcChat" role="dialog" aria-modal="false" aria-labelledby="tcTitle" hidden>' +
      '<header class="tc-chat-head">' +
        '<img class="tc-chat-logo" src="assets/img/logo-mark.png" alt="" width="34" height="34">' +
        '<div class="tc-chat-id"><b id="tcTitle">مساعد المستشار</b><span>رد فوري · استشارة عقارية</span></div>' +
        '<button type="button" class="tc-chat-close" id="tcClose" aria-label="اقفل الشات">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>' +
        '</button>' +
      '</header>' +
      '<div class="tc-chat-log" id="tcLog" role="log" aria-live="polite" aria-atomic="false"></div>' +
      '<div class="tc-chat-chips" id="tcChips"></div>' +
      '<form class="tc-chat-form" id="tcForm" autocomplete="off">' +
        '<input id="tcInput" type="text" name="m" inputmode="text" placeholder="اكتب رسالتك…" aria-label="رسالتك" maxlength="500">' +
        '<button type="submit" class="tc-chat-send" aria-label="ابعت">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 20.5 21 12 3 3.5v6.4l12 2.1-12 2.1z"/></svg>' +
        '</button>' +
      '</form>' +
      '<p class="tc-chat-foot">بياناتك بتستخدم للتواصل بخصوص طلبك بس.</p>' +
    '</section>' +
    '<button type="button" class="tc-chat-fab" id="tcFab" aria-label="اسأل المستشار" aria-expanded="false">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2Zm3 5h10v2H7V9Zm0 4h7v2H7v-2Z"/></svg>' +
      '<span>اسأل المستشار</span>' +
    '</button>';
  document.body.appendChild(wrap);

  var panel = document.getElementById("tcChat");
  var log = document.getElementById("tcLog");
  var chips = document.getElementById("tcChips");
  var form = document.getElementById("tcForm");
  var input = document.getElementById("tcInput");
  var fab = document.getElementById("tcFab");
  var closeBtn = document.getElementById("tcClose");

  /* ---------- helpers ---------- */
  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function addMsg(role, text) {
    var row = document.createElement("div");
    row.className = "tc-msg tc-" + role;
    var b = document.createElement("span");
    b.className = "tc-bubble";
    b.textContent = text;
    row.appendChild(b);
    log.appendChild(row);
    scrollDown();
  }

  function typing(on) {
    S.typing = on;
    var t = document.getElementById("tcTyping");
    if (on && !t) {
      var row = document.createElement("div");
      row.className = "tc-msg tc-agent";
      row.id = "tcTyping";
      row.innerHTML = '<span class="tc-bubble tc-dots"><i></i><i></i><i></i></span>';
      log.appendChild(row);
      scrollDown();
    } else if (!on && t) {
      t.remove();
    }
  }

  function botSay(lines, done) {
    var list = [].concat(lines).filter(Boolean);
    var i = 0;
    (function next() {
      if (i >= list.length) { if (done) done(); return; }
      typing(true);
      setTimeout(function () {
        typing(false);
        addMsg("agent", list[i]);
        i++;
        setTimeout(next, 220);
      }, 480);
    })();
  }

  function setChips(list) {
    chips.innerHTML = "";
    (list || []).forEach(function (label) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tc-chip";
      b.textContent = label;
      b.addEventListener("click", function () { send(label); });
      chips.appendChild(b);
    });
  }

  function normPhone(raw) {
    var v = String(raw || "").replace(/[\s\-().]/g, "").replace(/[٠-٩]/g, function (d) {
      return String("٠١٢٣٤٥٦٧٨٩".indexOf(d));
    });
    if (v.indexOf("+20") === 0) v = "0" + v.slice(3);
    else if (v.indexOf("0020") === 0) v = "0" + v.slice(4);
    else if (v.indexOf("20") === 0 && v.length === 12) v = "0" + v.slice(2);
    return v;
  }

  /* العربي: توحيد الهمزات والياء والتاء المربوطة قبل أي مطابقة */
  function normAr(t) {
    return String(t || "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/\s+/g, " ").trim().toLowerCase();
  }

  /* كلام مش اسم: سؤال، أرقام، أو كلام عن العقار */
  var NOT_NAME = /(بكام|كام|سعر|اسعار|اسأل|اسال|استفسار|تفاصيل|مش فاهم|مش فاهمه|مش عارف|مش عارفه|مين|ازاي|إزاي|امتي|إمتي|ليه|ليه|عايز اعرف|عايزه اعرف|محتاج اعرف|محتاجه اعرف|وحدات|مشروع|شقه|شاليه|تقسيط|كاش|مقدم|ميزانيه|ميزانية|مساعده|مساعدة|سلام عليكم|السلام عليكم|انا|انت|انتي|احنا|هو|هي|مش|ايه|ازيك|عامل ايه)/;

  function looksLikeName(raw) {
    var t = String(raw || "").trim();
    if (t.length < 3 || t.length > 60) return false;
    if (/[?؟]/.test(t)) return false;
    var letters = (t.match(/[A-Za-z\u0621-\u064A]/g) || []).length;
    var digits = (t.match(/[0-9]/g) || []).length;
    if (letters < 3 || digits > 2) return false;
    if (NOT_NAME.test(normAr(t))) return false;
    var words = t.split(/\s+/).filter(Boolean);
    if (words.length > 6) return false;
    /* لازم يكون فيه حرف متحرك واحد على الأقل مش مكرر (مش "هههههه") */
    if (!/[A-Za-z\u0621-\u064A]/.test(t.replace(/(.)\1{2,}/g, "$1"))) return false;
    /* كلام عشوائي: بلوك متكرر (asdasd / sdfsdf) أو لخبطة كيبورد أو لاتيني بلا متحرك */
    var lower = t.toLowerCase().replace(/\s+/g, "");
    if (/^(.{1,4})\1+$/.test(lower)) return false;
    if (/(asdf|sdfg|dfgh|qwer|wert|zxcv|xcvb|1234|abcd){1}/.test(lower) && lower.length <= 12) return false;
    var latin = t.replace(/[^A-Za-z]/g, "");
    if (latin.length && !/[aeiouyAEIOUY]/.test(latin)) return false;
    return true;
  }

  /* بيرجع سبب الرفض أو null لو الرقم سليم */
  function phoneProblem(raw) {
    var s = String(raw || "");
    var hasLetters = /[A-Za-z\u0621-\u064A]/.test(s);
    var v = normPhone(s);                      /* +20 / 0020 / 20 اتشالوا هنا */
    var digits = v.replace(/\D/g, "");
    if (!digits.length) return hasLetters ? "letters" : "no_digits";
    if (hasLetters) return "letters";
    if (digits.length < 11) return "short";
    if (digits.length > 11) return "long";
    if (!/^01[0125][0-9]{8}$/.test(v)) return "prefix";
    return null;
  }

  function firstName() { return (S.name || "").split(/\s+/)[0]; }

  function waLink(text) {
    return "https://wa.me/" + WA + "?text=" + encodeURIComponent(text);
  }

  /* ---------- lead capture ---------- */
  function leadPayload(partial) {
    var a = S.session ? S.session.answers : { areas: [] };
    var c = S.session && S.session.classification;
    var budget = a.budgetFrom != null
      ? (a.budgetFrom === a.budgetTo ? E.money(a.budgetFrom) : E.money(a.budgetFrom) + " - " + E.money(a.budgetTo))
      : (a.budgetVague ? "غير محددة" : "");
    var bits = ["شات الموقع"];
    if (budget) bits.push("الميزانية: " + budget);
    if (a.payMethod) bits.push("الدفع: " + a.payMethod + (a.downPct ? " · مقدم " + a.downPct + "%" : a.downPayment != null ? " · مقدم " + E.money(a.downPayment) : ""));
    if (a.timingLabel) bits.push("التوقيت: " + a.timingLabel);
    if (a.purpose) bits.push("الغرض: " + a.purpose);
    if (a.areas && a.areas.length) bits.push("مناطق: " + a.areas.join("، "));
    if (c) bits.push("التقييم: " + c.label + (c.priority ? " · " + c.priority : ""));
    if (S.session && S.session.handoff) bits.push("تدخل: " + S.session.handoff.reason);
    if (!S.phone) bits.push("من غير رقم موبايل" + (S.phoneSkipped ? " — كتب: " + S.phoneSkipped : ""));
    if (partial) bits.push("لم يكمل الأسئلة");
    return {
      name: S.name,
      phone: S.phone,
      area: (a.areas && a.areas[0]) || "",
      budget: budget,
      message: bits.join(" · "),
      source: "site-chat",
      page: location.href,
      ts: new Date().toISOString()
    };
  }

  function postLead(partial) {
    if (S.posted || (!S.name && !S.phone)) return;
    S.posted = true;
    var data = leadPayload(partial);
    var endpoint = CFG.crm && CFG.crm.endpoint;
    if (!endpoint) { leadFailed(data); return; }
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, (CFG.crm.timeoutMs || 12000));
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data),
      signal: ctrl.signal,
      mode: "cors"
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      S.saved = true;
      var note = document.getElementById("tcSaved");
      if (note) {
        note.textContent = S.phone
          ? "طلبك وصلنا. المستشار هيكلمك على " + S.phone + " في ساعات العمل (11 ص - 7 م)."
          : "طلبك وصلنا. المستشار هيتواصل معاك هنا في ساعات العمل (11 ص - 7 م).";
        note.className = "tc-chat-saved is-ok";
      }
    }).catch(function () {
      clearTimeout(timer);
      leadFailed(data);
    });
  }

  function leadFailed(data) {
    var note = document.getElementById("tcSaved");
    var text = "طلب استشارة من الموقع\nالاسم: " + data.name + "\nالموبايل: " + data.phone + (data.budget ? "\nالميزانية: " + data.budget : "") + (data.area ? "\nالمنطقة: " + data.area : "");
    if (note) {
      note.className = "tc-chat-saved is-err";
      note.innerHTML = 'حصلت مشكلة وإحنا بنسجّل طلبك. بياناتك عندك — ابعتلنا على واتساب: ';
      var a = document.createElement("a");
      a.href = waLink(text);
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "افتح واتساب";
      note.appendChild(a);
    }
  }

  function armIdle() {
    clearTimeout(S.idleTimer);
    S.idleTimer = setTimeout(function () {
      if (!S.done && !S.posted && (S.phone || S.name)) postLead(true);
    }, IDLE_MS);
  }

  /* ---------- conversation ---------- */
  function openPanel() {
    S.open = true;
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    document.body.classList.add("tc-chat-open");
    if (!S.started) {
      S.started = true;
      botSay([
        "أهلاً بيك. أنا مساعد المستشار العقاري — بساعدك تختار وتفهم الفرق قبل ما تدفع.",
        "اسمك إيه؟"
      ], function () { input.focus(); });
    } else {
      input.focus();
    }
  }

  function closePanel() {
    S.open = false;
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    document.body.classList.remove("tc-chat-open");
  }

  function stepChips() {
    if (!S.session) return setChips([]);
    var a = S.session.answers;
    if (S.session.step === "budget" || (a.budgetFrom == null && !a.budgetVague)) {
      return setChips(["2 مليون", "3 مليون", "5 مليون", "مش متأكد"]);
    }
    if (!a.payMethod) return setChips(["كاش", "تقسيط", "تقسيط ومقدم 500 ألف"]);
    if (a.timingMonths == null) return setChips(["دلوقتي", "خلال 3 شهور", "بعد سنة", "لسه بدري"]);
    setChips([]);
  }

  function runEngine(text) {
    var out = E.respond(S.session, text);
    armIdle();
    botSay(out.messages, function () {
      var st = S.session.status;
      if (st === "qualified" || st === "handoff" || st === "nurture" || st === "lost") {
        S.done = true;
        setChips([]);
        finish();
      } else {
        stepChips();
      }
    });
  }

  function finish() {
    clearTimeout(S.idleTimer);
    if (!document.getElementById("tcSaved")) {
      var p = document.createElement("p");
      p.id = "tcSaved";
      p.className = "tc-chat-saved";
      p.textContent = "بنسجّل طلبك…";
      form.insertAdjacentElement("afterend", p);
    }
    postLead(false);
    input.disabled = true;
    var btn = form.querySelector("button");
    if (btn) btn.disabled = true;
  }

  function send(raw) {
    var text = String(raw || "").trim();
    if (!text || S.done || S.typing) return;
    addMsg("client", text);
    input.value = "";

    if (S.stage === "name") {
      if (looksLikeName(text)) {
        S.name = text.replace(/\s+/g, " ").trim().slice(0, 60);
        S.stage = "phone";
        botSay(["تشرفنا يا " + firstName() + ". رقم الموبايل اللي نكلمك عليه؟"], function () { input.focus(); });
        return;
      }
      S.nameTries++;
      /* رد مش اسم: لو سؤال، بنطمّنه إننا هنجاوب، وبنسأل الاسم تاني — وبعد مرتين بنكمّل */
      if (S.nameTries >= 2) {
        S.name = "";
        S.stage = "phone";
        botSay(["مفيش مشكلة، نكمّل من غير الاسم. رقم الموبايل اللي نكلمك عليه؟"], function () { input.focus(); });
        return;
      }
      var asked = /[?؟]/.test(text) || NOT_NAME.test(normAr(text));
      botSay([asked
        ? "هجاوبك على أي سؤال بعد سؤالين صغيرين. بس محتاج اسمك الأول — تكتبه إزاي؟"
        : "معلش، ممكن تكتب اسمك؟ (الاسم الأول كفاية)"]);
      return;
    }

    if (S.stage === "phone") {
      var problem = phoneProblem(text);
      if (problem) {
        S.phoneTries++;
        var hint = {
          no_digits: "الرقم بيتكوّن من أرقام بس — اكتبه كده: 01012345678",
          letters: "الرقم بيتكوّن من أرقام بس من غير حروف — اكتبه كده: 01012345678",
          short: "ناقص أرقام: الرقم المصري 11 رقم — اكتبه كده: 01012345678",
          long: "الرقم أطول من 11 رقم — اكتبه من غير كود الدولة: 01012345678",
          prefix: "الرقم لازم يبدأ بـ01 (010 أو 011 أو 012 أو 015) — مثال: 01012345678",
          bad: "شكل الرقم مش مظبوط — مثال: 01012345678"
        }[problem];
        if (S.phoneTries >= 2) {
          /* العميل مايتعلقش: بنكمّل ونبعت الليد من غير رقم */
          S.phone = "";
          S.phoneSkipped = String(text).slice(0, 40);
          S.stage = "chat";
          S.session = E.createSession({ id: "", name: S.name, phone: "", source: "site-chat", project: "" });
          armIdle();
          botSay(["تمام، نكمّل عادي. " + hint + " لو حبيت تضيفه في أي وقت اكتبه وأنا أسجله."], function () { input.focus(); });
          botSay(E.start(S.session), function () { stepChips(); input.focus(); });
          return;
        }
        botSay([hint + " — جرّب تاني، أو اكتبه على واتساب من الزرار تحت."]);
        setChips(["01012345678"]);
        return;
      }
      S.phone = normPhone(text);
      S.stage = "chat";
      S.session = E.createSession({ id: "", name: S.name, phone: S.phone, source: "site-chat", project: "" });
      armIdle();
      botSay(E.start(S.session), function () { stepChips(); input.focus(); });
      return;
    }

    /* لو النمرة ناقصة والعميل كتبها في وسط الكلام، بنسجّلها */
    if (!S.phone) {
      var maybe = phoneProblem(text) === null ? normPhone(text) : "";
      if (maybe) { S.phone = maybe; botSay(["سجلت رقمك: " + maybe + "."], function () { input.focus(); }); }
    }

    runEngine(text);
  }

  /* ---------- wiring ---------- */
  form.addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });
  fab.addEventListener("click", function () { S.open ? closePanel() : openPanel(); });
  closeBtn.addEventListener("click", closePanel);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && S.open) closePanel();
  });
  /* open from any link on the page marked data-chat */
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-chat]");
    if (t) { e.preventDefault(); if (!S.open) openPanel(); }
  });
})();
