(function () {
  // RAM-only admin session state (resets on page reload)
  let adminToken = null;
  let adminFullName = "";
  let allBooks = [];
  let deleteConfirmStep = {}; // { [bookId]: 1 | 2 }

  function baseUrl(path) {
    const base = window.__HELFREX_BASE__ || "";
    return `${base}/${String(path || "").replace(/^\/+/, "")}`;
  }

  async function fetchJsonSafe(url, options) {
    const res = await fetch(url, options);
    const rawText = await res.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      const snippet = rawText.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
      const err = new Error(`HTTP ${res.status} — ${snippet || "Invalid server response"}`);
      err.status = res.status;
      throw err;
    }

    if (!res.ok || !data || !data.ok) {
      const err = new Error((data && data.message) || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const els = {
    brandLockup: () => document.getElementById("brand-lockup"),
    langToggleBtn: () => document.getElementById("lang-toggle-btn"),
    langMenu: () => document.getElementById("lang-menu"),
    libraryView: () => document.getElementById("library-view"),
    readerView: () => document.getElementById("reader-view"),
    adminView: () => document.getElementById("admin-view"),
    adminLoginView: () => document.getElementById("admin-login-view"),
    adminDashboardView: () => document.getElementById("admin-dashboard-view"),
    searchInput: () => document.getElementById("search-input"),
    searchBtn: () => document.getElementById("search-btn"),
    filterToggleBtn: () => document.getElementById("filter-toggle-btn"),
    filterPanel: () => document.getElementById("filter-panel"),
    filterGrade: () => document.getElementById("filter-grade"),
    filterSubject: () => document.getElementById("filter-subject"),
    filterType: () => document.getElementById("filter-type"),
    filterResetBtn: () => document.getElementById("filter-reset-btn"),
    libraryStatus: () => document.getElementById("library-status"),
    booksGrid: () => document.getElementById("books-grid"),
    adminLoginForm: () => document.getElementById("admin-login-form"),
    adminFullnameInput: () => document.getElementById("admin-fullname-input"),
    adminPasswordInput: () => document.getElementById("admin-password-input"),
    adminLoginError: () => document.getElementById("admin-login-error"),
    adminWelcomeText: () => document.getElementById("admin-welcome-text"),
    adminFeedback: () => document.getElementById("admin-feedback"),
    adminAddForm: () => document.getElementById("admin-add-form"),
    adminEditModal: () => document.getElementById("admin-edit-modal"),
    adminEditForm: () => document.getElementById("admin-edit-form"),
    adminEditGrid: () => document.getElementById("admin-edit-grid"),
    adminDeleteGrid: () => document.getElementById("admin-delete-grid")
  };

  function isAdminPath() {
    const base = window.__HELFREX_BASE__ || "";
    const path = window.location.pathname;
    const rel = base && path.startsWith(base) ? path.slice(base.length) : path;
    const params = new URLSearchParams(window.location.search);
    return /^\/adminpdf(?:\.php)?\/?$/.test(rel) || params.has("adminpdf") || window.__HELFREX_INITIAL_ROUTE__ === "/adminpdf";
  }

  function showStatus(el, message, type) {
    if (!el) return;
    el.textContent = message;
    el.className = "status-message";
    if (type === "error") el.classList.add("status-error");
    if (type === "success") el.classList.add("status-success");
    el.classList.remove("hidden");
  }

  function hideStatus(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
  }

  function translateBookType(rawType) {
    const { t } = window.HelfrexI18n;
    if (rawType === "Dərslik") return t("typeTextbook");
    if (rawType === "İş Dəftəri") return t("typeWorkbook");
    if (rawType === "Digər") return t("typeOther");
    return rawType;
  }

  function createCoverElement(book) {
    const wrap = document.createElement("div");
    wrap.className = "book-cover-wrap";

    if (book.cover_path) {
      const img = document.createElement("img");
      img.className = "book-cover-img";
      img.src = book.cover_path.startsWith("http")
        ? book.cover_path
        : baseUrl(book.cover_path);
      img.alt = book.title;
      img.loading = "lazy";
      img.onerror = () => {
        wrap.innerHTML = "";
        wrap.appendChild(createCoverFallback(book));
      };
      wrap.appendChild(img);
    } else {
      wrap.appendChild(createCoverFallback(book));
    }

    return wrap;
  }

  function createCoverFallback(book) {
    const fallback = document.createElement("div");
    fallback.className = "book-cover-fallback";

    const top = document.createElement("span");
    top.textContent = `${book.grade} · ${book.subject}`;

    const title = document.createElement("span");
    title.className = "book-cover-fallback-title";
    title.textContent = book.title;

    const bottom = document.createElement("span");
    bottom.textContent = translateBookType(book.book_type);

    fallback.append(top, title, bottom);
    return fallback;
  }

  function renderLibraryBooks(books) {
    const { t } = window.HelfrexI18n;
    const grid = els.booksGrid();
    const status = els.libraryStatus();
    if (!grid) return;

    grid.innerHTML = "";
    if (!books || books.length === 0) {
      showStatus(status, t("emptyBooks"), "info");
      return;
    }
    hideStatus(status);

    books.forEach((book) => {
      const card = document.createElement("article");
      card.className = "book-card";

      const cover = createCoverElement(book);
      const body = document.createElement("div");
      body.className = "book-card-body";

      const title = document.createElement("h3");
      title.className = "book-card-title";
      title.textContent = book.title;

      const meta = document.createElement("p");
      meta.className = "book-card-meta";
      meta.textContent = `${book.grade} · ${book.subject} · ${translateBookType(book.book_type)}`;

      const actions = document.createElement("div");
      actions.className = "book-card-actions";

      const pdfBtn = document.createElement("button");
      pdfBtn.type = "button";
      pdfBtn.className = "btn btn-primary btn-open-pdf";
      pdfBtn.textContent = t("openPdfBtn");
      pdfBtn.addEventListener("click", () => openReaderForBook(book));
      actions.appendChild(pdfBtn);

      body.append(title, meta, actions);
      card.append(cover, body);
      grid.appendChild(card);
    });
  }

  function openReaderForBook(book) {
    els.libraryView()?.classList.add("hidden");
    els.adminView()?.classList.add("hidden");
    window.HelfrexPdfViewer.openBook(book, () => {
      if (isAdminPath()) {
        els.adminView()?.classList.remove("hidden");
      } else {
        els.libraryView()?.classList.remove("hidden");
      }
    });
  }

  async function fetchBooks() {
    const { t } = window.HelfrexI18n;
    const status = els.libraryStatus();
    showStatus(status, t("loadingBooks"), "info");

    const params = new URLSearchParams();
    const q = els.searchInput()?.value.trim() || "";
    const grade = els.filterGrade()?.value || "all";
    const subject = els.filterSubject()?.value || "all";
    const bookType = els.filterType()?.value || "all";

    if (q) params.set("q", q);
    if (grade !== "all") params.set("grade", grade);
    if (subject !== "all") params.set("subject", subject);
    if (bookType !== "all") params.set("book_type", bookType);

    try {
      const data = await fetchJsonSafe(baseUrl(`api/books_list.php?${params.toString()}`));
      allBooks = data.books || [];
      renderLibraryBooks(allBooks);
      renderAdminLists();
    } catch (err) {
      showStatus(status, err.message || t("booksLoadError"), "error");
    }
  }

  function getFilteredLocalBooks() {
    const q = (els.searchInput()?.value || "").trim().toLowerCase();
    const grade = els.filterGrade()?.value || "all";
    const subject = els.filterSubject()?.value || "all";
    const bookType = els.filterType()?.value || "all";

    return allBooks.filter((b) => {
      if (q && !b.title.toLowerCase().includes(q)) return false;
      if (grade !== "all" && String(b.grade) !== String(grade)) return false;
      if (subject !== "all" && b.subject !== subject) return false;
      if (bookType !== "all" && b.book_type !== bookType) return false;
      return true;
    });
  }

  async function generateFirstPageCoverDataUrl(file) {
    if (!window.pdfjsLib || !file) return "";
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await pdfDoc.getPage(1);
      const viewport = page.getViewport({ scale: 0.9 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;
      return canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      return "";
    }
  }

  function renderAdminLists() {
    const { t } = window.HelfrexI18n;
    const editGrid = els.adminEditGrid();
    const deleteGrid = els.adminDeleteGrid();

    if (editGrid) {
      editGrid.innerHTML = "";
      allBooks.forEach((book) => {
        const card = document.createElement("article");
        card.className = "book-card";
        card.appendChild(createCoverElement(book));

        const body = document.createElement("div");
        body.className = "book-card-body";

        const title = document.createElement("h3");
        title.className = "book-card-title";
        title.textContent = book.title;

        const meta = document.createElement("p");
        meta.className = "book-card-meta";
        meta.textContent = `${book.grade} · ${book.subject} · ${translateBookType(book.book_type)}`;

        const actions = document.createElement("div");
        actions.className = "book-card-actions";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-secondary";
        editBtn.textContent = t("editBtn");
        editBtn.addEventListener("click", () => openEditBookForm(book));
        actions.appendChild(editBtn);

        body.append(title, meta, actions);
        card.appendChild(body);
        editGrid.appendChild(card);
      });
    }

    if (deleteGrid) {
      deleteGrid.innerHTML = "";
      allBooks.forEach((book) => {
        const card = document.createElement("article");
        card.className = "book-card";
        card.appendChild(createCoverElement(book));

        const body = document.createElement("div");
        body.className = "book-card-body";

        const title = document.createElement("h3");
        title.className = "book-card-title";
        title.textContent = book.title;

        const meta = document.createElement("p");
        meta.className = "book-card-meta";
        meta.textContent = `${book.grade} · ${book.subject} · ${translateBookType(book.book_type)}`;

        const actions = document.createElement("div");
        actions.className = "book-card-actions";

        const step = deleteConfirmStep[book.id] || 0;
        if (step === 0) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-danger-outline";
          delBtn.textContent = t("deleteBtn");
          delBtn.addEventListener("click", () => {
            deleteConfirmStep[book.id] = 1;
            renderAdminLists();
          });
          actions.appendChild(delBtn);
        } else {
          const box = document.createElement("div");
          box.className = "delete-confirm-box";

          const warn = document.createElement("p");
          warn.className = "delete-confirm-text";
          warn.textContent = step === 1 ? t("deleteStep1Text") : t("deleteStep2Text");

          const row = document.createElement("div");
          row.className = "book-card-actions";

          const confirmBtn = document.createElement("button");
          confirmBtn.type = "button";
          confirmBtn.className = step === 1 ? "btn btn-danger-outline" : "btn btn-danger-solid";
          confirmBtn.textContent = step === 1 ? t("deleteStep1Confirm") : t("deleteStep2Confirm");
          confirmBtn.addEventListener("click", () => {
            if (step === 1) {
              deleteConfirmStep[book.id] = 2;
              renderAdminLists();
            } else {
              performDeleteBook(book.id);
            }
          });

          const cancelBtn = document.createElement("button");
          cancelBtn.type = "button";
          cancelBtn.className = "btn btn-ghost";
          cancelBtn.textContent = t("cancelBtn");
          cancelBtn.addEventListener("click", () => {
            delete deleteConfirmStep[book.id];
            renderAdminLists();
          });

          row.append(confirmBtn, cancelBtn);
          box.append(warn, row);
          actions.appendChild(box);
        }

        body.append(title, meta, actions);
        card.appendChild(body);
        deleteGrid.appendChild(card);
      });
    }
  }

  function openEditBookForm(book) {
    document.getElementById("edit-id").value = String(book.id);
    document.getElementById("edit-title").value = book.title;
    document.getElementById("edit-grade").value = String(book.grade);
    document.getElementById("edit-subject").value = book.subject;
    document.getElementById("edit-type").value = book.book_type;
    document.getElementById("edit-pdf").value = "";
    els.adminEditModal()?.classList.remove("hidden");
    els.adminEditModal()?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function performDeleteBook(bookId) {
    const { t } = window.HelfrexI18n;
    const feedback = els.adminFeedback();
    try {
      await fetchJsonSafe(baseUrl("api/books_delete.php"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`,
          "X-Admin-Token": adminToken
        },
        body: JSON.stringify({ id: bookId })
      });
      delete deleteConfirmStep[bookId];
      showStatus(feedback, t("bookDeletedMsg"), "success");
      await fetchBooks();
    } catch (err) {
      if (err.status === 401) {
        handleExpiredAdminSession();
        return;
      }
      showStatus(feedback, err.message || "Delete failed", "error");
    }
  }

  function handleExpiredAdminSession() {
    const { t } = window.HelfrexI18n;
    adminToken = null;
    adminFullName = "";
    renderRouteView();
    showStatus(els.adminLoginError(), t("sessionExpired"), "error");
  }

  function renderRouteView() {
    const { t } = window.HelfrexI18n;
    const onAdmin = isAdminPath();
    els.readerView()?.classList.add("hidden");

    if (onAdmin) {
      els.libraryView()?.classList.add("hidden");
      els.adminView()?.classList.remove("hidden");

      if (adminToken) {
        els.adminLoginView()?.classList.add("hidden");
        els.adminDashboardView()?.classList.remove("hidden");
        const welcome = els.adminWelcomeText();
        if (welcome) welcome.textContent = `${t("welcomeAdmin")} ${adminFullName}`;
        renderAdminLists();
      } else {
        els.adminLoginView()?.classList.remove("hidden");
        els.adminDashboardView()?.classList.add("hidden");
      }
    } else {
      els.adminView()?.classList.add("hidden");
      els.libraryView()?.classList.remove("hidden");
    }
  }

  function navigateTo(path) {
    const base = window.__HELFREX_BASE__ || "";
    window.__HELFREX_INITIAL_ROUTE__ = path;
    window.history.pushState({}, "", `${base}${path}`);
    renderRouteView();
  }

  function initEvents() {
    els.brandLockup()?.addEventListener("click", (evt) => {
      evt.preventDefault();
      window.HelfrexPdfViewer.closeReader();
      navigateTo("/");
    });

    els.langToggleBtn()?.addEventListener("click", () => {
      const menu = els.langMenu();
      if (!menu) return;
      const hidden = menu.classList.toggle("hidden");
      els.langToggleBtn()?.setAttribute("aria-expanded", hidden ? "false" : "true");
    });

    document.querySelectorAll(".lang-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.getAttribute("data-lang");
        window.HelfrexI18n.setLanguage(lang);
        els.langMenu()?.classList.add("hidden");
        els.langToggleBtn()?.setAttribute("aria-expanded", "false");
      });
    });

    document.addEventListener("click", (evt) => {
      const wrap = document.getElementById("lang-switcher-wrap");
      if (wrap && !wrap.contains(evt.target)) {
        els.langMenu()?.classList.add("hidden");
        els.langToggleBtn()?.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("helfrex:langchange", () => {
      renderLibraryBooks(getFilteredLocalBooks());
      renderAdminLists();
      const welcome = els.adminWelcomeText();
      if (adminToken && welcome) {
        welcome.textContent = `${window.HelfrexI18n.t("welcomeAdmin")} ${adminFullName}`;
      }
    });

    els.searchInput()?.addEventListener("input", () => {
      renderLibraryBooks(getFilteredLocalBooks());
    });
    els.searchBtn()?.addEventListener("click", fetchBooks);
    els.filterToggleBtn()?.addEventListener("click", () => {
      const panel = els.filterPanel();
      if (!panel) return;
      const hidden = panel.classList.toggle("hidden");
      els.filterToggleBtn()?.setAttribute("aria-expanded", hidden ? "false" : "true");
    });

    [els.filterGrade(), els.filterSubject(), els.filterType()].forEach((sel) => {
      sel?.addEventListener("change", () => {
        renderLibraryBooks(getFilteredLocalBooks());
      });
    });

    els.filterResetBtn()?.addEventListener("click", () => {
      if (els.searchInput()) els.searchInput().value = "";
      if (els.filterGrade()) els.filterGrade().value = "all";
      if (els.filterSubject()) els.filterSubject().value = "all";
      if (els.filterType()) els.filterType().value = "all";
      renderLibraryBooks(allBooks);
    });

    els.adminLoginForm()?.addEventListener("submit", async (evt) => {
      evt.preventDefault();
      const { t } = window.HelfrexI18n;
      hideStatus(els.adminLoginError());

      const fullName = els.adminFullnameInput()?.value.trim() || "";
      const password = els.adminPasswordInput()?.value || "";

      try {
        const data = await fetchJsonSafe(baseUrl("api/admin_login.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: fullName, password })
        });
        adminToken = data.token;
        adminFullName = data.admin?.full_name || fullName;
        if (els.adminPasswordInput()) els.adminPasswordInput().value = "";
        renderRouteView();
        await fetchBooks();
      } catch (err) {
        showStatus(
          els.adminLoginError(),
          err.status === 401 ? t("loginInvalid") : err.message || t("loginInvalid"),
          "error"
        );
      }
    });

    document.getElementById("admin-back-library-btn")?.addEventListener("click", () => navigateTo("/"));
    document.getElementById("admin-go-library-btn")?.addEventListener("click", () => navigateTo("/"));
    document.getElementById("admin-logout-btn")?.addEventListener("click", () => {
      adminToken = null;
      adminFullName = "";
      renderRouteView();
    });

    document.querySelectorAll(".admin-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.getAttribute("data-tab");
        document.querySelectorAll(".admin-tab").forEach((tBtn) => {
          const active = tBtn === tab;
          tBtn.classList.toggle("is-active", active);
          tBtn.setAttribute("aria-selected", active ? "true" : "false");
        });
        document.getElementById("admin-tab-add")?.classList.toggle("hidden", target !== "add");
        document.getElementById("admin-tab-edit")?.classList.toggle("hidden", target !== "edit");
        document.getElementById("admin-tab-delete")?.classList.toggle("hidden", target !== "delete");
      });
    });

    els.adminAddForm()?.addEventListener("submit", async (evt) => {
      evt.preventDefault();
      const { t } = window.HelfrexI18n;
      const feedback = els.adminFeedback();
      const submitBtn = document.getElementById("add-submit-btn");
      const pdfInput = document.getElementById("add-pdf");
      const file = pdfInput?.files?.[0];
      if (!file) return;

      submitBtn.disabled = true;
      showStatus(feedback, t("uploadingMsg"), "info");

      try {
        const coverDataUrl = await generateFirstPageCoverDataUrl(file);
        const fd = new FormData(els.adminAddForm());
        if (coverDataUrl) {
          fd.append("cover_data", coverDataUrl);
        }

        await fetchJsonSafe(baseUrl("api/books_create.php"), {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${adminToken}`,
            "X-Admin-Token": adminToken
          },
          body: fd
        });

        els.adminAddForm().reset();
        showStatus(feedback, t("bookCreatedMsg"), "success");
        await fetchBooks();
      } catch (err) {
        if (err.status === 401) {
          handleExpiredAdminSession();
          return;
        }
        showStatus(feedback, err.message || "Upload failed", "error");
      } finally {
        submitBtn.disabled = false;
      }
    });

    document.getElementById("edit-cancel-btn")?.addEventListener("click", () => {
      els.adminEditModal()?.classList.add("hidden");
    });

    els.adminEditForm()?.addEventListener("submit", async (evt) => {
      evt.preventDefault();
      const { t } = window.HelfrexI18n;
      const feedback = els.adminFeedback();
      const submitBtn = document.getElementById("edit-submit-btn");
      const pdfInput = document.getElementById("edit-pdf");
      const file = pdfInput?.files?.[0];

      submitBtn.disabled = true;
      try {
        const fd = new FormData(els.adminEditForm());
        if (file) {
          const coverDataUrl = await generateFirstPageCoverDataUrl(file);
          if (coverDataUrl) {
            fd.append("cover_data", coverDataUrl);
          }
        }

        await fetchJsonSafe(baseUrl("api/books_update.php"), {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${adminToken}`,
            "X-Admin-Token": adminToken
          },
          body: fd
        });

        els.adminEditModal()?.classList.add("hidden");
        showStatus(feedback, t("bookUpdatedMsg"), "success");
        await fetchBooks();
      } catch (err) {
        if (err.status === 401) {
          handleExpiredAdminSession();
          return;
        }
        showStatus(feedback, err.message || "Update failed", "error");
      } finally {
        submitBtn.disabled = false;
      }
    });

    window.addEventListener("popstate", () => {
      window.__HELFREX_INITIAL_ROUTE__ = window.location.pathname;
      renderRouteView();
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    window.HelfrexI18n.applyTranslations();
    initEvents();
    renderRouteView();
    await fetchBooks();
  });
})();
