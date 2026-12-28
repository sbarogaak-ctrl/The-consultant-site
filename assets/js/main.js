/* ============================================================
   The Consultant — landing page behaviour
   No dependencies. Progressive enhancement only.
   ============================================================ */
(function () {
  "use strict";

  var CFG = Object.assign({
    whatsapp: "201284974848",
    calculatorUrl: "",
    crm: { endpoint: "", method: "POST", apiKey: "", timeoutMs: 12000 },
    leadSource: "landing-page",
    saveDraft: true
  }, window.TC_CONFIG || {});

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- year ---------- */
  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- mobile nav ---------- */
  var toggle = $("#navToggle");
  var nav = $("#nav");
  if (toggle && nav) {
    var closeNav = function () {
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "افتح القائمة");
    };
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "اقفل القائمة" : "افتح القائمة");
    });
    $$("a", nav).forEach(function (a) { a.addEventListener("click", closeNav); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeNav();
    });
  }

  /* ---------- whatsapp deep links ---------- */
  var waBase = "https://wa.me/" + CFG.whatsapp;
  var waText = {
    "header": "السلام عليكم، عايز أستشير بخصوص شراء وحدة.",
    "hero": "السلام عليكم، عايز أستشير بخصوص شراء وحدة.",
    "area-tagamoa": "السلام عليكم، عايز أعرف أكتر عن وحدات في التجمع الخامس.",
    "area-capital": "السلام عليكم، عايز أعرف أكتر عن وحدات في العاصمة الإدارية.",
    "area-mostakbal": "السلام عليكم، عايز أعرف أكتر عن وحدات في مستقبل سيتي.",
    "form-side": "السلام عليكم، عايز أستشير بخصوص شراء وحدة.",
    "contact": "السلام عليكم، عايز أستشير بخصوص شراء وحدة.",
    "mobile-bar": "السلام عليكم، عايز أستشير بخصوص شراء وحدة."
  };
  $$("[data-wa]").forEach(function (a) {
    var key = a.getAttribute("data-wa");
    var text = waText[key];
    a.setAttribute("href", text ? waBase + "?text=" + encodeURIComponent(text) : waBase);
  });

  /* ---------- reveal on scroll ---------- */
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var targets = $$(".section-head, .card, .pillars li, .steps li, .tip, .hero-panel, .callout, .form, .contact-card");
  if (!reduce && "IntersectionObserver" in window) {
    targets.forEach(function (el) { el.classList.add("reveal"); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    targets.forEach(function (el) { io.observe(el); });
  }

  /* ---------- lead form ---------- */
  var form = $("#leadForm");
  if (!form) return;

  var statusEl = $("#formStatus");
  var submitBtn = $("#submitBtn");
  var DRAFT_KEY = "tc_lead_draft_v1";
  var FIELDS = ["name", "phone", "area", "budget", "message"];

  var setError = function (id, msg) {
    var input = document.getElementById(id);
    var err = document.getElementById(id + "-err");
    if (input) input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) {
      err.textContent = msg || "";
      err.hidden = !msg;
    }
    return !msg;
  };

  var normPhone = function (raw) {
    var v = String(raw || "").replace(/[\s\-().]/g, "");
    if (v.indexOf("+20") === 0) v = "0" + v.slice(3);
    else if (v.indexOf("0020") === 0) v = "0" + v.slice(4);
    else if (v.indexOf("20") === 0 && v.length === 12) v = "0" + v.slice(2);
    return v;
  };

  var validate = function () {
    var ok = true;
    var name = $("#name").value.trim();
    var phone = normPhone($("#phone").value);
    var area = $("#area").value;

    if (name.length < 3) ok = setError("name", "اكتب اسمك (3 حروف على الأقل).") && ok;
    else ok = setError("name", "") && ok;

    if (!/^01[0125][0-9]{8}$/.test(phone)) ok = setError("phone", "اكتب رقم موبايل مصري صحيح، مثال: 01012345678.") && ok;
    else ok = setError("phone", "") && ok;

    if (!area) ok = setError("area", "اختار المنطقة اللي بتفكر فيها.") && ok;
    else ok = setError("area", "") && ok;

    return ok;
  };

  /* live-clear errors as the visitor types */
  FIELDS.forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", function () {
      if (el.getAttribute("aria-invalid") === "true") setError(id, "");
    });
    el.addEventListener("change", function () {
      if (el.getAttribute("aria-invalid") === "true") setError(id, "");
    });
  });

  /* ---------- draft save / restore ---------- */
  var saveDraft = function () {
    if (!CFG.saveDraft) return;
    try {
      var data = {};
      FIELDS.forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.value) data[id] = el.value;
      });
      if (Object.keys(data).length) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: data, t: Date.now() }));
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (e) { /* storage blocked: ignore */ }
  };

  var clearDraft = function () {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  };

  (function restoreDraft() {
    if (!CFG.saveDraft) return;
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.v) return;
      /* drafts older than 14 days are dropped */
      if (Date.now() - (parsed.t || 0) > 14 * 24 * 60 * 60 * 1000) { clearDraft(); return; }
      FIELDS.forEach(function (id) {
        var el = document.getElementById(id);
        if (el && parsed.v[id] && !el.value) el.value = parsed.v[id];
      });
      if (statusEl && parsed.v.name) {
        statusEl.textContent = "رجّعنا اللي كتبته آخر مرة. كمّل من مكانه.";
        statusEl.className = "form-status";
      }
    } catch (e) {}
  })();

  form.addEventListener("input", saveDraft);

  var setStatus = function (msg, kind) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.className = "form-status" + (kind ? " is-" + kind : "");
  };

  var payload = function () {
    return {
      name: $("#name").value.trim(),
      phone: normPhone($("#phone").value),
      area: $("#area").value,
      budget: $("#budget").value || "",
      message: $("#message").value.trim(),
      source: CFG.leadSource,
      page: location.href,
      ts: new Date().toISOString()
    };
  };

  var toWhatsApp = function (data) {
    var lines = [
      "طلب استشارة من الموقع",
      "الاسم: " + data.name,
      "الموبايل: " + data.phone,
      "المنطقة: " + data.area
    ];
    if (data.budget) lines.push("الميزانية: " + data.budget);
    if (data.message) lines.push("ملاحظات: " + data.message);
    return waBase + "?text=" + encodeURIComponent(lines.join("\n"));
  };

  var setBusy = function (busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "بيتبعت…" : "ابعت الطلب";
  };

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if ($("#company") && $("#company").value) return; /* honeypot */
    if (!validate()) {
      setStatus("راجع الحقول المعلّمة بالأحمر.", "err");
      var firstBad = form.querySelector('[aria-invalid="true"]');
      if (firstBad) firstBad.focus();
      return;
    }

    var data = payload();
    setBusy(true);

    var finish = function (ok, msg) {
      setBusy(false);
      setStatus(msg, ok ? "ok" : "err");
    };

    /* no CRM configured yet → hand the lead to WhatsApp so nothing is lost */
    if (!CFG.crm.endpoint) {
      var url = toWhatsApp(data);
      clearDraft();
      finish(true, "تمام — بنفتح واتساب بالبيانات. لو مفتحش، اضغط زرار واتساب تحت.");
      window.open(url, "_blank", "noopener");
      return;
    }

    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, CFG.crm.timeoutMs || 12000);
    var headers = { "Content-Type": "text/plain;charset=utf-8" }; /* simple request: Apps Script مابيردّش على preflight */
    if (CFG.crm.apiKey) headers["X-Api-Key"] = CFG.crm.apiKey;

    fetch(CFG.crm.endpoint, {
      method: CFG.crm.method || "POST",
      headers: headers,
      body: JSON.stringify(data),
      signal: ctrl.signal,
      mode: "cors"
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      clearDraft();
      form.reset();
      finish(true, "وصلنا طلبك. هنكلمك على الرقم اللي كتبته.");
    }).catch(function () {
      clearTimeout(timer);
      /* keep the draft: the visitor must not lose what they typed */
      finish(false, "حصلت مشكلة وإحنا بنبعت الطلب. بياناتك محفوظة عندك — جرب تاني، أو ابعتلنا على واتساب.");
      var wa = document.createElement("a");
      wa.className = "btn btn-ghost btn-block";
      wa.style.marginTop = ".5rem";
      wa.href = toWhatsApp(data);
      wa.target = "_blank";
      wa.rel = "noopener";
      wa.textContent = "ابعت الطلب على واتساب";
      if (statusEl && !$("#waFallback")) {
        wa.id = "waFallback";
        statusEl.insertAdjacentElement("afterend", wa);
      }
    });
  });
})();
