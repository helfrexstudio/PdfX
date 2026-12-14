(function () {
  const TRANSLATIONS = {
    az: {
      libraryTitle: "PDF Kitabxanası",
      librarySubtitle: "Dərsliklər, iş dəftərləri və dərs materialları",
      searchPlaceholder: "Kitab adına görə axtar...",
      searchBtn: "Axtar",
      filterBtn: "Filtr",
      gradeLabel: "Sinif",
      subjectLabel: "Fənn",
      typeLabel: "Növ",
      allOption: "Hamısı",
      typeTextbook: "Dərslik",
      typeWorkbook: "İş Dəftəri",
      typeOther: "Digər",
      resetFiltersBtn: "Filtrləri sıfırla",
      openPdfBtn: "PDF",
      emptyBooks: "Axtarışa və ya seçilmiş filtrlərə uyğun kitab tapılmadı.",
      loadingBooks: "Kitablar yüklənir...",
      booksLoadError: "Kitablar yüklənərkən xəta baş verdi.",
      backToMenu: "Ana menyuya qayıt",
      penOff: "Qələm: Bağlı",
      penOn: "Qələm: Açıq",
      penColor: "Rəng",
      clearBtn: "Təmizlə",
      notebookBtn: "Not Dəftəri",
      loadingPdf: "PDF yüklənir...",
      pdfLoadError: "PDF faylı açıla bilmədi. Fayl mövcud deyil və ya zədəlidir.",
      invalidPageInput: "Zəhmət olmasa düzgün səhifə nömrəsi daxil edin.",
      adminLoginTitle: "Admin Girişi",
      adminLoginSubtitle: "Yalnız səlahiyyətli idarəçi üçün RAM əsaslı sessiya",
      fullNameLabel: "Ad Soyad",
      passwordLabel: "Parol",
      loginBtn: "Daxil ol",
      loginInvalid: "Ad Soyad və ya parol yanlışdır.",
      adminPanelTitle: "Admin İdarəetmə Paneli",
      welcomeAdmin: "Xoş gəldiniz,",
      logoutBtn: "Çıxış",
      tabAdd: "Əlavə et",
      tabEdit: "Redaktə",
      tabDelete: "Sil",
      bookTitleLabel: "Kitabın adı",
      pdfFileLabel: "PDF faylı",
      replacePdfLabel: "Yeni PDF (istəyə bağlı)",
      uploadBtn: "Yüklə",
      uploadingMsg: "PDF işlənir və yüklənir...",
      bookCreatedMsg: "Kitab uğurla əlavə edildi.",
      editBookHeading: "Kitabı redaktə et",
      editBtn: "Redaktə et",
      saveChangesBtn: "Dəyişiklikləri saxla",
      cancelBtn: "Ləğv et",
      bookUpdatedMsg: "Kitab məlumatları yeniləndi.",
      deleteBtn: "Sil",
      deleteStep1Text: "Bu kitabı silmək istəyirsiniz?",
      deleteStep1Confirm: "Təsdiq et",
      deleteStep2Text: "Son xəbərdarlıq: fayl və qeyd həmişəlik silinəcək!",
      deleteStep2Confirm: "Tamamilə sil",
      bookDeletedMsg: "Kitab və əlaqəli fayllar silindi.",
      sessionExpired: "Sessiya bitdi. Yenidən daxil olun."
    },
    tr: {
      libraryTitle: "PDF Kütüphanesi",
      librarySubtitle: "Ders kitapları, çalışma defterleri ve eğitim materyalleri",
      searchPlaceholder: "Kitap adına göre ara...",
      searchBtn: "Ara",
      filterBtn: "Filtre",
      gradeLabel: "Sınıf",
      subjectLabel: "Ders",
      typeLabel: "Tür",
      allOption: "Tümü",
      typeTextbook: "Ders Kitabı",
      typeWorkbook: "İş Defteri",
      typeOther: "Diğer",
      resetFiltersBtn: "Filtreleri sıfırla",
      openPdfBtn: "PDF",
      emptyBooks: "Aramaya veya seçili filtrelere uygun kitap bulunamadı.",
      loadingBooks: "Kitaplar yükleniyor...",
      booksLoadError: "Kitaplar yüklenirken hata oluştu.",
      backToMenu: "Ana menüye dön",
      penOff: "Kalem: Kapalı",
      penOn: "Kalem: Açık",
      penColor: "Renk",
      clearBtn: "Temizle",
      notebookBtn: "Not Defteri",
      loadingPdf: "PDF yükleniyor...",
      pdfLoadError: "PDF dosyası açılamadı. Dosya bulunamadı veya bozuk.",
      invalidPageInput: "Lütfen geçerli bir sayfa numarası girin.",
      adminLoginTitle: "Admin Girişi",
      adminLoginSubtitle: "Yalnızca yetkili yönetici için RAM tabanlı oturum",
      fullNameLabel: "Ad Soyad",
      passwordLabel: "Parola",
      loginBtn: "Giriş yap",
      loginInvalid: "Ad Soyad veya parola hatalı.",
      adminPanelTitle: "Admin Yönetim Paneli",
      welcomeAdmin: "Hoş geldiniz,",
      logoutBtn: "Çıkış",
      tabAdd: "Ekle",
      tabEdit: "Düzenle",
      tabDelete: "Sil",
      bookTitleLabel: "Kitap adı",
      pdfFileLabel: "PDF dosyası",
      replacePdfLabel: "Yeni PDF (isteğe bağlı)",
      uploadBtn: "Yükle",
      uploadingMsg: "PDF işleniyor ve yükleniyor...",
      bookCreatedMsg: "Kitap başarıyla eklendi.",
      editBookHeading: "Kitabı düzenle",
      editBtn: "Düzenle",
      saveChangesBtn: "Değişiklikleri kaydet",
      cancelBtn: "İptal",
      bookUpdatedMsg: "Kitap bilgileri güncellendi.",
      deleteBtn: "Sil",
      deleteStep1Text: "Bu kitabı silmek istiyor musunuz?",
      deleteStep1Confirm: "Onayla",
      deleteStep2Text: "Son uyarı: dosya ve kayıt kalıcı olarak silinecek!",
      deleteStep2Confirm: "Kalıcı olarak sil",
      bookDeletedMsg: "Kitap ve ilgili dosyalar silindi.",
      sessionExpired: "Oturum sona erdi. Tekrar giriş yapın."
    },
    en: {
      libraryTitle: "PDF Library",
      librarySubtitle: "Textbooks, workbooks, and study materials",
      searchPlaceholder: "Search by book title...",
      searchBtn: "Search",
      filterBtn: "Filter",
      gradeLabel: "Grade",
      subjectLabel: "Subject",
      typeLabel: "Type",
      allOption: "All",
      typeTextbook: "Textbook",
      typeWorkbook: "Workbook",
      typeOther: "Other",
      resetFiltersBtn: "Reset filters",
      openPdfBtn: "PDF",
      emptyBooks: "No books match your search or selected filters.",
      loadingBooks: "Loading books...",
      booksLoadError: "Failed to load books from the server.",
      backToMenu: "Back to Menu",
      penOff: "Pen: Off",
      penOn: "Pen: On",
      penColor: "Color",
      clearBtn: "Clear",
      notebookBtn: "Notebook",
      loadingPdf: "Loading PDF...",
      pdfLoadError: "Unable to open PDF file. The file may be missing or corrupted.",
      invalidPageInput: "Please enter a valid page number.",
      adminLoginTitle: "Admin Sign In",
      adminLoginSubtitle: "RAM-only administrator session",
      fullNameLabel: "Full Name",
      passwordLabel: "Password",
      loginBtn: "Sign In",
      loginInvalid: "Invalid full name or password.",
      adminPanelTitle: "Admin Management Panel",
      welcomeAdmin: "Welcome,",
      logoutBtn: "Log Out",
      tabAdd: "Add",
      tabEdit: "Edit",
      tabDelete: "Delete",
      bookTitleLabel: "Book Title",
      pdfFileLabel: "PDF File",
      replacePdfLabel: "New PDF (optional)",
      uploadBtn: "Upload",
      uploadingMsg: "Processing and uploading PDF...",
      bookCreatedMsg: "Book added successfully.",
      editBookHeading: "Edit Book",
      editBtn: "Edit",
      saveChangesBtn: "Save Changes",
      cancelBtn: "Cancel",
      bookUpdatedMsg: "Book details updated.",
      deleteBtn: "Delete",
      deleteStep1Text: "Do you want to delete this book?",
      deleteStep1Confirm: "Confirm",
      deleteStep2Text: "Final confirmation: file and database record will be permanently deleted!",
      deleteStep2Confirm: "Delete Permanently",
      bookDeletedMsg: "Book and associated files deleted.",
      sessionExpired: "Session expired. Please sign in again."
    }
  };

  let currentLang = "az";

  function t(key) {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.az;
    return dict[key] || TRANSLATIONS.az[key] || key;
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) {
        el.textContent = t(key);
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) {
        el.setAttribute("placeholder", t(key));
      }
    });

    const codeEl = document.getElementById("lang-current-code");
    if (codeEl) {
      codeEl.textContent = currentLang.toUpperCase();
    }

    document.querySelectorAll(".lang-option").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === currentLang);
    });
  }

  function setLanguage(lang) {
    if (!TRANSLATIONS[lang]) return;
    currentLang = lang;
    applyTranslations();
    document.dispatchEvent(new CustomEvent("helfrex:langchange", { detail: { lang } }));
  }

  function getLanguage() {
    return currentLang;
  }

  window.HelfrexI18n = {
    t,
    setLanguage,
    getLanguage,
    applyTranslations
  };
})();
