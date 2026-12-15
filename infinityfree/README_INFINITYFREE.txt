Helfrex PDF Kütüphanesi — InfinityFree Kurulum Rehberi
=====================================================

1. InfinityFree Panel -> MySQL Databases bölümünden yeni bir veritabanı oluşturun.
2. `config.php` dosyasını açın ve MySQL bilgilerinizi (DB_HOST, DB_NAME, DB_USER, DB_PASS) girin.
   (MySQL tablosu ilk bağlantıda PHP tarafından otomatik oluşturulur; ayrı SQL yüklemeniz gerekmez.)
3. Bu klasörün içindeki tüm dosya ve klasörleri (`index.php`, `config.php`, `.htaccess`, `adminpdf/`, `adminpdf.php`, `api/`, `assets/`, `storage/`, `uploads/`) InfinityFree'deki `htdocs/` dizinine yükleyin. (Şifrenizin üzerine yazılmaması için `config.php` yerine isterseniz sunucuda `config.local.php` içinde `DB_PASS` tanımlayabilirsiniz.)

Klasör Yapısı:
- `uploads/pdfs/` ve `uploads/covers/`: Yüklenen PDF ve kapak resimleri burada saklanır (tarayıcı erişimine açık, PHP çalıştırma kapalı).
- `storage/`: Sunucu iç güvenlik anahtarı burada tutulur (web erişimine tamamen kapalıdır).

Admin Paneli Adresi:
https://siteniz.epizy.com/adminpdf

Admin Giriş Bilgileri:
- Ad Soyad: Mustafa Əliyev
- Parol: 123Helfrex_Studio123
