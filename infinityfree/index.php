<?php
declare(strict_types=1);

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if (defined('HELFREX_BASE_PATH')) {
    $scriptDir = HELFREX_BASE_PATH;
} else {
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php')), '/');
    if ($scriptDir === '.' || $scriptDir === '/') {
        $scriptDir = '';
    }
}
$relativePath = $scriptDir !== '' && strpos($requestPath, $scriptDir) === 0
    ? substr($requestPath, strlen($scriptDir))
    : $requestPath;
$isAdminRoute = (defined('HELFREX_FORCE_ADMIN') && HELFREX_FORCE_ADMIN === true)
    || isset($_GET['adminpdf'])
    || (bool) preg_match('#^/adminpdf(?:\.php)?/?$#', $relativePath ?: '/');
$cssVer = @filemtime(__DIR__ . '/assets/css/style.css') ?: '20261214';
$i18nVer = @filemtime(__DIR__ . '/assets/js/i18n.js') ?: '20261214';
$viewerVer = @filemtime(__DIR__ . '/assets/js/pdf_viewer.js') ?: '20261214';
$appVer = @filemtime(__DIR__ . '/assets/js/app.js') ?: '20261214';
?>
<!DOCTYPE html>
<html lang="az">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Helfrex — PDF Library</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="<?= htmlspecialchars($scriptDir, ENT_QUOTES, 'UTF-8') ?>/assets/css/style.css?v=<?= $cssVer ?>" />
  <script>
    window.__HELFREX_BASE__ = <?= json_encode($scriptDir, JSON_UNESCAPED_SLASHES) ?>;
    window.__HELFREX_INITIAL_ROUTE__ = <?= $isAdminRoute ? '"/adminpdf"' : '"/"' ?>;
  </script>
