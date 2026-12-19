/* ==========================================================================
   yuvifitnessonline — Application Logic (Vanilla JS, Zero Dependencies)
   ========================================================================== */

(() => {
  "use strict";

  /**
   * Site Configuration
   * ------------------------------------------------------------------------
   * 1. templatesEndpoint: Keep as "templates.json" OR replace with a Google
   *    Sheets JSON URL (e.g., OpenSheet or your Apps Script doGet endpoint).
   * 2. webhookUrl: Paste your deployed Google Apps Script Web App URL here
   *    to capture download leads and contact messages into Google Sheets.
   *    See google-apps-script.gs and README.md for 2-minute setup steps.
   */
  const CONFIG = {
    brandName: "yuvifitnessonline",
    contactEmail: "hello@yuvifitnessonline.com",
    templatesEndpoint: "templates.json",
    guidesEndpoint: "guides.json",
    webhookUrl: "", // Example: "https://script.google.com/macros/s/AKfycb.../exec"
  };

  /* DOM References */
  const els = {
    header: document.getElementById("siteHeader"),
    menuToggle: document.getElementById("menuToggle"),
    mobileDrawer: document.getElementById("mobileDrawer"),
    navLinks: document.querySelectorAll(".nav-link"),
    mobileLinks: document.querySelectorAll(".mobile-link, .mobile-cta"),

    statTemplateCount: document.getElementById("statTemplateCount"),
    searchInput: document.getElementById("templateSearch"),
    clearSearchBtn: document.getElementById("clearSearch"),
    resultCount: document.getElementById("resultCount"),
    filterTabs: document.getElementById("filterTabs"),
    templatesGrid: document.getElementById("templatesGrid"),
    emptyState: document.getElementById("emptyState"),
    errorState: document.getElementById("errorState"),
    errorMessage: document.getElementById("errorMessage"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    retryLoadBtn: document.getElementById("retryLoadBtn"),

    guidesGrid: document.getElementById("guidesGrid"),

    faqAccordion: document.getElementById("faqAccordion"),

    contactForm: document.getElementById("contactForm"),
    contactName: document.getElementById("contactName"),
    contactEmail: document.getElementById("contactEmail"),
    contactMessage: document.getElementById("contactMessage"),
    contactFeedback: document.getElementById("contactFeedback"),
    contactSubmitBtn: document.getElementById("contactSubmitBtn"),

    downloadModal: document.getElementById("downloadModal"),
    downloadFormView: document.getElementById("downloadFormView"),
    downloadSuccessView: document.getElementById("downloadSuccessView"),
    modalFormatBadge: document.getElementById("modalFormatBadge"),
    modalMetaPill: document.getElementById("modalMetaPill"),
    modalTemplateName: document.getElementById("modalTemplateName"),
    leadForm: document.getElementById("leadForm"),
    leadName: document.getElementById("leadName"),
    leadEmail: document.getElementById("leadEmail"),
    leadNameError: document.getElementById("leadNameError"),
    leadEmailError: document.getElementById("leadEmailError"),
    leadSubmitBtn: document.getElementById("leadSubmitBtn"),
    successLeadGreeting: document.getElementById("successLeadGreeting"),
    successTemplateName: document.getElementById("successTemplateName"),
    successInstructions: document.getElementById("successInstructions"),
    directDownloadLink: document.getElementById("directDownloadLink"),
    copyLinkBtn: document.getElementById("copyLinkBtn"),
    webhookNote: document.getElementById("webhookNote"),

    guideModal: document.getElementById("guideModal"),
    guideReaderContent: document.getElementById("guideReaderContent"),

    legalModal: document.getElementById("legalModal"),
    legalContent: document.getElementById("legalContent"),

    toast: document.getElementById("toast"),
    currentYear: document.getElementById("currentYear"),
  };

  /* App State */
  const state = {
    templates: [],
    guides: [],
    activeCategory: "All",
    searchQuery: "",
    selectedTemplate: null,
    lastFocusedElement: null,
    toastTimer: null,
  };

  /* Utilities */
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch {
      // Invalid URL falls back safely
    }
    return "#";
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  }

  function formatBadgeClass(format) {
    const f = String(format || "").toLowerCase();
    if (f.includes("sheet")) return "badge-sheets";
    if (f.includes("excel")) return "badge-excel";
    if (f.includes("pdf")) return "badge-pdf";
    return "badge-sheets";
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3000);
  }

  function debounce(fn, delay = 140) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  /* Local Storage helpers (gracefully handle restricted browsers) */
  function readStorage(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / privacy mode errors
    }
  }

  /* Webhook Sender (Google Apps Script friendly: text/plain avoids CORS preflight) */
  async function postToWebhook(payload) {
    if (!CONFIG.webhookUrl) {
      const existing = readStorage("yuvi_demo_submissions", []);
      existing.push(payload);
      writeStorage("yuvi_demo_submissions", existing);
      console.info(`[${CONFIG.brandName}] Demo mode — configure CONFIG.webhookUrl in app.js:`, payload);
      return { ok: true, demo: true };
    }

    try {
      await fetch(CONFIG.webhookUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      return { ok: true, demo: false };
    } catch (error) {
      console.warn("Webhook request failed:", error);
      return { ok: false, demo: false, error };
    }
  }

  /* Data Normalization (supports templates.json OR flat Google Sheet JSON rows) */
  function normalizeTemplate(item) {
    if (!item || typeof item !== "object") return null;

    // Support both array categories (templates.json) and comma-separated string (Google Sheets row)
    let categories = item.categories;
    if (typeof categories === "string") {
      categories = categories
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (!Array.isArray(categories)) {
      categories = item.format ? [item.format] : [];
    }

    let features = item.features;
    if (typeof features === "string") {
      features = features
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (!Array.isArray(features)) {
      features = [];
    }

    return {
      id: item.id || String(item.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: item.name || "Untitled Template",
      format: item.format || "Google Sheets",
      categories,
      level: item.level || "All Levels",
      duration: item.duration || "Flexible",
      daysPerWeek: item.daysPerWeek || "",
      popular: Boolean(item.popular === true || item.popular === "TRUE" || item.popular === "true"),
      thumbnail: item.thumbnail || "",
      shortDescription: item.shortDescription || item.description || "",
      features,
      preview: item.preview || null,
      downloadUrl: item.downloadUrl || item.url || "#",
      actionLabel: item.actionLabel || (String(item.format).toLowerCase().includes("sheet")
        ? "Make a Copy in Google Sheets"
        : `Download ${item.format || "Template"}`),
      instructions: item.instructions || "Click the button below to access your free template.",
    };
  }

  /* Fallback dataset ONLY used if user opens index.html directly via file:// */
  function getFileProtocolFallbackTemplates() {
    return [
      {
        id: "ppl-6day-sheets",
        name: "6-Day Push-Pull-Legs Hypertrophy Tracker",
        format: "Google Sheets",
        categories: ["Google Sheets", "Push-Pull-Legs", "Advanced"],
        level: "Intermediate / Advanced",
        duration: "8 Weeks",
        daysPerWeek: "6 Days",
        popular: true,
        shortDescription: "Auto-calculating PPL workbook with weekly volume targets, RIR logging, and estimated 1RM progression charts.",
        features: ["Automated weekly volume & muscle-group dashboard", "Built-in e1RM calculator & PR highlights", "Swap dropdowns with 85+ exercise library"],
        preview: { accent: "#2563eb", headerBg: "#eff6ff", tag: "PPL • 6D", title: "PUSH A — HYPERTROPHY", rows: [["Incline DB Press", "4", "8–10", "RIR 2"], ["Flat Barbell Bench", "3", "6–8", "RIR 1"], ["Lateral Raise", "4", "12–15", "RIR 0"], ["Cable Tricep Push", "3", "10–12", "RIR 1"]] },
        downloadUrl: "https://docs.google.com/spreadsheets/d/YOUR_PPL_6DAY_SHEET_ID/copy",
        actionLabel: "Make a Copy in Google Sheets",
        instructions: "Click the button below to create an editable private copy inside your own Google Drive.",
      },
      {
        id: "fullbody-3day-sheets",
        name: "3-Day Full Body Strength Builder",
        format: "Google Sheets",
        categories: ["Google Sheets", "3-Day Split", "Beginner"],
        level: "Beginner",
        duration: "12 Weeks",
        daysPerWeek: "3 Days",
        popular: true,
        shortDescription: "Simple Mon-Wed-Fri full body tracker designed for steady strength gains without spending hours in the gym.",
        features: ["Clean 45–60 minute sessions (A/B alternating)", "Color-coded progressive overload cues", "Weekly body-weight & adherence tracker"],
        preview: { accent: "#16a34a", headerBg: "#f0fdf4", tag: "FULL BODY", title: "WEEK 1 — SESSION A", rows: [["Goblet / Back Squat", "3", "8–10", "+2.5 kg"], ["Push-Up / Bench", "3", "8–10", "+2.5 kg"], ["Chest-Supported Row", "3", "10–12", "+1 rep"], ["Plank Hold", "3", "45 sec", "Steady"]] },
        downloadUrl: "https://docs.google.com/spreadsheets/d/YOUR_3DAY_FULLBODY_SHEET_ID/copy",
        actionLabel: "Make a Copy in Google Sheets",
        instructions: "Click below to copy this sheet directly to your Google Drive.",
      },
      {
        id: "upper-lower-excel",
        name: "4-Day Upper / Lower Progressive Log",
        format: "Excel",
        categories: ["Excel", "Beginner", "Advanced"],
        level: "All Levels",
        duration: "10 Weeks",
        daysPerWeek: "4 Days",
        popular: false,
        shortDescription: "Balanced Excel workbook pairing compound strength lifts with targeted accessories and automatic tonnage tracking.",
        features: ["Works offline in Excel 2019+, 365 & LibreOffice", "Auto-summed session tonnage & fatigue notes", "Printable single-page weekly gym layout"],
        preview: { accent: "#047857", headerBg: "#ecfdf5", tag: "UPPER / LOWER", title: "UPPER A — STRENGTH", rows: [["Barbell Bench Press", "4", "5", "80% 1RM"], ["Weighted Pull-Up", "4", "6–8", "RIR 2"], ["Overhead Press", "3", "8", "RIR 2"], ["EZ-Bar Curl", "3", "12", "RIR 1"]] },
        downloadUrl: "https://example.com/downloads/yuvifitnessonline-upper-lower-4day.xlsx",
        actionLabel: "Download Excel (.xlsx)",
        instructions: "Save the .xlsx file to your device and open it with Microsoft Excel or Google Sheets.",
      },
      {
        id: "ppl-3day-pdf",
        name: "3-Day Push-Pull-Legs Printable Pack",
        format: "PDF",
        categories: ["PDF", "Push-Pull-Legs", "3-Day Split", "Beginner"],
        level: "Beginner / Intermediate",
        duration: "8 Weeks",
        daysPerWeek: "3 Days",
        popular: false,
        shortDescription: "Crisp, ink-friendly A4 & US Letter printable logbook for lifters who prefer pen and clipboard over phones.",
        features: ["Zero-distraction black & charcoal print design", "Built-in warm-up & RPE quick-reference key", "Space for form cues, rest times & session notes"],
        preview: { accent: "#dc2626", headerBg: "#fef2f2", tag: "PRINT PDF", title: "DAY 2 — PULL LOG", rows: [["Lat Pulldown", "3", "10", "____ kg"], ["Seated Cable Row", "3", "10–12", "____ kg"], ["Face Pull", "3", "15", "____ kg"], ["Hammer Curl", "2", "12", "____ kg"]] },
        downloadUrl: "https://example.com/downloads/yuvifitnessonline-3day-ppl-printable.pdf",
        actionLabel: "Download Printable PDF",
        instructions: "Print double-sided at 100% scale or annotate directly on your tablet.",
      },
      {
        id: "powerbuilding-excel",
        name: "12-Week Powerbuilding Spreadsheet",
        format: "Excel",
        categories: ["Excel", "Advanced"],
        level: "Advanced",
        duration: "12 Weeks",
        daysPerWeek: "5 Days",
        popular: true,
        shortDescription: "Periodized strength & hypertrophy workbook with percentage waves, RPE autoregulation, and peaking week.",
        features: ["Automatic load calculations from your squat/bench/deadlift", "Built-in Wave 1–3 progression & Week 12 deload", "Visual strength trendline & tonnage charts"],
        preview: { accent: "#f97316", headerBg: "#fff7ed", tag: "5D POWERBUILD", title: "BLOCK 2 — WAVE 3", rows: [["Competition Squat", "4", "4", "85% / RPE 8"], ["Paused Bench Press", "3", "6", "75% / RPE 7"], ["Romanian Deadlift", "3", "8–10", "RIR 2"], ["Hanging Leg Raise", "3", "12–15", "RIR 1"]] },
        downloadUrl: "https://example.com/downloads/yuvifitnessonline-powerbuilding-12wk.xlsx",
        actionLabel: "Download Excel (.xlsx)",
        instructions: "Enter your conservative training maxes in the Setup tab—weights update automatically.",
      },
      {
        id: "beginner-gym-pdf",
        name: "First 8 Weeks Gym Starter Guide",
        format: "PDF",
        categories: ["PDF", "Beginner"],
        level: "Beginner",
        duration: "8 Weeks",
        daysPerWeek: "3 Days",
        popular: false,
        shortDescription: "Step-by-step illustrated beginner program with machine/free-weight swaps, tempo basics, and tracking sheets.",
        features: ["Machine-friendly alternatives for busy gyms", "Plain-English warm-up & progressive overload guide", "8-week printable progress calendar included"],
        preview: { accent: "#dc2626", headerBg: "#fef2f2", tag: "STARTER PDF", title: "FIRST STEPS CHECKLIST", rows: [["Leg Press / Squat", "3", "10", "60–90s rest"], ["Chest Press Machine", "3", "10", "60–90s rest"], ["Seated Row Machine", "3", "12", "60s rest"], ["Incline Walk", "1", "15 min", "Zone 2"]] },
        downloadUrl: "https://example.com/downloads/yuvifitnessonline-beginner-8wk-guide.pdf",
        actionLabel: "Download Starter PDF",
        instructions: "Keep this PDF saved on your phone or print the final pages for your first 8 weeks.",
      },
    ];
  }

  function getFileProtocolFallbackGuides() {
    return [
      {
        id: "how-to-track-workouts",
        category: "Training Fundamentals",
        readTime: "5 min read",
        date: "Updated 2026",
        title: "How to Track Workouts Without Overcomplicating It",
        excerpt: "Why logging just four simple numbers per set outperforms complicated fitness apps—and how to build a habit that drives real PRs.",
        accent: "#2563eb",
        icon: "sheet",
        recommendedTemplateId: "fullbody-3day-sheets",
        takeaways: [
          "Track four columns only: Exercise, Load, Reps, and RIR.",
          "Standardize rest times and exercise order before comparing weeks.",
          "Review last session before your first working set."
        ],
        sections: [
          {
            heading: "Why Simple Logs Win Long-Term",
            paragraphs: [
              "Most lifters quit tracking due to friction between sets. A clean sheet highlights progressive overload signals: more weight, more reps, or better control."
            ]
          }
        ]
      },
      {
        id: "3-day-full-body-split-guide",
        category: "Workout Splits",
        readTime: "6 min read",
        date: "Updated 2026",
        title: "3-Day Full Body Split Guide: Maximum Results in 3 Hours a Week",
        excerpt: "How to structure Monday, Wednesday, and Friday sessions so every major muscle gets hit 3× weekly with built-in recovery.",
        accent: "#16a34a",
        icon: "calendar",
        recommendedTemplateId: "fullbody-3day-sheets",
        takeaways: [
          "Train each muscle 2–3× per week with balanced A/B sessions.",
          "Leave at least one rest day between full-body workouts."
        ],
        sections: [
          {
            heading: "Who Should Run a 3-Day Full Body Split?",
            paragraphs: [
              "A 3-day full body plan is one of the highest-ROI programs for beginners, busy lifters, and anyone returning from a break."
            ]
          }
        ]
      },
      {
        id: "lean-bulk-basics",
        category: "Nutrition & Physique",
        readTime: "7 min read",
        date: "Updated 2026",
        title: "Lean Bulk Basics: Build Muscle Without Unnecessary Fat Gain",
        excerpt: "A practical framework for setting a modest calorie surplus, hitting daily protein targets, and using weekly scale averages.",
        accent: "#f97316",
        icon: "trend",
        recommendedTemplateId: "ppl-6day-sheets",
        takeaways: [
          "Aim for a modest surplus of 200–300 kcal above maintenance.",
          "Target 1.6–2.2 g protein per kg bodyweight daily.",
          "Use 7-day average scale weight to guide adjustments."
        ],
        sections: [
          {
            heading: "Why Slower Surpluses Build Better Physiques",
            paragraphs: [
              "Controlled surpluses fuel months of steady gym PRs without forcing harsh cutting phases later."
            ]
          }
        ]
      }
    ];
  }

  /* Data Loading */
  async function loadTemplates() {
    els.errorState.hidden = true;
    try {
      const response = await fetch(CONFIG.templatesEndpoint, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const rawList = Array.isArray(data) ? data : data.templates || [];
      state.templates = rawList.map(normalizeTemplate).filter(Boolean);
    } catch (error) {
      if (window.location.protocol === "file:") {
        console.warn("Opened via file:// — using built-in preview templates. Serve via HTTP/GitHub Pages to load live templates.json edits.");
        state.templates = getFileProtocolFallbackTemplates().map(normalizeTemplate);
      } else {
        console.error("Failed to load templates:", error);
        els.templatesGrid.innerHTML = "";
        els.resultCount.textContent = "Unable to load";
        els.errorMessage.textContent = `Could not fetch "${CONFIG.templatesEndpoint}". Make sure the file exists and contains valid JSON.`;
        els.errorState.hidden = false;
        return;
      }
    }

    if (els.statTemplateCount && state.templates.length > 0) {
      els.statTemplateCount.textContent = `${state.templates.length}`;
    }

    renderTemplates();
  }

  async function loadGuides() {
    try {
      const response = await fetch(CONFIG.guidesEndpoint, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.guides = Array.isArray(data) ? data : data.guides || [];
    } catch (error) {
      if (window.location.protocol === "file:") {
        state.guides = getFileProtocolFallbackGuides();
      } else {
        console.warn("Failed to load guides.json:", error);
        state.guides = getFileProtocolFallbackGuides();
      }
    }
    renderGuides();
  }

  /* Render Templates */
  function getFilteredTemplates() {
    const query = state.searchQuery.trim().toLowerCase();
    const category = state.activeCategory;

    return state.templates.filter((tpl) => {
      const matchesCategory =
        category === "All" ||
        tpl.format.toLowerCase() === category.toLowerCase() ||
        tpl.categories.some((c) => c.toLowerCase() === category.toLowerCase());

      if (!matchesCategory) return false;
      if (!query) return true;

      const haystack = [
        tpl.name,
        tpl.format,
        tpl.level,
        tpl.duration,
        tpl.daysPerWeek,
        tpl.shortDescription,
        tpl.categories.join(" "),
        tpl.features.join(" "),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }

  function buildThumbnailHtml(tpl) {
    if (tpl.thumbnail) {
      return `
        <div class="template-thumb" style="padding:0">
          <img
            src="${escapeHtml(safeUrl(tpl.thumbnail))}"
            alt="${escapeHtml(tpl.name)} preview"
            class="template-thumb-img"
            loading="lazy"
          />
        </div>
      `;
    }

    const preview = tpl.preview || {
      accent: tpl.format === "PDF" ? "#dc2626" : tpl.format === "Excel" ? "#047857" : "#2563eb",
      headerBg: tpl.format === "PDF" ? "#fef2f2" : tpl.format === "Excel" ? "#ecfdf5" : "#eff6ff",
      tag: tpl.format.toUpperCase(),
      title: tpl.name.toUpperCase().slice(0, 26),
      rows: [
        ["Exercise A", "4", "8–10", "RIR 2"],
        ["Exercise B", "3", "10–12", "RIR 1"],
        ["Exercise C", "3", "12–15", "RIR 1"],
        ["Exercise D", "2", "15", "RIR 0"],
      ],
    };

    const rowsHtml = (preview.rows || [])
      .slice(0, 4)
      .map(
        (cols) => `
          <div class="thumb-row">
            <span>${escapeHtml(cols[0] || "")}</span>
            <span>${escapeHtml(cols[1] || "")}</span>
            <span>${escapeHtml(cols[2] || "")}</span>
            <span>${escapeHtml(cols[3] || "")}</span>
          </div>
        `
      )
      .join("");

    return `
      <div class="template-thumb" style="--thumb-bg:${escapeHtml(preview.headerBg)}; --thumb-accent:${escapeHtml(preview.accent)};">
        <div class="thumb-sheet" aria-hidden="true">
          <div class="thumb-sheet-head">
            <span>${escapeHtml(preview.title)}</span>
            <span class="thumb-sheet-tag">${escapeHtml(preview.tag)}</span>
          </div>
          <div class="thumb-sheet-rows">
            ${rowsHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderTemplates() {
    const filtered = getFilteredTemplates();
    const total = state.templates.length;

    els.resultCount.textContent =
      filtered.length === total
        ? `Showing all ${total} templates`
        : `Showing ${filtered.length} of ${total} templates`;

    if (filtered.length === 0) {
      els.templatesGrid.innerHTML = "";
      els.emptyState.hidden = false;
      return;
    }

    els.emptyState.hidden = true;

    const checkIcon = `<svg viewBox="0 0 18 18" width="15" height="15" fill="none" aria-hidden="true"><path d="M4 9.5l3.2 3.2L14 5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const downloadIcon = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true"><path d="M10 3.5v9m0 0l3.5-3.5M10 12.5L6.5 9M4 15.5h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    els.templatesGrid.innerHTML = filtered
      .map((tpl) => {
        const badgeCls = formatBadgeClass(tpl.format);
        const popularBadge = tpl.popular
          ? `<span class="badge badge-popular">Popular</span>`
          : "";
        const durationMeta = [tpl.daysPerWeek, tpl.duration].filter(Boolean).join(" • ");

        const featuresHtml = tpl.features
          .slice(0, 3)
          .map((feat) => `<li>${checkIcon}<span>${escapeHtml(feat)}</span></li>`)
          .join("");

        return `
          <article class="template-card" data-template-id="${escapeHtml(tpl.id)}">
            ${buildThumbnailHtml(tpl)}
            <div class="card-body">
              <div class="card-meta-row">
                <div class="card-badges">
                  <span class="badge ${badgeCls}">${escapeHtml(tpl.format)}</span>
                  ${popularBadge}
                </div>
                <span class="card-duration">${escapeHtml(durationMeta)}</span>
              </div>
              <h3 class="card-title">${escapeHtml(tpl.name)}</h3>
              <p class="card-desc">${escapeHtml(tpl.shortDescription)}</p>
              <ul class="card-features">
                ${featuresHtml}
              </ul>
              <div class="card-footer">
                <button
                  type="button"
                  class="btn btn-primary btn-block"
                  data-download-id="${escapeHtml(tpl.id)}"
                >
                  ${downloadIcon}
                  <span>Download Free</span>
                </button>
                <span class="card-level">Level: ${escapeHtml(tpl.level)}</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  /* Render Guides */
  function guideTint(accent) {
    if (accent === "#16a34a") return "#f0fdf4";
    if (accent === "#f97316") return "#fff7ed";
    return "#eff6ff";
  }

  function guideIconSvg(icon) {
    if (icon === "calendar") {
      return `<svg class="guide-cover-pattern" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    }
    if (icon === "trend") {
      return `<svg class="guide-cover-pattern" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 17l6-6 4 4 8-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 6h5v5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    return `<svg class="guide-cover-pattern" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M4 9.5h16M9.5 9.5V20" stroke="currentColor" stroke-width="1.8"/></svg>`;
  }

  function renderGuides() {
    if (!els.guidesGrid) return;
    const arrowSvg = `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" aria-hidden="true"><path d="M3.5 9h11m0 0L10 4.5M14.5 9L10 13.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    els.guidesGrid.innerHTML = state.guides
      .map(
        (guide) => `
          <article class="guide-card" style="--guide-accent:${escapeHtml(guide.accent || "#2563eb")}; --guide-tint:${guideTint(guide.accent)};">
            <div class="guide-cover">
              <span class="guide-cat-pill">${escapeHtml(guide.category)}</span>
              <span class="guide-cover-meta">${escapeHtml(guide.readTime)} • ${escapeHtml(guide.date || "")}</span>
              ${guideIconSvg(guide.icon)}
            </div>
            <div class="guide-body">
              <h3 class="guide-title">${escapeHtml(guide.title)}</h3>
              <p class="guide-excerpt">${escapeHtml(guide.excerpt)}</p>
              <button
                type="button"
                class="guide-read-btn"
                data-guide-id="${escapeHtml(guide.id)}"
              >
                <span>Read Guide</span>
                ${arrowSvg}
              </button>
            </div>
          </article>
        `
      )
      .join("");
  }

  /* Modal Helpers */
  function openModal(modalEl, focusSelector) {
    if (!modalEl) return;
    state.lastFocusedElement = document.activeElement;
    modalEl.hidden = false;
    document.body.classList.add("modal-open");
    setTimeout(() => {
      const target = focusSelector
        ? modalEl.querySelector(focusSelector)
        : modalEl.querySelector(".modal-close");
      if (target) target.focus();
    }, 30);
  }

  function closeModal(modalEl) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    const anyOpen = [els.downloadModal, els.guideModal, els.legalModal].some(
      (m) => m && !m.hidden
    );
    if (!anyOpen) {
      document.body.classList.remove("modal-open");
    }
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  /* Download Modal Flow */
  function openDownloadModal(templateId) {
    const tpl = state.templates.find((item) => item.id === templateId);
    if (!tpl) return;

    state.selectedTemplate = tpl;

    els.downloadFormView.hidden = false;
    els.downloadSuccessView.hidden = true;
    els.leadNameError.textContent = "";
    els.leadEmailError.textContent = "";
    els.leadName.classList.remove("is-invalid");
    els.leadEmail.classList.remove("is-invalid");

    els.modalFormatBadge.textContent = tpl.format;
    els.modalFormatBadge.className = `badge ${formatBadgeClass(tpl.format)}`;
    els.modalMetaPill.textContent = [tpl.duration, tpl.daysPerWeek].filter(Boolean).join(" • ");
    els.modalTemplateName.textContent = tpl.name;

    // Pre-fill saved visitor info if available
    const saved = readStorage("yuvi_visitor", null);
    if (saved) {
      if (!els.leadName.value && saved.name) els.leadName.value = saved.name;
      if (!els.leadEmail.value && saved.email) els.leadEmail.value = saved.email;
    }

    openModal(els.downloadModal, saved && saved.email ? "#leadSubmitBtn" : "#leadName");
  }

  function showDownloadSuccess(name, tpl, webhookResult) {
    els.downloadFormView.hidden = true;
    els.downloadSuccessView.hidden = false;

    els.successLeadGreeting.innerHTML = `Thanks, <strong>${escapeHtml(name)}</strong>! Click below to access <strong>${escapeHtml(tpl.name)}</strong>.`;
    els.successInstructions.textContent = tpl.instructions;
    els.directDownloadLink.href = safeUrl(tpl.downloadUrl);
    els.directDownloadLink.textContent = tpl.actionLabel;

    if (webhookResult && webhookResult.demo) {
      els.webhookNote.hidden = false;
      els.webhookNote.textContent = "Demo mode: Add your Google Apps Script URL to CONFIG.webhookUrl in app.js to log leads to Google Sheets.";
    } else {
      els.webhookNote.hidden = true;
    }

    setTimeout(() => els.directDownloadLink.focus(), 40);
  }

  async function handleLeadSubmit(event) {
    event.preventDefault();
    const tpl = state.selectedTemplate;
    if (!tpl) return;

    const name = els.leadName.value.trim();
    const email = els.leadEmail.value.trim();
    let valid = true;

    els.leadNameError.textContent = "";
    els.leadEmailError.textContent = "";
    els.leadName.classList.remove("is-invalid");
    els.leadEmail.classList.remove("is-invalid");

    if (name.length < 2) {
      els.leadNameError.textContent = "Please enter your name.";
      els.leadName.classList.add("is-invalid");
      valid = false;
    }
    if (!isValidEmail(email)) {
      els.leadEmailError.textContent = "Please enter a valid email address.";
      els.leadEmail.classList.add("is-invalid");
      valid = false;
    }
    if (!valid) return;

    // Submit state
    const label = els.leadSubmitBtn.querySelector(".btn-label");
    const spinner = els.leadSubmitBtn.querySelector(".btn-spinner");
    els.leadSubmitBtn.disabled = true;
    label.textContent = "Unlocking...";
    spinner.hidden = false;

    writeStorage("yuvi_visitor", { name, email });

    const payload = {
      type: "lead",
      name,
      email,
      templateId: tpl.id,
      templateName: tpl.name,
      format: tpl.format,
      timestamp: new Date().toISOString(),
      source: window.location.href,
    };

    const result = await postToWebhook(payload);

    els.leadSubmitBtn.disabled = false;
    label.textContent = "Unlock Free Download";
    spinner.hidden = true;

    showDownloadSuccess(name, tpl, result);
  }

  /* Guide Reader Modal */
  function openGuideModal(guideId) {
    const guide = state.guides.find((g) => g.id === guideId);
    if (!guide) return;

    const takeawaysHtml =
      Array.isArray(guide.takeaways) && guide.takeaways.length
        ? `
          <div class="reader-takeaways">
            <h3>Key Takeaways</h3>
            <ul>
              ${guide.takeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
            </ul>
          </div>
        `
        : "";

    const sectionsHtml = (guide.sections || [])
      .map((sec) => {
        const paras = (sec.paragraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("");
        const bullets = Array.isArray(sec.bullets) && sec.bullets.length
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`
          : "";
        return `
          <div class="reader-section">
            <h3>${escapeHtml(sec.heading)}</h3>
            ${paras}
            ${bullets}
          </div>
        `;
      })
      .join("");

    let tableHtml = "";
    if (guide.table && Array.isArray(guide.table.headers) && Array.isArray(guide.table.rows)) {
      tableHtml = `
        <div class="reader-table-wrap">
          <table class="reader-table">
            ${guide.table.caption ? `<caption>${escapeHtml(guide.table.caption)}</caption>` : ""}
            <thead>
              <tr>${guide.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
            </thead>
            <tbody>
              ${guide.table.rows
                .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    const recommendedTpl = state.templates.find((t) => t.id === guide.recommendedTemplateId);
    const ctaHtml = recommendedTpl
      ? `
        <div class="reader-cta">
          <div>
            <strong>Pair this guide with a free tracker</strong>
            <span>${escapeHtml(recommendedTpl.name)} (${escapeHtml(recommendedTpl.format)})</span>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-guide-cta-download="${escapeHtml(recommendedTpl.id)}"
          >
            Download Free
          </button>
        </div>
      `
      : "";

    els.guideReaderContent.innerHTML = `
      <div class="reader-meta">
        <span class="badge badge-sheets" style="color:${escapeHtml(guide.accent || "#2563eb")}; background:${guideTint(guide.accent)}; border-color:rgba(0,0,0,0.08);">${escapeHtml(guide.category)}</span>
        <span>${escapeHtml(guide.readTime)}</span>
        <span>${escapeHtml(guide.date || "")}</span>
      </div>
      <h2 class="reader-title" id="guideModalTitle">${escapeHtml(guide.title)}</h2>
      <p class="reader-excerpt">${escapeHtml(guide.excerpt)}</p>
      ${takeawaysHtml}
      ${sectionsHtml}
      ${tableHtml}
      ${ctaHtml}
    `;

    openModal(els.guideModal);
  }

  /* Legal Modals */
  function openLegalModal(type) {
    if (type === "privacy") {
      els.legalContent.innerHTML = `
        <div class="reader-meta"><span>Legal</span><span>Effective 2026</span></div>
        <h2 class="reader-title" id="legalModalTitle">Privacy Policy</h2>
        <div class="reader-section">
          <h3>Information We Collect</h3>
          <p>When you unlock a free workout template or submit our contact form, we collect your name, email address, and the template or message you requested.</p>
        </div>
        <div class="reader-section">
          <h3>How We Use Your Information</h3>
          <ul>
            <li>To deliver requested workout templates and respond to support messages.</li>
            <li>To share occasional template updates and free training guides.</li>
            <li>We never sell, rent, or trade your personal information with third parties.</li>
          </ul>
        </div>
        <div class="reader-section">
          <h3>Local Browser Storage</h3>
          <p>We may remember your first name and email in your browser's local storage purely so you don't have to re-type them for additional downloads.</p>
        </div>
        <div class="reader-section">
          <h3>Data Removal</h3>
          <p>To request deletion of your contact information at any time, email <a class="inline-link" href="mailto:${escapeHtml(CONFIG.contactEmail)}">${escapeHtml(CONFIG.contactEmail)}</a>.</p>
        </div>
      `;
    } else {
      els.legalContent.innerHTML = `
        <div class="reader-meta"><span>Legal</span><span>Effective 2026</span></div>
        <h2 class="reader-title" id="legalModalTitle">Terms of Use</h2>
        <div class="reader-section">
          <h3>Template License</h3>
          <p>All templates provided on ${escapeHtml(CONFIG.brandName)} are free for personal training and private client coaching. Personal trainers may customize copies for paying clients, but public resale or redistribution of unmodified files is not permitted.</p>
        </div>
        <div class="reader-section">
          <h3>Fitness Disclaimer</h3>
          <p>All workout splits, spreadsheets, and guides are provided for general educational and informational purposes only and do not constitute medical advice. Consult a qualified physician or certified professional before starting a new exercise or nutrition program.</p>
        </div>
        <div class="reader-section">
          <h3>Questions</h3>
          <p>Reach us anytime at <a class="inline-link" href="mailto:${escapeHtml(CONFIG.contactEmail)}">${escapeHtml(CONFIG.contactEmail)}</a>.</p>
        </div>
      `;
    }
    openModal(els.legalModal);
  }

  /* Filter Helper */
  function setActiveCategory(category) {
    state.activeCategory = category;
    if (!els.filterTabs) return;
    els.filterTabs.querySelectorAll(".filter-tab").forEach((tab) => {
      const isMatch = tab.dataset.filter === category;
      tab.classList.toggle("is-active", isMatch);
      tab.setAttribute("aria-selected", String(isMatch));
    });
    renderTemplates();
  }

  /* Mobile Menu */
  function toggleMobileMenu(forceState) {
    const isOpen =
      typeof forceState === "boolean"
        ? forceState
        : els.menuToggle.getAttribute("aria-expanded") !== "true";

    els.menuToggle.setAttribute("aria-expanded", String(isOpen));
    els.menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    els.mobileDrawer.classList.toggle("is-open", isOpen);
    els.mobileDrawer.setAttribute("aria-hidden", String(!isOpen));
    document.body.classList.toggle("menu-open", isOpen);
  }

  /* Scrollspy & Sticky Header Shadow */
  function initScrollEffects() {
    const sections = ["home", "templates", "about", "guides", "contact"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const onScroll = () => {
      els.header.classList.toggle("is-scrolled", window.scrollY > 12);

      const scrollPos = window.scrollY + 130;
      let activeId = "home";
      for (const sec of sections) {
        if (sec.offsetTop <= scrollPos) {
          activeId = sec.id;
        }
      }
      els.navLinks.forEach((link) => {
        const href = link.getAttribute("href");
        link.classList.toggle("is-active", href === `#${activeId}`);
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* FAQ Accordion */
  function initAccordion() {
    if (!els.faqAccordion) return;
    els.faqAccordion.addEventListener("click", (event) => {
      const trigger = event.target.closest(".accordion-trigger");
      if (!trigger) return;

      const panelId = trigger.getAttribute("aria-controls");
      const panel = document.getElementById(panelId);
      if (!panel) return;

      const isExpanded = trigger.getAttribute("aria-expanded") === "true";

      // Close sibling panels for crisp reading rhythm
      els.faqAccordion.querySelectorAll(".accordion-trigger").forEach((btn) => {
        btn.setAttribute("aria-expanded", "false");
        const p = document.getElementById(btn.getAttribute("aria-controls"));
        if (p) p.hidden = true;
      });

      if (!isExpanded) {
        trigger.setAttribute("aria-expanded", "true");
        panel.hidden = false;
      }
    });
  }

  /* Contact Form */
  async function handleContactSubmit(event) {
    event.preventDefault();
    const name = els.contactName.value.trim();
    const email = els.contactEmail.value.trim();
    const message = els.contactMessage.value.trim();

    els.contactFeedback.className = "form-feedback";
    els.contactFeedback.textContent = "";

    if (name.length < 2 || !isValidEmail(email) || message.length < 8) {
      els.contactFeedback.classList.add("is-error");
      els.contactFeedback.textContent = "Please enter your name, a valid email address, and a short message (8+ characters).";
      return;
    }

    els.contactSubmitBtn.disabled = true;
    els.contactSubmitBtn.textContent = "Sending...";

    const result = await postToWebhook({
      type: "contact",
      name,
      email,
      message,
      timestamp: new Date().toISOString(),
    });

    els.contactSubmitBtn.disabled = false;
    els.contactSubmitBtn.textContent = "Send Message";

    if (result.ok) {
      els.contactForm.reset();
      els.contactFeedback.classList.add("is-success");
      els.contactFeedback.textContent = result.demo
        ? "Message saved in demo mode! Configure CONFIG.webhookUrl in app.js to receive messages directly in Google Sheets."
        : "Thanks for reaching out! We'll reply within 1–2 business days.";
    } else {
      els.contactFeedback.classList.add("is-error");
      els.contactFeedback.textContent = `Could not send right now. Please email us directly at ${CONFIG.contactEmail}.`;
    }
  }

  /* Event Bindings */
  function bindEvents() {
    // Current year
    if (els.currentYear) {
      els.currentYear.textContent = String(new Date().getFullYear());
    }

    // Mobile nav toggle
    els.menuToggle.addEventListener("click", () => toggleMobileMenu());
    els.mobileLinks.forEach((link) => {
      link.addEventListener("click", () => toggleMobileMenu(false));
    });

    // Category filter tabs
    els.filterTabs.addEventListener("click", (event) => {
      const tab = event.target.closest(".filter-tab");
      if (!tab) return;
      setActiveCategory(tab.dataset.filter);
    });

    // Search input (debounced)
    const onSearch = debounce(() => {
      state.searchQuery = els.searchInput.value;
      els.clearSearchBtn.hidden = state.searchQuery.length === 0;
      renderTemplates();
    }, 120);

    els.searchInput.addEventListener("input", onSearch);
    els.clearSearchBtn.addEventListener("click", () => {
      els.searchInput.value = "";
      state.searchQuery = "";
      els.clearSearchBtn.hidden = true;
      els.searchInput.focus();
      renderTemplates();
    });

    // Empty & Error recovery
    els.resetFiltersBtn.addEventListener("click", () => {
      els.searchInput.value = "";
      state.searchQuery = "";
      els.clearSearchBtn.hidden = true;
      setActiveCategory("All");
    });

    els.retryLoadBtn.addEventListener("click", loadTemplates);

    // Delegated clicks: download buttons, guide buttons, modal closes, legal links, quick filters
    document.addEventListener("click", (event) => {
      const downloadBtn = event.target.closest("[data-download-id]");
      if (downloadBtn) {
        openDownloadModal(downloadBtn.dataset.downloadId);
        return;
      }

      const guideBtn = event.target.closest("[data-guide-id]");
      if (guideBtn) {
        openGuideModal(guideBtn.dataset.guideId);
        return;
      }

      const guideCtaBtn = event.target.closest("[data-guide-cta-download]");
      if (guideCtaBtn) {
        const id = guideCtaBtn.dataset.guideCtaDownload;
        closeModal(els.guideModal);
        openDownloadModal(id);
        return;
      }

      const legalBtn = event.target.closest("[data-legal]");
      if (legalBtn) {
        openLegalModal(legalBtn.dataset.legal);
        return;
      }

      const closeBtn = event.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(document.getElementById(closeBtn.dataset.closeModal));
        return;
      }

      const quickFilter = event.target.closest("[data-quick-filter]");
      if (quickFilter) {
        setActiveCategory(quickFilter.dataset.quickFilter);
      }

      // Close modal on backdrop click
      if (event.target.classList && event.target.classList.contains("modal-backdrop")) {
        closeModal(event.target);
      }
    });

    // ESC closes modals / mobile menu
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!els.downloadModal.hidden) closeModal(els.downloadModal);
      else if (!els.guideModal.hidden) closeModal(els.guideModal);
      else if (!els.legalModal.hidden) closeModal(els.legalModal);
      else if (els.mobileDrawer.classList.contains("is-open")) toggleMobileMenu(false);
    });

    // Lead form submit
    els.leadForm.addEventListener("submit", handleLeadSubmit);

    // Copy link button
    els.copyLinkBtn.addEventListener("click", async () => {
      if (!state.selectedTemplate) return;
      const url = safeUrl(state.selectedTemplate.downloadUrl);
      try {
        await navigator.clipboard.writeText(url);
        showToast("Template link copied to clipboard!");
      } catch {
        showToast("Copy blocked — use the button above to open.");
      }
    });

    // Contact form submit
    els.contactForm.addEventListener("submit", handleContactSubmit);
  }

  /* Init */
  function init() {
    bindEvents();
    initScrollEffects();
    initAccordion();
    loadTemplates();
    loadGuides();
  }

  init();
})();
