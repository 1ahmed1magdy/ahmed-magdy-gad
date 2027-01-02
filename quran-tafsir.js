/* ==========================================================================
   موقع الأستاذ أحمد مجدي جاد
   وحدة القرآن الكريم الكامل (بحث وعدّاد الكلمات) + قسم التفسير (13 مفسرًا كاملًا)
   ========================================================================== */

(function () {
  "use strict";

  const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  const TAFSIR_CDN = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir";

  const TAFSIRS = [
    { slug: "ar-tafsir-muyassar", name: "التفسير الميسر", author: "مجمع الملك فهد لطباعة المصحف الشريف", style: "مبسط ومعاصر" },
    { slug: "ar-tafsir-al-mukhtasar", name: "المختصر في التفسير", author: "مركز تفسير للدراسات القرآنية", style: "مختصر واضح" },
    { slug: "ar-tafseer-al-saddi", name: "تفسير السعدي", author: "الشيخ عبد الرحمن بن ناصر السعدي", style: "تربوي وميسّر" },
    { slug: "ar-tafsir-al-jalalayn", name: "تفسير الجلالين", author: "جلال الدين المحلي وجلال الدين السيوطي", style: "وجيز لغوي" },
    { slug: "ar-tafsir-ibn-kathir", name: "تفسير ابن كثير", author: "الحافظ إسماعيل بن كثير", style: "بالمأثور" },
    { slug: "ar-tafsir-al-tabari", name: "تفسير الطبري", author: "الإمام أبو جعفر بن جرير الطبري", style: "جامع البيان" },
    { slug: "ar-tafseer-al-qurtubi", name: "تفسير القرطبي", author: "الإمام محمد بن أحمد القرطبي", style: "فقهي وأحكام" },
    { slug: "ar-tafsir-al-baghawi", name: "تفسير البغوي", author: "الإمام الحسين بن مسعود البغوي", style: "معالم التنزيل" },
    { slug: "ar-tafsir-al-wasit", name: "التفسير الوسيط", author: "د. محمد سيد طنطاوي", style: "معاصر وتحليلي" },
    { slug: "ar-tafseer-tahrir-al-tanwir", name: "التحرير والتنوير", author: "العلامة محمد الطاهر بن عاشور", style: "بلاغي ومقاصدي" },
    { slug: "ar-tafsir-al-khazin", name: "تفسير الخازن", author: "الإمام علاء الدين الخازن", style: "لباب التأويل" },
    { slug: "ar-tafsir-al-shirbini", name: "السراج المنير", author: "الإمام الخطيب الشربيني", style: "لغوي وفقهي" },
    { slug: "ar-tafsir-marah-labid", name: "مراح لبيد", author: "الإمام محمد النووي الجاوي", style: "التفسير المنير" }
  ];

  const QUICK_SEARCH_WORDS = ["يوم", "شهر", "عيسى", "آدم", "الدنيا", "الآخرة", "الصلاة", "الرحمة", "مريم", "محمد", "الحديد", "مصر", "القدر", "الجنة"];

  const qState = {
    data: null,           // Array of [num, name, type(0/1), ayahs[]]
    normAyahs: null,      // Precomputed normalized strings for instant search
    loading: false,
    error: "",
    mode: "search",       // "search" | "read"
    query: "",
    matchMode: "prefix",  // "prefix" | "exact" | "contains"
    surahFilter: 0,       // 0 = all surahs
    resultsLimit: 40,
    lastMatches: [],
    lastTotalCount: 0,
    lastSurahCounts: [],
    readSurah: 1
  };

  const tState = {
    surah: 19,
    ayah: 33,
    selectedSlug: "ar-tafsir-muyassar",
    compareMode: false,
    compareSlugs: ["ar-tafsir-muyassar", "ar-tafseer-al-saddi", "ar-tafsir-ibn-kathir"],
    cache: new Map()      // key: `${slug}:${surah}:${ayah}` -> text
  };

  function arNum(val) {
    return String(val ?? "").replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normArabic(text) {
    return String(text ?? "")
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\ufeff]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[۞]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function showToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(window.__amgToastTimer);
    window.__amgToastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  async function ensureQuranLoaded() {
    if (qState.data) return true;
    if (qState.loading) return false;
    qState.loading = true;
    qState.error = "";
    renderQuranView();
    renderTafsirView();

    try {
      const resp = await fetch("quran-data.json");
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      qState.data = data;

      // تجهيز فهرس مبسط بدون تشكيل لسرعة فائقة في البحث وعدّ الكلمات
      const idx = [];
      for (const [sn, name, typ, ayahs] of data) {
        for (let i = 0; i < ayahs.length; i++) {
          const orig = ayahs[i];
          const norm = normArabic(orig);
          const tokens = norm.split(" ").filter(Boolean);
          idx.push({ sn, name, typ, an: i + 1, orig, norm, tokens });
        }
      }
      qState.normAyahs = idx;
      qState.loading = false;
      renderQuranView();
      renderTafsirView();
      return true;
    } catch (err) {
      qState.loading = false;
      qState.error = "تعذّر تحميل نص القرآن الكريم الآن. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.";
      renderQuranView();
      renderTafsirView();
      return false;
    }
  }

  function tokenMatches(tok, nq, mode) {
    if (mode === "exact") return tok === nq;
    if (mode === "prefix") {
      if (tok === nq) return true;
      // مطابقة الكلمة مع السوابق العربية الشائعة (و، ف، ب، ل، ك، ال)
      const variants = [
        "و" + nq, "ف" + nq, "ب" + nq, "ل" + nq, "ك" + nq,
        "ال" + nq, "وال" + nq, "فال" + nq, "بال" + nq, "كال" + nq, "لل" + nq, "ولل" + nq,
        nq + "ا", "و" + nq + "ا", "ب" + nq + "ا", "ف" + nq + "ا", "ل" + nq + "ا"
      ];
      if (nq.startsWith("ال")) {
        const bare = nq.slice(2);
        variants.push(
          "و" + nq, "ف" + nq, "ب" + nq, "ك" + nq, "لل" + bare, "ولل" + bare, "وب" + nq, "وبال" + bare
        );
      } else {
        variants.push("وبال" + nq);
      }
      return variants.includes(tok);
    }
    return tok.includes(nq);
  }

  // إبراز الكلمة المطابقة داخل النص الأصلي المشكّل
  function highlightOriginalAyah(orig, rawQuery, mode) {
    const nq = normArabic(rawQuery);
    if (!nq) return esc(orig);
    if (nq.includes(" ")) {
      // إبراز العبارة كاملة عند البحث عن عدة كلمات
      const words = orig.split(/\s+/);
      const qWords = nq.split(" ");
      const out = [];
      for (let i = 0; i < words.length; i++) {
        let match = false;
        if (i + qWords.length <= words.length) {
          match = qWords.every((qw, k) => normArabic(words[i + k]).includes(qw));
        }
        if (match) {
          const span = words.slice(i, i + qWords.length).map(esc).join(" ");
          out.push(`<mark class="q-hl">${span}</mark>`);
          i += qWords.length - 1;
        } else {
          out.push(esc(words[i]));
        }
      }
      return out.join(" ");
    }

    return orig
      .split(/\s+/)
      .map((w) => {
        const nw = normArabic(w);
        if (nw && tokenMatches(nw, nq, mode)) {
          return `<mark class="q-hl">${esc(w)}</mark>`;
        }
        return esc(w);
      })
      .join(" ");
  }

  function runConcordance() {
    if (!qState.normAyahs) return;
    const raw = qState.query.trim();
    const nq = normArabic(raw);
    if (!nq) {
      qState.lastMatches = [];
      qState.lastTotalCount = 0;
      qState.lastSurahCounts = [];
      return;
    }

    const isPhrase = nq.includes(" ");
    const matches = [];
    let totalOccurrences = 0;
    const surahMap = new Map();

    for (const item of qState.normAyahs) {
      let count = 0;
      if (isPhrase) {
        let pos = item.norm.indexOf(nq);
        while (pos !== -1) {
          count++;
          pos = item.norm.indexOf(nq, pos + nq.length);
        }
      } else if (qState.matchMode === "contains") {
        for (const tok of item.tokens) {
          if (tok.includes(nq)) count++;
        }
      } else {
        for (const tok of item.tokens) {
          if (tokenMatches(tok, nq, qState.matchMode)) count++;
        }
      }

      if (count > 0) {
        totalOccurrences += count;
        const prev = surahMap.get(item.sn) || { sn: item.sn, name: item.name, count: 0, ayahs: 0 };
        prev.count += count;
        prev.ayahs += 1;
        surahMap.set(item.sn, prev);
        matches.push({ ...item, count });
      }
    }

    qState.lastMatches = matches;
    qState.lastTotalCount = totalOccurrences;
    qState.lastSurahCounts = Array.from(surahMap.values()).sort((a, b) => b.count - a.count);
  }

  function buildQuranShell() {
    const view = document.getElementById("viewQuran");
    if (!view || view.dataset.built === "1") return;
    view.dataset.built = "1";
    view.innerHTML = `
      <div class="section-intro">
        <span class="badge badge-category">القرآن الكريم كاملًا · 114 سورة · 6,236 آية</span>
        <h1 class="hero-title quran-page-title">المصحف الشريف وعدّاد الكلمات</h1>
        <p class="hero-desc">
          ابحث عن أي كلمة أو عبارة في القرآن الكريم لتعرف فورًا <strong>عدد مرات ورودها بالضبط</strong>
          و<strong>جميع السور والآيات</strong> التي ذُكرت فيها، مع إمكانية تصفح المصحف كاملًا والانتقال المباشر إلى التفسير.
        </p>
      </div>

      <div class="submode-bar" role="tablist" aria-label="وضع عرض القرآن">
        <button type="button" class="submode-btn is-active" data-qmode="search">البحث وعدّاد الكلمات</button>
        <button type="button" class="submode-btn" data-qmode="read">تصفح المصحف كاملًا</button>
      </div>

      <div id="quranDynamicBody"></div>
    `;

    view.addEventListener("click", (e) => {
      const modeBtn = e.target.closest("[data-qmode]");
      if (modeBtn) {
        qState.mode = modeBtn.dataset.qmode;
        view.querySelectorAll("[data-qmode]").forEach((b) => b.classList.toggle("is-active", b.dataset.qmode === qState.mode));
        renderQuranView();
        return;
      }
      const quick = e.target.closest("[data-qword]");
      if (quick) {
        qState.query = quick.dataset.qword;
        qState.surahFilter = 0;
        qState.resultsLimit = 40;
        runConcordance();
        renderQuranView();
        return;
      }
      const sf = e.target.closest("[data-qsurah-filter]");
      if (sf) {
        const sn = Number(sf.dataset.qsurahFilter);
        qState.surahFilter = qState.surahFilter === sn ? 0 : sn;
        qState.resultsLimit = 40;
        renderQuranView();
        return;
      }
      const more = e.target.closest("[data-qmore]");
      if (more) {
        qState.resultsLimit = more.dataset.qmore === "all" ? qState.lastMatches.length + 100 : qState.resultsLimit + 40;
        renderQuranView();
        return;
      }
      const jump = e.target.closest("[data-open-tafsir]");
      if (jump) {
        const [sn, an] = jump.dataset.openTafsir.split(":").map(Number);
        openTafsirAt(sn, an);
        return;
      }
      const copyRes = e.target.closest("[data-qcopy]");
      if (copyRes) {
        copyConcordanceSummary();
        return;
      }
      const navS = e.target.closest("[data-read-nav]");
      if (navS) {
        const next = Math.min(114, Math.max(1, qState.readSurah + Number(navS.dataset.readNav)));
        qState.readSurah = next;
        renderQuranView();
        view.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      const retry = e.target.closest("[data-qretry]");
      if (retry) {
        ensureQuranLoaded();
      }
    });

    view.addEventListener("change", (e) => {
      if (e.target.id === "qMatchMode") {
        qState.matchMode = e.target.value;
        qState.resultsLimit = 40;
        runConcordance();
        renderQuranView();
      } else if (e.target.id === "qReadSurahSelect") {
        qState.readSurah = Number(e.target.value) || 1;
        renderQuranView();
      }
    });

    let searchTimer = null;
    view.addEventListener("input", (e) => {
      if (e.target.id === "qSearchInput") {
        const val = e.target.value;
        const selStart = e.target.selectionStart;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          qState.query = val;
          qState.surahFilter = 0;
          qState.resultsLimit = 40;
          runConcordance();
          renderQuranSearchResults();
        }, 120);
        // keep cursor naturally without rebuilding input
        void selStart;
      }
    });

    view.addEventListener("submit", (e) => {
      if (e.target.id === "qSearchForm") {
        e.preventDefault();
        const inp = document.getElementById("qSearchInput");
        qState.query = inp ? inp.value : "";
        qState.surahFilter = 0;
        qState.resultsLimit = 40;
        runConcordance();
        renderQuranSearchResults();
      }
    });
  }

  function copyConcordanceSummary() {
    if (!qState.query.trim()) return;
    const surahLines = qState.lastSurahCounts
      .slice(0, 15)
      .map((s) => `- سورة ${s.name}: ${arNum(s.count)} مرة (${arNum(s.ayahs)} آية)`)
      .join("\n");
    const txt = [
      `🔍 إحصاء قرآني للفظ: «${qState.query.trim()}»`,
      `• إجمالي مرات التكرار: ${arNum(qState.lastTotalCount)}`,
      `• عدد الآيات: ${arNum(qState.lastMatches.length)}`,
      `• عدد السور: ${arNum(qState.lastSurahCounts.length)}`,
      "",
      "أبرز السور:",
      surahLines,
      "",
      "— موقع الأستاذ أحمد مجدي جاد (المصحف الشريف وعدّاد الكلمات)"
    ].join("\n");
    navigator.clipboard?.writeText(txt).then(
      () => showToast("تم نسخ الإحصاء والنتائج للمشاركة"),
      () => showToast("تعذّر النسخ التلقائي")
    );
  }

  function renderQuranSearchResults() {
    const resWrap = document.getElementById("qResultsContainer");
    if (!resWrap) return;

    const raw = qState.query.trim();
    if (!raw) {
      resWrap.innerHTML = `
        <div class="q-empty-prompt">
          اكتب أي كلمة في مربع البحث أعلاه (أو اضغط إحدى الكلمات السريعة) لعرض عدد مرات ورودها في القرآن كاملًا مع قائمة كل السور والآيات.
        </div>
      `;
      return;
    }

    const filtered = qState.surahFilter
      ? qState.lastMatches.filter((m) => m.sn === qState.surahFilter)
      : qState.lastMatches;

    if (qState.lastMatches.length === 0) {
      resWrap.innerHTML = `
        <div class="empty-state">
          <h3>لم يُعثر على «${esc(raw)}»</h3>
          <p>جرّب تغيير وضع المطابقة إلى «بحث جزئي (يحتوي على)» أو إزالة الهمزة/التعريف.</p>
        </div>
      `;
      return;
    }

    const shown = filtered.slice(0, qState.resultsLimit);
    const remaining = filtered.length - shown.length;

    const surahChips = qState.lastSurahCounts
      .map(
        (s) => `
          <button type="button" class="filter-chip ${qState.surahFilter === s.sn ? "is-active" : ""}" data-qsurah-filter="${s.sn}">
            ${esc(s.name)} <span class="chip-count">(${arNum(s.count)})</span>
          </button>
        `
      )
      .join("");

    const ayahRows = shown
      .map(
        (m) => `
          <article class="q-ayah-card">
            <div class="q-ayah-head">
              <div class="q-ayah-meta">
                <span class="badge badge-category">سورة ${esc(m.name)} (${arNum(m.sn)})</span>
                <span class="badge badge-surah">آية ${arNum(m.an)}</span>
                ${m.count > 1 ? `<span class="badge badge-featured">${arNum(m.count)} مرات في الآية</span>` : ""}
              </div>
              <button type="button" class="text-btn" data-open-tafsir="${m.sn}:${m.an}">تفسير الآية ←</button>
            </div>
            <p class="q-ayah-text">﴿ ${highlightOriginalAyah(m.orig, raw, qState.matchMode)} ﴾</p>
          </article>
        `
      )
      .join("");

    const moreHtml =
      remaining > 0
        ? `
          <div class="load-more-wrap">
            <button type="button" class="btn btn-primary btn-sm" data-qmore="step">عرض المزيد (+${arNum(Math.min(40, remaining))} آية)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-qmore="all">عرض كل الآيات (${arNum(filtered.length)})</button>
          </div>
        `
        : "";

    resWrap.innerHTML = `
      <div class="q-stats-grid">
        <div class="q-stat-box">
          <span class="q-stat-val">${arNum(qState.lastTotalCount)}</span>
          <span class="q-stat-lbl">إجمالي مرات التكرار</span>
        </div>
        <div class="q-stat-box">
          <span class="q-stat-val">${arNum(qState.lastMatches.length)}</span>
          <span class="q-stat-lbl">عدد الآيات</span>
        </div>
        <div class="q-stat-box">
          <span class="q-stat-val">${arNum(qState.lastSurahCounts.length)}</span>
          <span class="q-stat-lbl">عدد السور</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm q-copy-btn" data-qcopy="1">
          نسخ الإحصاء
        </button>
      </div>

      <div class="q-surah-dist">
        <div class="q-dist-title">
          السور التي وردت فيها الكلمة (${arNum(qState.lastSurahCounts.length)} سورة) — اضغط أي سورة لتصفية الآيات:
        </div>
        <div class="chips-scroll">
          <button type="button" class="filter-chip ${qState.surahFilter === 0 ? "is-active" : ""}" data-qsurah-filter="0">
            كل السور (${arNum(qState.lastTotalCount)})
          </button>
          ${surahChips}
        </div>
      </div>

      <div class="q-ayahs-list">${ayahRows}</div>
      ${moreHtml}
    `;
  }

  function renderQuranView() {
    buildQuranShell();
    const body = document.getElementById("quranDynamicBody");
    if (!body) return;

    if (qState.loading) {
      body.innerHTML = `<div class="loading-box">جاري تحميل نص القرآن الكريم كاملًا (114 سورة / 6,236 آية)...</div>`;
      return;
    }
    if (qState.error) {
      body.innerHTML = `
        <div class="empty-state">
          <h3>تعذّر التحميل</h3>
          <p>${esc(qState.error)}</p>
          <button type="button" class="btn btn-primary btn-sm" data-qretry="1">إعادة المحاولة</button>
        </div>
      `;
      return;
    }
    if (!qState.data) {
      body.innerHTML = `<div class="loading-box">جاري تجهيز المصحف الشريف...</div>`;
      return;
    }

    if (qState.mode === "search") {
      body.innerHTML = `
        <section class="toolbar">
          <form id="qSearchForm" class="search-row">
            <div class="search-box">
              <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input
                type="search"
                id="qSearchInput"
                class="search-input"
                value="${esc(qState.query)}"
                placeholder="اكتب أي كلمة أو عبارة في القرآن... (مثل: عيسى، يوم، شهر، الرحمن، سبع سماوات)"
                aria-label="ابحث في كلمات القرآن الكريم"
              />
            </div>
            <select id="qMatchMode" class="select-input" aria-label="طريقة المطابقة">
              <option value="prefix" ${qState.matchMode === "prefix" ? "selected" : ""}>مطابقة الكلمة (مع و/ف/ب/ل/ال)</option>
              <option value="exact" ${qState.matchMode === "exact" ? "selected" : ""}>مطابقة حرفية تمامًا</option>
              <option value="contains" ${qState.matchMode === "contains" ? "selected" : ""}>بحث جزئي (يحتوي على)</option>
            </select>
          </form>

          <div class="chips-row">
            <div class="chips-scroll">
              <span class="quick-lbl">جرّب سريعًا:</span>
              ${QUICK_SEARCH_WORDS.map((w) => `<button type="button" class="filter-chip" data-qword="${esc(w)}">${esc(w)}</button>`).join("")}
            </div>
          </div>
        </section>

        <div id="qResultsContainer"></div>
      `;
      renderQuranSearchResults();
    } else {
      const sObj = qState.data[qState.readSurah - 1];
      const [sn, name, typ, ayahs] = sObj;
      const options = qState.data
        .map(([num, nm, tp, ay]) => `<option value="${num}" ${num === sn ? "selected" : ""}>${arNum(num)}. سورة ${esc(nm)} (${tp === 0 ? "مكية" : "مدنية"} · ${arNum(ay.length)} آية)</option>`)
        .join("");

      const ayahsHtml = ayahs
        .map(
          (t, idx) => `
            <span class="mushaf-ayah">
              ${esc(t)}
              <button type="button" class="ayah-num-btn" data-open-tafsir="${sn}:${idx + 1}" title="عرض تفسير الآية ${arNum(idx + 1)}">﴿${arNum(idx + 1)}﴾</button>
            </span>
          `
        )
        .join(" ");

      body.innerHTML = `
        <div class="mushaf-controls">
          <button type="button" class="btn btn-secondary btn-sm" data-read-nav="-1" ${sn <= 1 ? "disabled" : ""}>السورة السابقة</button>
          <select id="qReadSurahSelect" class="select-input mushaf-select" aria-label="اختر السورة">${options}</select>
          <button type="button" class="btn btn-secondary btn-sm" data-read-nav="1" ${sn >= 114 ? "disabled" : ""}>السورة التالية</button>
        </div>

        <article class="mushaf-card">
          <header class="mushaf-header">
            <span class="badge badge-surah">${typ === 0 ? "مكية" : "مدنية"} · ${arNum(ayahs.length)} آية · ترتيب ${arNum(sn)}</span>
            <h2 class="mushaf-title">سورة ${esc(name)}</h2>
            <p class="mushaf-hint">اضغط على أي رقم آية ﴿﴾ لعرض تفسيرها لدى 13 مفسرًا</p>
            ${sn !== 1 && sn !== 9 ? `<p class="mushaf-basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>` : ""}
          </header>
          <div class="mushaf-text">${ayahsHtml}</div>
        </article>
      `;
    }
  }

  /* --------------------------------------------------------------------------
     قسم التفسير — 13 مفسرًا كاملًا للقرآن الكريم
     -------------------------------------------------------------------------- */

  function buildTafsirShell() {
    const view = document.getElementById("viewTafsir");
    if (!view || view.dataset.built === "1") return;
    view.dataset.built = "1";
    view.innerHTML = `
      <div class="section-intro">
        <span class="badge badge-category">13 مفسرًا كاملًا للقرآن الكريم</span>
        <h1 class="hero-title quran-page-title">مكتبة التفسير والمقارنة</h1>
        <p class="hero-desc">
          اختر أي سورة وأي آية واقرأ تفسيرها عبر <strong>13 تفسيرًا معتمدًا ومشهورًا</strong>
          (الميسر، المختصر، السعدي، الجلالين، ابن كثير، الطبري، القرطبي، البغوي، الوسيط، التحرير والتنوير، الخازن، السراج المنير، ومراح لبيد).
        </p>
      </div>
      <div id="tafsirDynamicBody"></div>
    `;

    view.addEventListener("change", (e) => {
      if (e.target.id === "tSurahSelect") {
        tState.surah = Number(e.target.value) || 1;
        tState.ayah = 1;
        renderTafsirView();
      } else if (e.target.id === "tAyahSelect") {
        tState.ayah = Number(e.target.value) || 1;
        renderTafsirView();
      }
    });

    view.addEventListener("click", (e) => {
      const pickT = e.target.closest("[data-tafsir-slug]");
      if (pickT) {
        const slug = pickT.dataset.tafsirSlug;
        if (tState.compareMode) {
          const idx = tState.compareSlugs.indexOf(slug);
          if (idx !== -1 && tState.compareSlugs.length > 1) tState.compareSlugs.splice(idx, 1);
          else if (idx === -1) tState.compareSlugs.push(slug);
        } else {
          tState.selectedSlug = slug;
        }
        renderTafsirView();
        return;
      }
      const modeToggle = e.target.closest("[data-tcompare]");
      if (modeToggle) {
        tState.compareMode = !tState.compareMode;
        renderTafsirView();
        return;
      }
      const loadAll = e.target.closest("[data-tloadall]");
      if (loadAll) {
        tState.compareMode = true;
        tState.compareSlugs = TAFSIRS.map((t) => t.slug);
        renderTafsirView();
        return;
      }
      const navA = e.target.closest("[data-tayah-nav]");
      if (navA && qState.data) {
        const sObj = qState.data[tState.surah - 1];
        const next = tState.ayah + Number(navA.dataset.tayahNav);
        if (next >= 1 && next <= sObj[3].length) {
          tState.ayah = next;
          renderTafsirView();
        }
        return;
      }
      const copyBtn = e.target.closest("[data-copy-tafsir]");
      if (copyBtn) {
        const slug = copyBtn.dataset.copyTafsir;
        const info = TAFSIRS.find((t) => t.slug === slug);
        const text = tState.cache.get(`${slug}:${tState.surah}:${tState.ayah}`) || "";
        const sObj = qState.data?.[tState.surah - 1];
        if (text && sObj) {
          const full = [
            `﴿ ${sObj[3][tState.ayah - 1]} ﴾ [سورة ${sObj[1]}: ${arNum(tState.ayah)}]`,
            "",
            `📖 ${info ? info.name : slug}:`,
            text,
            "",
            "— موقع الأستاذ أحمد مجدي جاد"
          ].join("\n");
          navigator.clipboard?.writeText(full).then(
            () => showToast("تم نسخ التفسير مع الآية"),
            () => showToast("تعذّر النسخ التلقائي")
          );
        }
        return;
      }
      const retry = e.target.closest("[data-tretry]");
      if (retry) {
        ensureQuranLoaded();
      }
    });
  }

  async function fetchTafsirText(slug, surah, ayah) {
    const key = `${slug}:${surah}:${ayah}`;
    if (tState.cache.has(key)) return tState.cache.get(key);
    const url = `${TAFSIR_CDN}/${slug}/${surah}/${ayah}.json`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const data = await resp.json();
    const txt = (data.text || "").trim() || "لا يوجد نص مستقل لهذه الآية في هذا التفسير.";
    tState.cache.set(key, txt);
    return txt;
  }

  function renderTafsirView() {
    buildTafsirShell();
    const body = document.getElementById("tafsirDynamicBody");
    if (!body) return;

    if (qState.loading) {
      body.innerHTML = `<div class="loading-box">جاري تحميل بيانات السور والآيات...</div>`;
      return;
    }
    if (qState.error) {
      body.innerHTML = `
        <div class="empty-state">
          <h3>تعذّر التحميل</h3>
          <p>${esc(qState.error)}</p>
          <button type="button" class="btn btn-primary btn-sm" data-tretry="1">إعادة المحاولة</button>
        </div>
      `;
      return;
    }
    if (!qState.data) {
      body.innerHTML = `<div class="loading-box">جاري تجهيز مكتبة التفسير...</div>`;
      return;
    }

    const sObj = qState.data[tState.surah - 1];
    const [sn, sName, sTyp, ayahs] = sObj;
    const ayahText = ayahs[tState.ayah - 1] || "";

    const surahOpts = qState.data
      .map(([num, nm, , ay]) => `<option value="${num}" ${num === sn ? "selected" : ""}>${arNum(num)}. ${esc(nm)} (${arNum(ay.length)} آية)</option>`)
      .join("");
    const ayahOpts = ayahs
      .map((_, i) => `<option value="${i + 1}" ${i + 1 === tState.ayah ? "selected" : ""}>آية ${arNum(i + 1)}</option>`)
      .join("");

    const activeSlugs = tState.compareMode ? tState.compareSlugs : [tState.selectedSlug];

    const chipsHtml = TAFSIRS.map((t) => {
      const on = activeSlugs.includes(t.slug);
      return `<button type="button" class="filter-chip ${on ? "is-active" : ""}" data-tafsir-slug="${t.slug}" title="${esc(t.author)}">${esc(t.name)}</button>`;
    }).join("");

    const panelsHtml = activeSlugs
      .map((slug) => {
        const t = TAFSIRS.find((x) => x.slug === slug);
        const key = `${slug}:${sn}:${tState.ayah}`;
        const cached = tState.cache.get(key);
        return `
          <article class="tafsir-card" id="tpanel-${slug}">
            <div class="tafsir-card-head">
              <div>
                <h3 class="tafsir-card-title">${esc(t.name)}</h3>
                <p class="tafsir-card-author">${esc(t.author)} · ${esc(t.style)}</p>
              </div>
              <button type="button" class="action-btn" data-copy-tafsir="${slug}" title="نسخ التفسير">نسخ</button>
            </div>
            <div class="tafsir-card-body" data-tcontent="${slug}">
              ${cached ? formatTafsirParagraphs(cached) : `<p class="tafsir-loading">جاري تحميل تفسير ${esc(t.name)}...</p>`}
            </div>
          </article>
        `;
      })
      .join("");

    body.innerHTML = `
      <section class="toolbar">
        <div class="tafsir-select-row">
          <button type="button" class="btn btn-secondary btn-sm" data-tayah-nav="-1" ${tState.ayah <= 1 ? "disabled" : ""}>الآية السابقة</button>
          <select id="tSurahSelect" class="select-input" aria-label="اختر السورة">${surahOpts}</select>
          <select id="tAyahSelect" class="select-input" aria-label="اختر الآية">${ayahOpts}</select>
          <button type="button" class="btn btn-secondary btn-sm" data-tayah-nav="1" ${tState.ayah >= ayahs.length ? "disabled" : ""}>الآية التالية</button>
        </div>

        <div class="tafsir-mode-row">
          <span class="badge badge-surah">${sTyp === 0 ? "مكية" : "مدنية"} · ${arNum(ayahs.length)} آية</span>
          <div class="actions-group">
            <button type="button" class="btn btn-sm ${tState.compareMode ? "btn-primary" : "btn-secondary"}" data-tcompare="1">
              ${tState.compareMode ? "✓ وضع المقارنة مفعّل" : "مقارنة عدة مفسرين"}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-tloadall="1">
              عرض كل الـ 13 مفسرًا
            </button>
          </div>
        </div>
      </section>

      <div class="verse-box tafsir-verse-box">
        <p class="verse-text">﴿ ${esc(ayahText)} ﴾</p>
        <span class="verse-ref">سورة ${esc(sName)} · الآية ${arNum(tState.ayah)}</span>
      </div>

      <div class="tafsir-chips-wrap">
        <div class="q-dist-title">${tState.compareMode ? "اختر المفسرين للمقارنة:" : "اختر المفسر (13 مفسرًا متاحًا):"}</div>
        <div class="chips-scroll">${chipsHtml}</div>
      </div>

      <div class="tafsir-results">${panelsHtml}</div>
    `;

    // تحميل التفاسير غير المحفوظة مؤقتًا بالتوازي
    const reqSurah = sn;
    const reqAyah = tState.ayah;
    activeSlugs.forEach((slug) => {
      const key = `${slug}:${reqSurah}:${reqAyah}`;
      if (tState.cache.has(key)) return;
      fetchTafsirText(slug, reqSurah, reqAyah)
        .then((txt) => {
          if (tState.surah !== reqSurah || tState.ayah !== reqAyah) return;
          const el = document.querySelector(`[data-tcontent="${slug}"]`);
          if (el) el.innerHTML = formatTafsirParagraphs(txt);
        })
        .catch(() => {
          const el = document.querySelector(`[data-tcontent="${slug}"]`);
          if (el) el.innerHTML = `<p class="tafsir-error">تعذّر تحميل هذا التفسير الآن، جرّب مفسرًا آخر أو أعد المحاولة.</p>`;
        });
    });
  }

  function formatTafsirParagraphs(raw) {
    return esc(raw)
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${line}</p>`)
      .join("");
  }

  function openTafsirAt(sn, an) {
    tState.surah = sn;
    tState.ayah = an;
    if (typeof window.__amgSwitchView === "function") {
      window.__amgSwitchView("tafsir");
    } else {
      window.location.hash = "#tafsir";
    }
    ensureQuranLoaded().then(() => renderTafsirView());
  }

  // إتاحة الدوال للربط مع app.js
  window.__amgQuranModule = {
    onEnterQuran() {
      buildQuranShell();
      ensureQuranLoaded();
      renderQuranView();
    },
    onEnterTafsir() {
      buildTafsirShell();
      ensureQuranLoaded();
      renderTafsirView();
    },
    openTafsirAt
  };
})();
