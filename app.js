/* ==========================================================================
   موقع الأستاذ أحمد مجدي جاد — المنطق التفاعلي وحفظ البيانات محليًا
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "amg_miracles_entries_v3";
  const LEGACY_STORAGE_KEYS = ["amg_miracles_entries_v2", "ayat_wa_arqam_entries_v1"];
  const BOOKMARKS_KEY = "ayat_wa_arqam_bookmarks_v1";
  const PREFS_KEY = "ayat_wa_arqam_prefs_v1";
  const PAGE_STEP = 24;

  // الحالة العامة للتطبيق
  const state = {
    entries: [],
    bookmarks: new Set(),
    prefs: {
      theme: "light",
      arabicNumerals: true
    },
    search: "",
    category: "الكل",
    surah: "",
    sort: "featured",
    visibleLimit: PAGE_STEP,
    openIds: new Set(),
    pendingDeleteId: null,
    pendingImportData: null
  };

  // عناصر DOM
  const el = {
    numeralsToggle: document.getElementById("numeralsToggle"),
    numeralsLabel: document.getElementById("numeralsLabel"),
    themeToggle: document.getElementById("themeToggle"),
    dataMenuBtn: document.getElementById("dataMenuBtn"),
    mobileDataBtn: document.getElementById("mobileDataBtn"),
    dataMenu: document.getElementById("dataMenu"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    importJsonInput: document.getElementById("importJsonInput"),
    resetDataBtn: document.getElementById("resetDataBtn"),
    addEntryBtn: document.getElementById("addEntryBtn"),

    statTotal: document.getElementById("statTotal"),
    statSurahs: document.getElementById("statSurahs"),
    statCategories: document.getElementById("statCategories"),
    statBookmarks: document.getElementById("statBookmarks"),

    featuredSection: document.getElementById("featuredSection"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    surahFilter: document.getElementById("surahFilter"),
    sortSelect: document.getElementById("sortSelect"),
    categoryChips: document.getElementById("categoryChips"),
    toggleAllBtn: document.getElementById("toggleAllBtn"),
    resultsCount: document.getElementById("resultsCount"),
    clearFiltersBtn: document.getElementById("clearFiltersBtn"),
    qaList: document.getElementById("qaList"),
    emptyState: document.getElementById("emptyState"),
    emptyClearBtn: document.getElementById("emptyClearBtn"),
    emptyAddBtn: document.getElementById("emptyAddBtn"),

    entryModal: document.getElementById("entryModal"),
    modalTitle: document.getElementById("modalTitle"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    cancelModalBtn: document.getElementById("cancelModalBtn"),
    entryForm: document.getElementById("entryForm"),
    entryId: document.getElementById("entryId"),
    inputQuestion: document.getElementById("inputQuestion"),
    errQuestion: document.getElementById("errQuestion"),
    inputKeyNumber: document.getElementById("inputKeyNumber"),
    inputCategory: document.getElementById("inputCategory"),
    categorySuggestions: document.getElementById("categorySuggestions"),
    inputSurahName: document.getElementById("inputSurahName"),
    surahSuggestions: document.getElementById("surahSuggestions"),
    inputAyahRef: document.getElementById("inputAyahRef"),
    inputVerse: document.getElementById("inputVerse"),
    inputAnswer: document.getElementById("inputAnswer"),
    errAnswer: document.getElementById("errAnswer"),
    inputTags: document.getElementById("inputTags"),
    inputSource: document.getElementById("inputSource"),
    inputNote: document.getElementById("inputNote"),
    inputFeatured: document.getElementById("inputFeatured"),

    confirmModal: document.getElementById("confirmModal"),
    confirmTitle: document.getElementById("confirmTitle"),
    confirmMessage: document.getElementById("confirmMessage"),
    cancelConfirmBtn: document.getElementById("cancelConfirmBtn"),
    okConfirmBtn: document.getElementById("okConfirmBtn"),

    importModal: document.getElementById("importModal"),
    importMessage: document.getElementById("importMessage"),
    cancelImportBtn: document.getElementById("cancelImportBtn"),
    replaceImportBtn: document.getElementById("replaceImportBtn"),
    mergeImportBtn: document.getElementById("mergeImportBtn"),

    toast: document.getElementById("toast")
  };

  /* --------------------------------------------------------------------------
     أدوات مساعدة للنصوص العربية والأرقام والأمان
     -------------------------------------------------------------------------- */

  const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

  function formatDigits(value) {
    const str = String(value ?? "");
    if (state.prefs.arabicNumerals) {
      return str.replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
    }
    return str.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  }

  function normalizeArabic(text) {
    return String(text ?? "")
      .toLowerCase()
      // إزالة التشكيل والتطويل وعلامات الوقف القرآني
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      // توحيد الألف والهمزات والياء والتاء المربوطة
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      // توحيد الأرقام العربية للبحث الموحد
      .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
      .trim();
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatVerseHtml(verse, entry) {
    let html = escapeHtml(verse);
    // إبراز لطيف لكلمتي البداية والنهاية في مثال سورة مريم (يدعم ترتيبي التشكيل)
    if (entry && entry.id === "m-isa-alive") {
      html = html
        .replace(/إِن(?:ِّي|ِّي)/, '<span class="hl-word">$&</span>')
        .replace(/حَي(?:ًّا|ًّا)(?=[^ح]*$)/, '<span class="hl-word">$&</span>');
    }
    return formatDigits(html);
  }

  function getSurahOrder(name) {
    if (!name) return 999;
    const clean = name.replace(/^سورة\s+/, "").trim();
    return SURAH_ORDER[clean] || 999;
  }

  function generateId() {
    return "m-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2800);
  }

  /* --------------------------------------------------------------------------
     التخزين المحلي (localStorage)
     -------------------------------------------------------------------------- */

  function loadState() {
    try {
      const rawEntries = localStorage.getItem(STORAGE_KEY);
      if (rawEntries) {
        const parsed = JSON.parse(rawEntries);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.entries = parsed;
        } else {
          state.entries = structuredClone(DEFAULT_MIRACLES);
        }
      } else {
        state.entries = structuredClone(DEFAULT_MIRACLES);
        // دمج أي أسئلة أضافها المستخدم بنفسه في الإصدارات السابقة (v1/v2)
        const defaultIds = new Set(DEFAULT_MIRACLES.map((x) => x.id));
        const defaultQs = new Set(DEFAULT_MIRACLES.map((x) => normalizeArabic(x.question)));
        const customSeen = new Set();
        const custom = [];
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          const legacyRaw = localStorage.getItem(legacyKey);
          if (!legacyRaw) continue;
          const legacyParsed = JSON.parse(legacyRaw);
          if (!Array.isArray(legacyParsed)) continue;
          for (const x of legacyParsed) {
            if (!x || typeof x.question !== "string" || typeof x.answer !== "string") continue;
            const nq = normalizeArabic(x.question);
            if (!defaultIds.has(x.id) && !defaultQs.has(nq) && !customSeen.has(nq)) {
              customSeen.add(nq);
              custom.push(x);
            }
          }
        }
        if (custom.length > 0) {
          state.entries = [...custom, ...state.entries];
        }
        saveEntries();
      }

      const rawBookmarks = localStorage.getItem(BOOKMARKS_KEY);
      if (rawBookmarks) {
        const parsed = JSON.parse(rawBookmarks);
        if (Array.isArray(parsed)) state.bookmarks = new Set(parsed);
      }

      const rawPrefs = localStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs);
        state.prefs = { ...state.prefs, ...parsed };
      }
    } catch {
      state.entries = structuredClone(DEFAULT_MIRACLES);
    }

    // فتح أول بطاقة في القائمة افتراضيًا للوضوح الفوري
    const nonFeatured = state.entries.find((e) => !e.featured);
    if (nonFeatured) state.openIds.add(nonFeatured.id);
  }

  function saveEntries() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
    } catch {
      showToast("تعذّر الحفظ في المتصفح — يمكنك تصدير نسخة JSON.");
    }
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(Array.from(state.bookmarks)));
    } catch {
      // تجاهل
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
    } catch {
      // تجاهل
    }
  }

  /* --------------------------------------------------------------------------
     تطبيق المظهر وشكل الأرقام
     -------------------------------------------------------------------------- */

  function applyPrefs() {
    document.documentElement.setAttribute("data-theme", state.prefs.theme);
    el.numeralsLabel.textContent = state.prefs.arabicNumerals ? "١٢٣" : "123";
  }

  /* --------------------------------------------------------------------------
     التصفية والفرز
     -------------------------------------------------------------------------- */

  function getFilteredEntries(excludeFeaturedId = null) {
    const q = normalizeArabic(state.search);

    let list = state.entries.filter((item) => {
      if (excludeFeaturedId && item.id === excludeFeaturedId) return false;
      if (state.category === "المفضلة" && !state.bookmarks.has(item.id)) return false;
      if (state.category !== "الكل" && state.category !== "المفضلة" && item.category !== state.category) {
        return false;
      }
      if (state.surah && (item.surahName || "") !== state.surah) return false;

      if (q) {
        const haystack = normalizeArabic([
          item.question,
          item.answer,
          item.verse,
          item.surahName,
          item.ayahRef,
          item.keyNumber,
          item.category,
          item.note,
          item.sourceType,
          (item.tags || []).join(" ")
        ].join(" "));
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (state.sort === "featured") {
        if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (state.sort === "newest") {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (state.sort === "oldest") {
        return (a.createdAt || 0) - (b.createdAt || 0);
      }
      if (state.sort === "surah") {
        const diff = getSurahOrder(a.surahName) - getSurahOrder(b.surahName);
        if (diff !== 0) return diff;
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      return 0;
    });

    return list;
  }

  /* --------------------------------------------------------------------------
     بناء القوالب وعرض الواجهة
     -------------------------------------------------------------------------- */

  function formatRefLabel(item) {
    const surah = item.surahName ? item.surahName.trim() : "";
    const ayah = item.ayahRef ? formatDigits(item.ayahRef.trim()) : "";
    if (surah && ayah) return `سورة ${surah}: ${ayah}`;
    if (surah) return `سورة ${surah}`;
    if (ayah) return `آية ${ayah}`;
    return "تأمل قرآني عام";
  }

  function buildActionsHtml(item) {
    const isBookmarked = state.bookmarks.has(item.id);
    return `
      <div class="card-actions">
        <div class="actions-group">
          <button type="button" class="action-btn" data-action="copy" data-id="${escapeHtml(item.id)}" title="نسخ السؤال والإجابة للمشاركة">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            نسخ للمشاركة
          </button>
          <button type="button" class="action-btn ${isBookmarked ? "is-active" : ""}" data-action="bookmark" data-id="${escapeHtml(item.id)}" aria-pressed="${isBookmarked}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="${isBookmarked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            ${isBookmarked ? "محفوظ" : "حفظ"}
          </button>
        </div>
        <div class="actions-group">
          <button type="button" class="action-btn" data-action="edit" data-id="${escapeHtml(item.id)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            تعديل
          </button>
          <button type="button" class="action-btn action-btn-danger" data-action="delete" data-id="${escapeHtml(item.id)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
            حذف
          </button>
        </div>
      </div>
    `;
  }

  function buildAnswerContentHtml(item) {
    const refText = formatRefLabel(item);
    const verseBlock = item.verse
      ? `
        <div class="verse-box">
          <p class="verse-text">﴿ ${formatVerseHtml(item.verse, item)} ﴾</p>
          <span class="verse-ref">${escapeHtml(refText)}</span>
        </div>
      `
      : "";

    const tagsHtml = (item.tags && item.tags.length)
      ? `<div class="tags-row">${item.tags.map((t) => `<span class="tag-chip">${escapeHtml(formatDigits(t))}</span>`).join("")}</div>`
      : "";

    const noteParts = [];
    if (item.sourceType) noteParts.push(`النوع: ${escapeHtml(item.sourceType)}`);
    if (item.note) noteParts.push(escapeHtml(formatDigits(item.note)));
    const noteHtml = noteParts.length
      ? `<div class="card-note">${noteParts.join(" • ")}</div>`
      : "";

    return `
      ${verseBlock}
      <p class="answer-block">
        <span class="answer-label">الإجابة:</span>${escapeHtml(formatDigits(item.answer))}
      </p>
      ${tagsHtml}
      ${noteHtml}
      ${buildActionsHtml(item)}
    `;
  }

  function renderStats() {
    const surahs = new Set(state.entries.map((e) => e.surahName).filter(Boolean));
    const cats = new Set(state.entries.map((e) => e.category).filter(Boolean));
    const activeBookmarks = state.entries.filter((e) => state.bookmarks.has(e.id)).length;

    el.statTotal.textContent = formatDigits(state.entries.length);
    el.statSurahs.textContent = formatDigits(surahs.size);
    el.statCategories.textContent = formatDigits(cats.size);
    el.statBookmarks.textContent = formatDigits(activeBookmarks);
  }

  function renderSuggestionsAndFilters() {
    const counts = new Map();
    const surahs = new Set();

    state.entries.forEach((e) => {
      if (e.category) counts.set(e.category, (counts.get(e.category) || 0) + 1);
      if (e.surahName) surahs.add(e.surahName);
    });

    const bookmarkCount = state.entries.filter((e) => state.bookmarks.has(e.id)).length;
    const allCats = ["الكل", ...Array.from(counts.keys()), "المفضلة"];

    // إذا كان التصنيف الحالي غير موجود بعد حذف عنصر، عد إلى "الكل"
    if (!allCats.includes(state.category)) state.category = "الكل";

    el.categoryChips.innerHTML = allCats
      .map((cat) => {
        const count =
          cat === "الكل"
            ? state.entries.length
            : cat === "المفضلة"
            ? bookmarkCount
            : counts.get(cat) || 0;
        const active = state.category === cat ? "is-active" : "";
        return `
          <button type="button" role="tab" aria-selected="${state.category === cat}" class="filter-chip ${active}" data-category="${escapeHtml(cat)}">
            ${escapeHtml(cat)}<span class="chip-count">(${formatDigits(count)})</span>
          </button>
        `;
      })
      .join("");

    // قائمة السور في الفلتر
    const sortedSurahs = Array.from(surahs).sort((a, b) => getSurahOrder(a) - getSurahOrder(b));
    if (state.surah && !surahs.has(state.surah)) state.surah = "";

    el.surahFilter.innerHTML =
      `<option value="">كل السور والأبواب</option>` +
      sortedSurahs
        .map(
          (s) =>
            `<option value="${escapeHtml(s)}" ${state.surah === s ? "selected" : ""}>سورة ${escapeHtml(s)}</option>`
        )
        .join("");

    // اقتراحات الإكمال التلقائي في نموذج الإضافة
    const catList = Array.from(new Set([...DEFAULT_CATEGORIES, ...counts.keys()]));
    el.categorySuggestions.innerHTML = catList.map((c) => `<option value="${escapeHtml(c)}"></option>`).join("");
    el.surahSuggestions.innerHTML = Object.keys(SURAH_ORDER)
      .map((s) => `<option value="${escapeHtml(s)}"></option>`)
      .join("");
  }

  function renderFeatured() {
    const hasFilter = Boolean(state.search.trim() || state.category !== "الكل" || state.surah);
    const featured = !hasFilter ? state.entries.find((e) => e.featured) : null;

    if (!featured) {
      el.featuredSection.hidden = true;
      el.featuredSection.innerHTML = "";
      return null;
    }

    el.featuredSection.hidden = false;
    el.featuredSection.innerHTML = `
      <article class="featured-card">
        <div class="featured-top">
          <div>
            <div class="featured-meta">
              <span class="badge badge-featured">★ سؤال مميز</span>
              ${featured.category ? `<span class="badge badge-category">${escapeHtml(featured.category)}</span>` : ""}
              <span class="badge badge-surah">${escapeHtml(formatRefLabel(featured))}</span>
            </div>
            <h2 class="featured-question">${escapeHtml(formatDigits(featured.question))}</h2>
          </div>
          ${featured.keyNumber ? `<div class="number-medallion" title="الرقم أو العلاقة البارزة">${escapeHtml(formatDigits(featured.keyNumber))}</div>` : ""}
        </div>
        ${buildAnswerContentHtml(featured)}
      </article>
    `;
    return featured.id;
  }

  function render() {
    renderStats();
    renderSuggestionsAndFilters();

    const featuredId = renderFeatured();
    const list = getFilteredEntries(featuredId);
    const hasFilter = Boolean(state.search.trim() || state.category !== "الكل" || state.surah);

    el.clearSearchBtn.hidden = !state.search.length;
    el.clearFiltersBtn.hidden = !hasFilter;

    // عداد النتائج
    const totalShown = list.length + (featuredId ? 1 : 0);
    if (hasFilter) {
      el.resultsCount.textContent = `عرض ${formatDigits(list.length)} من أصل ${formatDigits(state.entries.length)} سؤال وإجابة`;
    } else if (featuredId) {
      el.resultsCount.textContent = `باقي الأسئلة والأجوبة (${formatDigits(list.length)}) • الإجمالي ${formatDigits(totalShown)}`;
    } else {
      el.resultsCount.textContent = `جميع الأسئلة والأجوبة (${formatDigits(list.length)})`;
    }

    // زر توسيع/طي الكل
    const allOpen = list.length > 0 && list.every((item) => state.openIds.has(item.id));
    el.toggleAllBtn.textContent = allOpen ? "طي الكل" : "توسيع الكل";
    el.toggleAllBtn.hidden = list.length === 0;

    if (list.length === 0 && !featuredId) {
      el.qaList.innerHTML = "";
      el.emptyState.hidden = false;
      return;
    }

    el.emptyState.hidden = true;
    const shownList = list.slice(0, state.visibleLimit);
    const remaining = list.length - shownList.length;

    const cardsHtml = shownList
      .map((item) => {
        const isOpen = state.openIds.has(item.id);
        const keyNum = item.keyNumber ? formatDigits(item.keyNumber) : "؟";
        return `
          <article class="qa-card ${isOpen ? "is-open" : ""}" id="card-${escapeHtml(item.id)}">
            <button
              type="button"
              class="qa-trigger"
              data-action="toggle"
              data-id="${escapeHtml(item.id)}"
              aria-expanded="${isOpen}"
              aria-controls="panel-${escapeHtml(item.id)}"
            >
              <div class="qa-trigger-main">
                <span class="qa-num" aria-hidden="true">${escapeHtml(keyNum)}</span>
                <div class="qa-heading-wrap">
                  <div class="qa-meta-line">
                    ${item.featured ? `<span class="badge badge-featured">★ مميز</span>` : ""}
                    ${item.category ? `<span class="badge badge-category">${escapeHtml(item.category)}</span>` : ""}
                    <span class="badge badge-surah">${escapeHtml(formatRefLabel(item))}</span>
                    ${state.bookmarks.has(item.id) ? `<span class="badge badge-featured">محفوظ</span>` : ""}
                  </div>
                  <h3 class="qa-question">${escapeHtml(formatDigits(item.question))}</h3>
                </div>
              </div>
              <span class="qa-chevron" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
              </span>
            </button>
            <div class="qa-panel" id="panel-${escapeHtml(item.id)}">
              <div class="qa-panel-inner">
                <div class="qa-body">
                  ${buildAnswerContentHtml(item)}
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    const paginationHtml =
      remaining > 0
        ? `
          <div class="load-more-wrap">
            <button type="button" class="btn btn-primary btn-sm" data-page-action="more">
              عرض المزيد (+${formatDigits(Math.min(PAGE_STEP, remaining))} سؤال)
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-page-action="all">
              عرض الكل (${formatDigits(list.length)})
            </button>
          </div>
          <p class="load-more-meta">يُعرض الآن ${formatDigits(shownList.length)} من أصل ${formatDigits(list.length)} سؤال وإجابة</p>
        `
        : list.length > PAGE_STEP
        ? `
          <div class="load-more-wrap">
            <button type="button" class="btn btn-secondary btn-sm" data-page-action="collapse">
              إظهار أول ${formatDigits(PAGE_STEP)} سؤال فقط
            </button>
          </div>
        `
        : "";

    el.qaList.innerHTML = cardsHtml + paginationHtml;
  }

  /* --------------------------------------------------------------------------
     الإجراءات (نسخ، حفظ، فتح/إغلاق، إضافة/تعديل، حذف)
     -------------------------------------------------------------------------- */

  function copyShareText(item) {
    const lines = [
      `❓ السؤال: ${formatDigits(item.question)}`,
      ""
    ];
    if (item.verse) {
      lines.push(`﴿ ${formatDigits(item.verse)} ﴾ [${formatRefLabel(item)}]`);
      lines.push("");
    }
    lines.push(`✅ الإجابة: ${formatDigits(item.answer)}`);
    if (item.keyNumber) {
      lines.push(`🔢 الدلالة العددية: ${formatDigits(item.keyNumber)}`);
    }
    lines.push("", "— موقع الأستاذ أحمد مجدي جاد | الإعجاز العددي في القرآن الكريم");

    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("تم نسخ السؤال والإجابة للمشاركة"),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("تم نسخ السؤال والإجابة للمشاركة");
    } catch {
      showToast("تعذّر النسخ التلقائي");
    }
    document.body.removeChild(ta);
  }

  function openEntryModal(item = null) {
    el.errQuestion.hidden = true;
    el.errAnswer.hidden = true;
    el.entryForm.reset();

    if (item) {
      el.modalTitle.textContent = "تعديل السؤال والإجابة";
      el.entryId.value = item.id;
      el.inputQuestion.value = item.question || "";
      el.inputKeyNumber.value = item.keyNumber || "";
      el.inputCategory.value = item.category || "";
      el.inputSurahName.value = item.surahName || "";
      el.inputAyahRef.value = item.ayahRef || "";
      el.inputVerse.value = item.verse || "";
      el.inputAnswer.value = item.answer || "";
      el.inputTags.value = (item.tags || []).join("، ");
      el.inputSource.value = item.sourceType || "تأمل عددي";
      el.inputNote.value = item.note || "";
      el.inputFeatured.checked = Boolean(item.featured);
    } else {
      el.modalTitle.textContent = "إضافة سؤال وجواب جديد";
      el.entryId.value = "";
      el.inputCategory.value =
        state.category !== "الكل" && state.category !== "المفضلة" ? state.category : "الأرقام والسور";
      el.inputSource.value = "تأمل عددي";
    }

    el.entryModal.hidden = false;
    setTimeout(() => el.inputQuestion.focus(), 50);
  }

  function closeEntryModal() {
    el.entryModal.hidden = true;
  }

  function handleSaveEntry(e) {
    e.preventDefault();
    const question = el.inputQuestion.value.trim();
    const answer = el.inputAnswer.value.trim();

    let valid = true;
    el.errQuestion.hidden = Boolean(question);
    el.errAnswer.hidden = Boolean(answer);
    if (!question || !answer) valid = false;
    if (!valid) return;

    const tags = el.inputTags.value
      .split(/[,،]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const existingId = el.entryId.value;
    const isFeatured = el.inputFeatured.checked;

    if (isFeatured) {
      state.entries.forEach((entry) => {
        if (entry.id !== existingId) entry.featured = false;
      });
    }

    const payload = {
      id: existingId || generateId(),
      question,
      answer,
      keyNumber: el.inputKeyNumber.value.trim(),
      category: el.inputCategory.value.trim() || "الأرقام والسور",
      surahName: el.inputSurahName.value.trim().replace(/^سورة\s+/, ""),
      ayahRef: el.inputAyahRef.value.trim(),
      verse: el.inputVerse.value.trim(),
      tags,
      sourceType: el.inputSource.value,
      note: el.inputNote.value.trim(),
      featured: isFeatured,
      createdAt: existingId
        ? state.entries.find((x) => x.id === existingId)?.createdAt || Date.now()
        : Date.now()
    };

    if (existingId) {
      const idx = state.entries.findIndex((x) => x.id === existingId);
      if (idx !== -1) state.entries[idx] = payload;
      showToast("تم تحديث السؤال والإجابة بنجاح");
    } else {
      state.entries.unshift(payload);
      state.openIds.add(payload.id);
      showToast("تمت إضافة السؤال إلى المكتبة");
    }

    saveEntries();
    closeEntryModal();
    render();
  }

  function handleCardAction(e) {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const item = state.entries.find((x) => x.id === id);
    if (!item) return;

    if (action === "toggle") {
      if (state.openIds.has(id)) {
        state.openIds.delete(id);
      } else {
        state.openIds.add(id);
      }
      render();
      return;
    }

    if (action === "copy") {
      copyShareText(item);
      return;
    }

    if (action === "bookmark") {
      if (state.bookmarks.has(id)) {
        state.bookmarks.delete(id);
        showToast("تمت الإزالة من المفضلة");
      } else {
        state.bookmarks.add(id);
        showToast("تم الحفظ في المفضلة");
      }
      saveBookmarks();
      render();
      return;
    }

    if (action === "edit") {
      openEntryModal(item);
      return;
    }

    if (action === "delete") {
      state.pendingDeleteId = id;
      el.confirmTitle.textContent = "تأكيد حذف السؤال";
      el.confirmMessage.textContent = `هل تريد حذف السؤال: «${item.question}» من مكتبتك؟`;
      el.okConfirmBtn.textContent = "حذف";
      el.confirmModal.hidden = false;
    }
  }

  /* --------------------------------------------------------------------------
     تصدير واستيراد JSON واستعادة الافتراضي
     -------------------------------------------------------------------------- */

  function exportJson() {
    const blob = new Blob([JSON.stringify(state.entries, null, 2)], {
      type: "application/json;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ahmed-magdy-gad-miracles-${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    el.dataMenu.hidden = true;
    showToast("تم تصدير ملف النسخة الاحتياطية (JSON)");
  }

  function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    el.dataMenu.hidden = true;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error("invalid");
        const validItems = parsed.filter((x) => x && typeof x.question === "string" && typeof x.answer === "string");
        if (validItems.length === 0) throw new Error("empty");

        state.pendingImportData = validItems.map((x) => ({
          id: x.id || generateId(),
          question: x.question.trim(),
          answer: x.answer.trim(),
          keyNumber: String(x.keyNumber || "").trim(),
          category: String(x.category || "الأرقام والسور").trim(),
          surahName: String(x.surahName || "").trim(),
          ayahRef: String(x.ayahRef || "").trim(),
          verse: String(x.verse || "").trim(),
          tags: Array.isArray(x.tags) ? x.tags : [],
          sourceType: String(x.sourceType || "بحث وتجميع شخصي"),
          note: String(x.note || "").trim(),
          featured: Boolean(x.featured),
          createdAt: Number(x.createdAt) || Date.now()
        }));

        el.importMessage.textContent = `تم العثور على ${formatDigits(state.pendingImportData.length)} سؤال وإجابة صالحة في الملف. هل ترغب بدمجها مع مكتبتك الحالية أم استبدالها بالكامل؟`;
        el.importModal.hidden = false;
      } catch {
        showToast("تعذّر قراءة الملف — تأكد أنه ملف JSON صحيح.");
      } finally {
        el.importJsonInput.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function clearFilters() {
    state.search = "";
    state.category = "الكل";
    state.surah = "";
    state.visibleLimit = PAGE_STEP;
    el.searchInput.value = "";
    el.surahFilter.value = "";
    render();
  }

  /* --------------------------------------------------------------------------
     ربط الأحداث
     -------------------------------------------------------------------------- */

  function bindEvents() {
    el.themeToggle.addEventListener("click", () => {
      state.prefs.theme = state.prefs.theme === "dark" ? "light" : "dark";
      applyPrefs();
      savePrefs();
    });

    el.numeralsToggle.addEventListener("click", () => {
      state.prefs.arabicNumerals = !state.prefs.arabicNumerals;
      applyPrefs();
      savePrefs();
      render();
    });

    // قائمة البيانات
    function toggleDataMenu() {
      const willShow = el.dataMenu.hidden;
      el.dataMenu.hidden = !willShow;
      el.dataMenuBtn.setAttribute("aria-expanded", String(willShow));
    }

    el.dataMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDataMenu();
    });

    el.mobileDataBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDataMenu();
    });

    document.addEventListener("click", (e) => {
      if (!el.dataMenu.hidden && !el.dataMenu.contains(e.target) && e.target !== el.dataMenuBtn && e.target !== el.mobileDataBtn) {
        el.dataMenu.hidden = true;
        el.dataMenuBtn.setAttribute("aria-expanded", "false");
      }
    });

    el.exportJsonBtn.addEventListener("click", exportJson);
    el.importJsonInput.addEventListener("change", handleImportFile);

    el.resetDataBtn.addEventListener("click", () => {
      el.dataMenu.hidden = true;
      state.pendingDeleteId = "__RESET__";
      el.confirmTitle.textContent = "استعادة الأمثلة الافتراضية";
      el.confirmMessage.textContent =
        "سيتم استبدال القائمة الحالية بجميع الأسئلة الموثّقة الأساسية. يُنصح بتصدير نسخة احتياطية JSON قبل المتابعة.";
      el.okConfirmBtn.textContent = "استعادة";
      el.confirmModal.hidden = false;
    });

    // البحث والفلاتر
    el.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      state.visibleLimit = PAGE_STEP;
      render();
    });

    el.clearSearchBtn.addEventListener("click", () => {
      state.search = "";
      state.visibleLimit = PAGE_STEP;
      el.searchInput.value = "";
      el.searchInput.focus();
      render();
    });

    el.surahFilter.addEventListener("change", (e) => {
      state.surah = e.target.value;
      state.visibleLimit = PAGE_STEP;
      render();
    });

    el.sortSelect.addEventListener("change", (e) => {
      state.sort = e.target.value;
      state.visibleLimit = PAGE_STEP;
      render();
    });

    el.categoryChips.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-category]");
      if (!chip) return;
      state.category = chip.dataset.category;
      state.visibleLimit = PAGE_STEP;
      render();
    });

    el.toggleAllBtn.addEventListener("click", () => {
      const hasFilter = Boolean(state.search.trim() || state.category !== "الكل" || state.surah);
      const featured = !hasFilter ? state.entries.find((x) => x.featured) : null;
      const list = getFilteredEntries(featured ? featured.id : null);
      const allOpen = list.length > 0 && list.every((item) => state.openIds.has(item.id));
      if (allOpen) {
        list.forEach((item) => state.openIds.delete(item.id));
      } else {
        list.forEach((item) => state.openIds.add(item.id));
      }
      render();
    });

    el.clearFiltersBtn.addEventListener("click", clearFilters);
    el.emptyClearBtn.addEventListener("click", clearFilters);

    // النقر على أزرار البطاقات
    el.featuredSection.addEventListener("click", handleCardAction);
    el.qaList.addEventListener("click", handleCardAction);

    // نافذة الإضافة والتعديل
    el.addEntryBtn.addEventListener("click", () => openEntryModal(null));
    el.emptyAddBtn.addEventListener("click", () => openEntryModal(null));
    el.closeModalBtn.addEventListener("click", closeEntryModal);
    el.cancelModalBtn.addEventListener("click", closeEntryModal);
    el.entryForm.addEventListener("submit", handleSaveEntry);
    el.entryModal.addEventListener("click", (e) => {
      if (e.target === el.entryModal) closeEntryModal();
    });

    // نافذة التأكيد
    el.cancelConfirmBtn.addEventListener("click", () => {
      state.pendingDeleteId = null;
      el.confirmModal.hidden = true;
    });
    el.confirmModal.addEventListener("click", (e) => {
      if (e.target === el.confirmModal) {
        state.pendingDeleteId = null;
        el.confirmModal.hidden = true;
      }
    });
    el.okConfirmBtn.addEventListener("click", () => {
      if (state.pendingDeleteId === "__RESET__") {
        state.entries = structuredClone(DEFAULT_MIRACLES);
        state.bookmarks.clear();
        state.openIds.clear();
        const nonFeatured = state.entries.find((x) => !x.featured);
        if (nonFeatured) state.openIds.add(nonFeatured.id);
        saveEntries();
        saveBookmarks();
        showToast("تمت استعادة الأمثلة الافتراضية");
      } else if (state.pendingDeleteId) {
        state.entries = state.entries.filter((x) => x.id !== state.pendingDeleteId);
        state.bookmarks.delete(state.pendingDeleteId);
        state.openIds.delete(state.pendingDeleteId);
        saveEntries();
        saveBookmarks();
        showToast("تم حذف السؤال من المكتبة");
      }
      state.pendingDeleteId = null;
      el.confirmModal.hidden = true;
      render();
    });

    // نافذة الاستيراد
    el.cancelImportBtn.addEventListener("click", () => {
      state.pendingImportData = null;
      el.importModal.hidden = true;
    });
    el.replaceImportBtn.addEventListener("click", () => {
      if (!state.pendingImportData) return;
      state.entries = state.pendingImportData;
      state.pendingImportData = null;
      el.importModal.hidden = true;
      saveEntries();
      render();
      showToast("تم استبدال المكتبة بالبيانات المستوردة");
    });
    el.mergeImportBtn.addEventListener("click", () => {
      if (!state.pendingImportData) return;
      const existingQuestions = new Set(state.entries.map((x) => normalizeArabic(x.question)));
      let added = 0;
      state.pendingImportData.forEach((item) => {
        if (!existingQuestions.has(normalizeArabic(item.question))) {
          state.entries.unshift({ ...item, id: generateId() });
          added++;
        }
      });
      state.pendingImportData = null;
      el.importModal.hidden = true;
      saveEntries();
      render();
      showToast(`تم دمج ${formatDigits(added)} سؤال جديد في المكتبة`);
    });

    // اختصارات لوحة المفاتيح
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!el.entryModal.hidden) closeEntryModal();
        if (!el.confirmModal.hidden) el.confirmModal.hidden = true;
        if (!el.importModal.hidden) el.importModal.hidden = true;
        if (!el.dataMenu.hidden) el.dataMenu.hidden = true;
      } else if (
        e.key === "/" &&
        el.entryModal.hidden &&
        document.activeElement.tagName !== "INPUT" &&
        document.activeElement.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        el.searchInput.focus();
      }
    });
  }

  // التنقل بين أقسام الموقع (الإعجاز العددي / القرآن والبحث / التفسير / الكتب / الأشعار / المقالات / عن الكاتب)
  const validViews = ["miracles", "quran", "tafsir", "books", "poetry", "articles", "about"];

  function renderAbout() {
    const aboutBody = document.getElementById("aboutBody");
    if (!aboutBody || typeof SITE_META === "undefined") return;
    aboutBody.innerHTML = SITE_META.aboutParagraphs
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");
  }

  function switchView(viewId) {
    const target = validViews.includes(viewId) ? viewId : "miracles";
    const viewMiracles = document.getElementById("viewMiracles");
    const viewQuran = document.getElementById("viewQuran");
    const viewTafsir = document.getElementById("viewTafsir");
    const viewUpcoming = document.getElementById("viewUpcoming");
    const viewAbout = document.getElementById("viewAbout");

    viewMiracles.hidden = target !== "miracles";
    if (viewQuran) viewQuran.hidden = target !== "quran";
    if (viewTafsir) viewTafsir.hidden = target !== "tafsir";
    viewAbout.hidden = target !== "about";

    if (target === "quran" && window.__amgQuranModule) {
      window.__amgQuranModule.onEnterQuran();
    } else if (target === "tafsir" && window.__amgQuranModule) {
      window.__amgQuranModule.onEnterTafsir();
    }

    if (target === "books" || target === "poetry" || target === "articles") {
      const info = (typeof UPCOMING_SECTIONS !== "undefined" && UPCOMING_SECTIONS[target]) || null;
      if (info) {
        viewUpcoming.innerHTML = `
          <article class="upcoming-page-card">
            <span class="badge badge-featured">${escapeHtml(info.status)}</span>
            <h1 class="upcoming-page-title">${escapeHtml(info.title)}</h1>
            <p class="upcoming-page-lead">${escapeHtml(info.lead)}</p>
            <p class="upcoming-page-desc">${escapeHtml(info.description)}</p>
            <ul class="upcoming-list">
              ${info.plannedItems.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
            </ul>
            <div class="actions-group">
              <button type="button" class="btn btn-primary btn-sm" data-nav="miracles">العودة إلى الإعجاز العددي</button>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="about">نبذة عن الكاتب</button>
            </div>
          </article>
        `;
      }
      viewUpcoming.hidden = false;
    } else {
      viewUpcoming.hidden = true;
    }

    document.querySelectorAll(".nav-tab[data-nav]").forEach((btn) => {
      const active = btn.dataset.nav === target;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    el.addEntryBtn.hidden = target !== "miracles";
    if (window.location.hash !== "#" + target) {
      history.replaceState(null, "", "#" + target);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.__amgSwitchView = switchView;

  document.addEventListener("click", (e) => {
    const pageBtn = e.target.closest("[data-page-action]");
    if (pageBtn) {
      const act = pageBtn.dataset.pageAction;
      if (act === "more") state.visibleLimit += PAGE_STEP;
      else if (act === "all") state.visibleLimit = state.entries.length + 100;
      else if (act === "collapse") {
        state.visibleLimit = PAGE_STEP;
        el.searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      render();
      return;
    }
    const navEl = e.target.closest("[data-nav]");
    if (!navEl) return;
    if (navEl.tagName === "A") e.preventDefault();
    switchView(navEl.dataset.nav);
  });

  window.addEventListener("hashchange", () => {
    const h = window.location.hash.replace(/^#/, "");
    switchView(h || "miracles");
  });

  // تشغيل التطبيق
  loadState();
  applyPrefs();
  bindEvents();
  renderAbout();
  render();
  switchView(window.location.hash.replace(/^#/, "") || "miracles");
})();