</head>
<body>
  <!-- Fixed Top-Left Brand Lockup -->
  <a href="<?= htmlspecialchars($scriptDir !== '' ? $scriptDir . '/' : '/', ENT_QUOTES, 'UTF-8') ?>" id="brand-lockup" class="brand-lockup" aria-label="Helfrex Home">
    <span class="brand-wordmark">Helfrex</span>
    <span class="brand-verified-badge" title="Verified" aria-label="Verified">
      <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="9" fill="#10B981" />
        <path d="M6.2 10.3L8.8 12.9L14.1 7.6" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </a>

  <!-- Fixed Bottom-Left Language Switcher -->
  <div id="lang-switcher-wrap" class="lang-switcher-wrap">
    <div id="lang-menu" class="lang-menu hidden" role="menu" aria-label="Language options">
      <button type="button" class="lang-option" data-lang="az" role="menuitem">AZ · Azərbaycan</button>
      <button type="button" class="lang-option" data-lang="tr" role="menuitem">TR · Türkçe</button>
      <button type="button" class="lang-option" data-lang="en" role="menuitem">EN · English</button>
    </div>
    <button type="button" id="lang-toggle-btn" class="lang-toggle-btn" aria-expanded="false" aria-controls="lang-menu">
      <span class="lang-globe" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      </span>
      <span id="lang-current-code">AZ</span>
    </button>
  </div>

  <!-- Main Library View -->
  <main id="library-view" class="app-shell">
    <section class="library-header">
      <h1 class="page-title" data-i18n="libraryTitle">PDF Kitabxanası</h1>
      <p class="page-subtitle" data-i18n="librarySubtitle">Dərsliklər, iş dəftərləri və dərs materialları</p>
    </section>

    <section class="search-filter-bar" aria-label="Search and filter">
      <div class="search-row">
        <div class="search-input-wrap">
          <input type="text" id="search-input" class="input-control" autocomplete="off" data-i18n-placeholder="searchPlaceholder" placeholder="Kitab adına görə axtar..." />
        </div>
        <button type="button" id="search-btn" class="btn btn-primary" data-i18n="searchBtn">Axtar</button>
        <button type="button" id="filter-toggle-btn" class="btn btn-secondary" aria-expanded="false" aria-controls="filter-panel">
          <span data-i18n="filterBtn">Filtr</span>
        </button>
      </div>

      <div id="filter-panel" class="filter-panel hidden">
        <div class="filter-grid">
          <div class="filter-field">
            <label for="filter-grade" data-i18n="gradeLabel">Sinif</label>
            <select id="filter-grade" class="input-control">
              <option value="all" data-i18n="allOption">Hamısı</option>
              <option value="7">7</option>
              <option value="8">8</option>
              <option value="9">9</option>
              <option value="10">10</option>
              <option value="11">11</option>
            </select>
          </div>

          <div class="filter-field">
            <label for="filter-subject" data-i18n="subjectLabel">Fənn</label>
            <select id="filter-subject" class="input-control">
              <option value="all" data-i18n="allOption">Hamısı</option>
              <option value="Azərbaycan dili">Azərbaycan dili</option>
              <option value="Ədəbiyyat">Ədəbiyyat</option>
              <option value="Riyaziyyat">Riyaziyyat</option>
              <option value="Fizika">Fizika</option>
              <option value="Kimya">Kimya</option>
              <option value="Biologiya">Biologiya</option>
              <option value="Azərbaycan tarixi">Azərbaycan tarixi</option>
              <option value="Ümumi tarix">Ümumi tarix</option>
              <option value="Coğrafiya">Coğrafiya</option>
              <option value="İnformatika">İnformatika</option>
              <option value="İngilis dili">İngilis dili</option>
              <option value="Rus dili">Rus dili</option>
            </select>
          </div>

          <div class="filter-field">
            <label for="filter-type" data-i18n="typeLabel">Növ</label>
            <select id="filter-type" class="input-control">
              <option value="all" data-i18n="allOption">Hamısı</option>
              <option value="Dərslik" data-i18n="typeTextbook">Dərslik</option>
              <option value="İş Dəftəri" data-i18n="typeWorkbook">İş Dəftəri</option>
              <option value="Digər" data-i18n="typeOther">Digər</option>
            </select>
          </div>

          <div class="filter-actions">
            <button type="button" id="filter-reset-btn" class="btn btn-ghost" data-i18n="resetFiltersBtn">Filtrləri sıfırla</button>
          </div>
        </div>
      </div>
    </section>

    <div id="library-status" class="status-message hidden" role="status"></div>
    <section id="books-grid" class="books-grid" aria-live="polite"></section>
  </main>

  <!-- PDF Reader + Pen + Split Yellowed Notebook View -->
  <section id="reader-view" class="reader-view hidden" aria-label="PDF Reader">
    <header class="reader-toolbar">
      <div class="reader-toolbar-left">
        <button type="button" id="reader-back-btn" class="btn btn-secondary" data-i18n="backToMenu">Ana menyuya qayıt</button>
        <h2 id="reader-book-title" class="reader-book-title"></h2>
      </div>

      <!-- Inline < [1] / 5 > Page Navigation -->
      <div class="reader-toolbar-center">
        <div class="reader-page-nav">
          <button type="button" id="reader-prev-btn" class="btn-icon-nav" aria-label="Previous page">&lt;</button>
          <form id="reader-jump-form" class="reader-inline-page-form">
            <input type="number" id="reader-page-input" class="reader-inline-page-input" min="1" value="1" aria-label="Page number" />
            <span id="reader-page-total" class="reader-page-total">/ 0</span>
          </form>
          <button type="button" id="reader-next-btn" class="btn-icon-nav" aria-label="Next page">&gt;</button>
        </div>
      </div>

      <div class="reader-toolbar-right">
        <button type="button" id="pen-toggle-btn" class="btn btn-secondary" aria-pressed="false" data-i18n="penOff">Qələm: Bağlı</button>
        <label class="tool-label" title="Color">
          <span class="sr-only" data-i18n="penColor">Rəng</span>
          <input type="color" id="pen-color-input" class="pen-color-input" value="#1e293b" />
        </label>
        <label class="tool-range-wrap">
          <span id="pen-width-label" class="tool-range-text">3px</span>
          <input type="range" id="pen-width-input" min="1" max="16" value="3" />
        </label>
        <button type="button" id="clear-all-btn" class="btn btn-danger-outline" data-i18n="clearBtn">Təmizlə</button>
        <button type="button" id="notebook-toggle-btn" class="btn btn-primary" aria-pressed="false" data-i18n="notebookBtn">Not Dəftəri</button>
      </div>
    </header>

    <div id="reader-error-banner" class="reader-error-banner hidden" role="alert"></div>

    <div id="reader-workspace" class="reader-workspace">
      <div class="reader-stage-wrap">
        <div id="reader-stage" class="reader-stage">
          <div id="reader-loading" class="reader-loading hidden" data-i18n="loadingPdf">PDF yüklənir...</div>
          <div id="pdf-canvas-stack" class="pdf-canvas-stack">
            <canvas id="pdf-render-canvas"></canvas>
            <canvas id="pdf-draw-canvas"></canvas>
          </div>
        </div>
        <div id="pdf-zoom-hud" class="pdf-zoom-hud hidden" aria-label="PDF Zoom">
          <button type="button" id="pdf-zoom-out-btn" class="pdf-zoom-btn" aria-label="Zoom out PDF">-</button>
          <button type="button" id="pdf-zoom-reset-btn" class="pdf-zoom-label">100%</button>
          <button type="button" id="pdf-zoom-in-btn" class="pdf-zoom-btn" aria-label="Zoom in PDF">+</button>
        </div>
      </div>

      <aside id="notebook-panel" class="notebook-panel hidden" aria-label="Notebook">
        <div id="notebook-paper-stack" class="notebook-paper-stack">
          <canvas id="notebook-draw-canvas"></canvas>
        </div>
      </aside>
    </div>
  </section>

  <!-- Admin View (/adminpdf) -->
  <main id="admin-view" class="app-shell hidden">
    <!-- Admin Login -->
    <section id="admin-login-view" class="admin-login-card">
      <h1 class="page-title" data-i18n="adminLoginTitle">Admin Girişi</h1>
      <p class="page-subtitle" data-i18n="adminLoginSubtitle">Yalnız səlahiyyətli idarəçi üçün RAM əsaslı sessiya</p>

      <form id="admin-login-form" class="admin-form">
        <div class="form-field">
          <label for="admin-fullname-input" data-i18n="fullNameLabel">Ad Soyad</label>
          <input type="text" id="admin-fullname-input" class="input-control" required autocomplete="off" />
        </div>
        <div class="form-field">
          <label for="admin-password-input" data-i18n="passwordLabel">Parol</label>
          <input type="password" id="admin-password-input" class="input-control" required autocomplete="off" />
        </div>
        <div id="admin-login-error" class="status-message status-error hidden" role="alert"></div>
        <div class="form-actions">
          <button type="submit" id="admin-login-submit" class="btn btn-primary" data-i18n="loginBtn">Daxil ol</button>
          <button type="button" id="admin-back-library-btn" class="btn btn-ghost" data-i18n="backToMenu">Ana menyuya qayıt</button>
        </div>
      </form>
    </section>

    <!-- Admin Dashboard -->
    <section id="admin-dashboard-view" class="admin-dashboard hidden">
      <div class="admin-header">
        <div>
          <h1 class="page-title" data-i18n="adminPanelTitle">Admin İdarəetmə Paneli</h1>
          <p id="admin-welcome-text" class="page-subtitle"></p>
        </div>
        <div class="admin-header-actions">
          <button type="button" id="admin-go-library-btn" class="btn btn-secondary" data-i18n="backToMenu">Ana menyuya qayıt</button>
          <button type="button" id="admin-logout-btn" class="btn btn-danger-outline" data-i18n="logoutBtn">Çıxış</button>
        </div>
      </div>

      <div class="admin-tabs" role="tablist">
        <button type="button" class="admin-tab is-active" data-tab="add" role="tab" aria-selected="true" data-i18n="tabAdd">Əlavə et</button>
        <button type="button" class="admin-tab" data-tab="edit" role="tab" aria-selected="false" data-i18n="tabEdit">Redaktə</button>
        <button type="button" class="admin-tab" data-tab="delete" role="tab" aria-selected="false" data-i18n="tabDelete">Sil</button>
      </div>

      <div id="admin-feedback" class="status-message hidden" role="status"></div>

      <!-- Tab 1: Add Book -->
      <section id="admin-tab-add" class="admin-tab-panel">
        <form id="admin-add-form" class="admin-form-card">
          <div class="form-grid-2">
            <div class="form-field">
              <label for="add-title" data-i18n="bookTitleLabel">Kitabın adı</label>
              <input type="text" id="add-title" name="title" class="input-control" required />
            </div>

            <div class="form-field">
              <label for="add-grade" data-i18n="gradeLabel">Sinif</label>
              <select id="add-grade" name="grade" class="input-control" required>
                <option value="7">7</option>
                <option value="8">8</option>
                <option value="9">9</option>
                <option value="10">10</option>
                <option value="11">11</option>
              </select>
            </div>

            <div class="form-field">
              <label for="add-subject" data-i18n="subjectLabel">Fənn</label>
              <select id="add-subject" name="subject" class="input-control" required>
                <option value="Azərbaycan dili">Azərbaycan dili</option>
                <option value="Ədəbiyyat">Ədəbiyyat</option>
                <option value="Riyaziyyat">Riyaziyyat</option>
                <option value="Fizika">Fizika</option>
                <option value="Kimya">Kimya</option>
                <option value="Biologiya">Biologiya</option>
                <option value="Azərbaycan tarixi">Azərbaycan tarixi</option>
                <option value="Ümumi tarix">Ümumi tarix</option>
                <option value="Coğrafiya">Coğrafiya</option>
                <option value="İnformatika">İnformatika</option>
                <option value="İngilis dili">İngilis dili</option>
                <option value="Rus dili">Rus dili</option>
              </select>
            </div>

            <div class="form-field">
              <label for="add-type" data-i18n="typeLabel">Növ</label>
              <select id="add-type" name="book_type" class="input-control" required>
                <option value="Dərslik" data-i18n="typeTextbook">Dərslik</option>
                <option value="İş Dəftəri" data-i18n="typeWorkbook">İş Dəftəri</option>
                <option value="Digər" data-i18n="typeOther">Digər</option>
              </select>
            </div>

            <div class="form-field">
              <label for="add-pdf" data-i18n="pdfFileLabel">PDF faylı</label>
              <input type="file" id="add-pdf" name="pdf_file" class="input-control" accept="application/pdf,.pdf" required />
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" id="add-submit-btn" class="btn btn-primary" data-i18n="uploadBtn">Yüklə</button>
          </div>
        </form>
      </section>

      <!-- Tab 2: Edit Book -->
      <section id="admin-tab-edit" class="admin-tab-panel hidden">
        <div id="admin-edit-modal" class="admin-form-card hidden">
          <h3 id="edit-form-heading" class="section-heading" data-i18n="editBookHeading">Kitabı redaktə et</h3>
          <form id="admin-edit-form">
            <input type="hidden" id="edit-id" name="id" />
            <div class="form-grid-2">
              <div class="form-field">
                <label for="edit-title" data-i18n="bookTitleLabel">Kitabın adı</label>
                <input type="text" id="edit-title" name="title" class="input-control" required />
              </div>

              <div class="form-field">
                <label for="edit-grade" data-i18n="gradeLabel">Sinif</label>
                <select id="edit-grade" name="grade" class="input-control" required>
                  <option value="7">7</option>
                  <option value="8">8</option>
                  <option value="9">9</option>
                  <option value="10">10</option>
                  <option value="11">11</option>
                </select>
              </div>

              <div class="form-field">
                <label for="edit-subject" data-i18n="subjectLabel">Fənn</label>
                <select id="edit-subject" name="subject" class="input-control" required>
                  <option value="Azərbaycan dili">Azərbaycan dili</option>
                  <option value="Ədəbiyyat">Ədəbiyyat</option>
                  <option value="Riyaziyyat">Riyaziyyat</option>
                  <option value="Fizika">Fizika</option>
                  <option value="Kimya">Kimya</option>
                  <option value="Biologiya">Biologiya</option>
                  <option value="Azərbaycan tarixi">Azərbaycan tarixi</option>
                  <option value="Ümumi tarix">Ümumi tarix</option>
                  <option value="Coğrafiya">Coğrafiya</option>
                  <option value="İnformatika">İnformatika</option>
                  <option value="İngilis dili">İngilis dili</option>
                  <option value="Rus dili">Rus dili</option>
                </select>
              </div>

              <div class="form-field">
                <label for="edit-type" data-i18n="typeLabel">Növ</label>
                <select id="edit-type" name="book_type" class="input-control" required>
                  <option value="Dərslik" data-i18n="typeTextbook">Dərslik</option>
                  <option value="İş Dəftəri" data-i18n="typeWorkbook">İş Dəftəri</option>
                  <option value="Digər" data-i18n="typeOther">Digər</option>
                </select>
              </div>

              <div class="form-field">
                <label for="edit-pdf" data-i18n="replacePdfLabel">Yeni PDF (istəyə bağlı)</label>
                <input type="file" id="edit-pdf" name="pdf_file" class="input-control" accept="application/pdf,.pdf" />
              </div>
            </div>

            <div class="form-actions">
              <button type="submit" id="edit-submit-btn" class="btn btn-primary" data-i18n="saveChangesBtn">Dəyişiklikləri saxla</button>
              <button type="button" id="edit-cancel-btn" class="btn btn-ghost" data-i18n="cancelBtn">Ləğv et</button>
            </div>
          </form>
        </div>

        <div id="admin-edit-grid" class="books-grid"></div>
      </section>

      <!-- Tab 3: Delete Book -->
      <section id="admin-tab-delete" class="admin-tab-panel hidden">
        <div id="admin-delete-grid" class="books-grid"></div>
      </section>
    </section>
  </main>

  <!-- PDF.js CDN -->
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <script>
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
  </script>
  <script src="<?= htmlspecialchars($scriptDir, ENT_QUOTES, 'UTF-8') ?>/assets/js/i18n.js?v=<?= $i18nVer ?>"></script>
  <script src="<?= htmlspecialchars($scriptDir, ENT_QUOTES, 'UTF-8') ?>/assets/js/pdf_viewer.js?v=<?= $viewerVer ?>"></script>
  <script src="<?= htmlspecialchars($scriptDir, ENT_QUOTES, 'UTF-8') ?>/assets/js/app.js?v=<?= $appVer ?>"></script>
</body>
</html>
