/* ==========================================================================
   DocuSaathi — app.js
   Pure frontend logic. No network calls, no backend, no AI.
   ========================================================================== */

(function () {
  "use strict";

  /* ---------------------------------------------------------------- */
  /* State                                                             */
  /* ---------------------------------------------------------------- */
  const state = {
    currentPage: "home",
    selectedServiceId: null,
    uploadedFiles: [] // { id, file, url }
  };

  let fileIdCounter = 0;

  /* ---------------------------------------------------------------- */
  /* Icons                                                             */
  /* ---------------------------------------------------------------- */
  const ICONS = {
    loan: '<path d="M4 10h16M4 10a2 2 0 00-2 2v6a2 2 0 002 2h16a2 2 0 002-2v-6a2 2 0 00-2-2M4 10l2-5h12l2 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="15" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    scholarship: '<path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 8v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    passport: '<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 16.5c.6-1.8 2-2.7 3.8-2.7s3.2.9 3.8 2.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    kyc: '<path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    file: '<path d="M6 2h9l5 5v13a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 012-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 2v6h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
  };

  function svgIcon(name, size = 24) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name] || ICONS.file}</svg>`;
  }

  /* ---------------------------------------------------------------- */
  /* Navigation                                                        */
  /* ---------------------------------------------------------------- */
  const STEP_MAP = { home: 0, services: 1, upload: 2, result: 3 };

  function goTo(pageName) {
    document.querySelectorAll(".page").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.page === pageName);
    });
    state.currentPage = pageName;
    updateStepper(pageName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateStepper(pageName) {
    const activeIndex = STEP_MAP[pageName] || 0;
    document.querySelectorAll(".step").forEach((el) => {
      const stepIndex = Number(el.dataset.step);
      el.classList.toggle("is-active", stepIndex === activeIndex);
      el.classList.toggle("is-done", stepIndex < activeIndex);
    });
  }

  document.addEventListener("click", (e) => {
    const navEl = e.target.closest("[data-nav]");
    if (!navEl) return;
    const target = navEl.dataset.nav;
    if (target === "upload" && !state.selectedServiceId) {
      goTo("services");
      return;
    }
    goTo(target);
  });

  /* ---------------------------------------------------------------- */
  /* Service selection page                                            */
  /* ---------------------------------------------------------------- */
  function renderServiceGrid() {
    const grid = document.getElementById("serviceGrid");
    grid.innerHTML = SERVICES.map(
      (service) => `
      <button class="service-card glass" data-service="${service.id}">
        <span class="service-icon">${svgIcon(service.icon, 26)}</span>
        <h3>${service.title}</h3>
        <p>${service.tagline}</p>
        <span class="service-arrow">
          ${service.docs.length} documents needed
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </span>
      </button>`
    ).join("");

    grid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-service]");
      if (!card) return;
      selectService(card.dataset.service);
    });
  }

  function selectService(serviceId) {
    const service = getServiceById(serviceId);
    if (!service) return;
    state.selectedServiceId = serviceId;
    state.uploadedFiles = [];
    renderUploadPage(service);
    goTo("upload");
  }

  /* ---------------------------------------------------------------- */
  /* Upload page                                                       */
  /* ---------------------------------------------------------------- */
  function renderUploadPage(service) {
    document.getElementById("uploadServiceTitle").textContent = `Upload documents for ${service.title}`;
    document.getElementById("uploadServiceSub").textContent =
      `Here's what we'll need to verify your ${service.title.toLowerCase()} application.`;

    const list = document.getElementById("docRequiredList");
    list.innerHTML =
      `<h4>Required documents</h4>` +
      service.docs
        .map((doc) => `<div class="req-item"><span class="req-dot"></span>${doc.label}</div>`)
        .join("");

    clearPreviews();
    updateVerifyButtonState();
  }

  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const browseLink = document.getElementById("browseLink");

  ["click"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      if (e.target === browseLink || e.target === dropzone || dropzone.contains(e.target)) {
        fileInput.click();
      }
    });
  });

  fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    fileInput.value = "";
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-dragover");
    });
  });
  dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  });

  function handleFiles(fileList) {
    Array.from(fileList).forEach((file) => {
      const id = `f${++fileIdCounter}`;
      const isImage = file.type.startsWith("image/");
      const entry = { id, file, url: isImage ? URL.createObjectURL(file) : null, isImage };
      state.uploadedFiles.push(entry);
    });
    renderPreviews();
    updateVerifyButtonState();
  }

  function removeFile(id) {
    const idx = state.uploadedFiles.findIndex((f) => f.id === id);
    if (idx > -1) {
      const [removed] = state.uploadedFiles.splice(idx, 1);
      if (removed.url) URL.revokeObjectURL(removed.url);
    }
    renderPreviews();
    updateVerifyButtonState();
  }

  function clearPreviews() {
    state.uploadedFiles.forEach((f) => f.url && URL.revokeObjectURL(f.url));
    state.uploadedFiles = [];
    renderPreviews();
  }

  function renderPreviews() {
    const section = document.getElementById("previewSection");
    const grid = document.getElementById("previewGrid");
    const count = document.getElementById("fileCount");

    count.textContent = state.uploadedFiles.length;
    section.hidden = state.uploadedFiles.length === 0;

    grid.innerHTML = state.uploadedFiles
      .map(
        (f) => `
      <div class="preview-item" data-id="${f.id}">
        <button class="preview-remove" data-remove="${f.id}" aria-label="Remove file">&times;</button>
        ${
          f.isImage
            ? `<img src="${f.url}" alt="${escapeHtml(f.file.name)}" />`
            : `<div class="file-icon-wrap">${svgIcon("file", 30)}</div>`
        }
        <div class="fname">${escapeHtml(f.file.name)}</div>
      </div>`
      )
      .join("");

    grid.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeFile(btn.dataset.remove);
      });
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function updateVerifyButtonState() {
    document.getElementById("verifyBtn").disabled = state.uploadedFiles.length === 0;
  }

  /* ---------------------------------------------------------------- */
  /* Verify → loading → result (no backend, purely simulated)          */
  /* ---------------------------------------------------------------- */
  const verifyBtn = document.getElementById("verifyBtn");
  const loaderOverlay = document.getElementById("loaderOverlay");
  const loaderText = document.getElementById("loaderText");

  const LOADER_MESSAGES = [
    "Reading your document…",
    "Checking fields against the format…",
    "Compiling your report…"
  ];

  verifyBtn.addEventListener("click", () => {
    if (state.uploadedFiles.length === 0) return;
    runVerificationSimulation();
  });

  function runVerificationSimulation() {
    loaderOverlay.hidden = false;
    loaderOverlay.classList.add("is-visible");
    loaderOverlay.style.display = "flex";
    let step = 0;
    loaderText.textContent = LOADER_MESSAGES[0];
    const interval = setInterval(() => {
      step += 1;
      if (step < LOADER_MESSAGES.length) {
        loaderText.textContent = LOADER_MESSAGES[step];
      }
    }, 650);

    setTimeout(() => {
      clearInterval(interval);
      loaderOverlay.hidden = true;
      loaderOverlay.classList.remove("is-visible");
      loaderOverlay.style.display = "none";
      renderResult();
      goTo("result");
    }, 2000);
  }

  /* ---------------------------------------------------------------- */
  /* Result page (static placeholder data — no AI involved)            */
  /* ---------------------------------------------------------------- */
  function renderResult() {
    const r = SAMPLE_RESULT;
    document.getElementById("resDocType").textContent = r.documentType;
    document.getElementById("resConfidence").textContent = `${r.confidence}%`;
    document.getElementById("resStatus").textContent = r.status;
    document.getElementById("resOcr").textContent = r.ocrText;
    document.getElementById("resSuggestions").textContent = r.suggestions;

    // Re-trigger the stamp animation each time the result page renders.
    const stamp = document.getElementById("resultStamp");
    stamp.style.animation = "none";
    void stamp.offsetWidth;
    stamp.style.animation = "";

    // Animate the confidence bar fill.
    const fill = document.getElementById("confidenceFill");
    fill.style.width = "0%";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fill.style.width = `${r.confidence}%`;
      });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Init                                                               */
  /* ---------------------------------------------------------------- */
  renderServiceGrid();
  updateStepper("home");
})();
