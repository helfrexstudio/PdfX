<?php
declare(strict_types=1);

/**
 * Helfrex PDF & Ses Kütüphanesi - InfinityFree Yapılandırma Dosyası
 * InfinityFree VistaPanel -> MySQL Databases bölümündeki bilgileri aşağıya girin.
 */

define('DB_HOST', getenv('HELFREX_DB_HOST') ?: 'sqlXXX.infinityfree.com');
define('DB_NAME', getenv('HELFREX_DB_NAME') ?: 'if0_XXXXXXXX_helfrex');
define('DB_USER', getenv('HELFREX_DB_USER') ?: 'if0_XXXXXXXX');
define('DB_PASS', getenv('HELFREX_DB_PASS') ?: 'YOUR_MYSQL_PASSWORD');
define('DB_CHARSET', 'utf8mb4');

define('ADMIN_FULL_NAME', 'Mustafa Əliyev');
define('ADMIN_PASSWORD_SALT', 'helfrex_salt_v1');
define('ADMIN_PASSWORD_HASH', 'da3065d1f5423097506835897b0bc5dcd261f5a5d7d4b87e1269311e9aed0915');

define('ROOT_DIR', __DIR__);
define('UPLOAD_PDF_DIR', ROOT_DIR . '/uploads/pdfs');
define('UPLOAD_COVER_DIR', ROOT_DIR . '/uploads/covers');
define('STORAGE_DIR', ROOT_DIR . '/storage');
define('MAX_PDF_BYTES', 50 * 1024 * 1024); // 50 MB
define('MAX_COVER_BYTES', 5 * 1024 * 1024); // 5 MB

const ALLOWED_GRADES = [7, 8, 9, 10, 11];
const ALLOWED_SUBJECTS = [
    'Azərbaycan dili',
    'Ədəbiyyat',
    'Riyaziyyat',
    'Fizika',
    'Kimya',
    'Biologiya',
    'Azərbaycan tarixi',
    'Ümumi tarix',
    'Coğrafiya',
    'İnformatika',
    'İngilis dili',
    'Rus dili',
];
const ALLOWED_TYPES = ['Dərslik', 'İş Dəftəri', 'Digər'];

function ensure_directories(): void
{
    foreach ([UPLOAD_PDF_DIR, UPLOAD_COVER_DIR, STORAGE_DIR] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function get_pdo(): PDO
{
    static $schemaEnsured = false;

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);

    if (!$schemaEnsured) {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS `books` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `title` VARCHAR(255) NOT NULL,
                `grade` TINYINT UNSIGNED NOT NULL,
                `subject` VARCHAR(100) NOT NULL,
                `book_type` VARCHAR(50) NOT NULL,
                `pdf_path` VARCHAR(500) NOT NULL,
                `cover_path` VARCHAR(500) DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                INDEX `idx_books_filter` (`grade`, `subject`, `book_type`),
                INDEX `idx_books_title` (`title`(100)),
                INDEX `idx_books_created` (`created_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        );
        $schemaEnsured = true;
    }

    return $pdo;
}

function json_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function get_token_secret(): string
{
    $envSecret = getenv('HELFREX_TOKEN_SECRET');
    if (is_string($envSecret) && strlen($envSecret) >= 32) {
        return $envSecret;
    }

    ensure_directories();
    $secretFile = STORAGE_DIR . '/.token_secret';
    if (is_file($secretFile)) {
        $stored = trim((string) @file_get_contents($secretFile));
        if (strlen($stored) >= 32) {
            return $stored;
        }
    }

    $generated = bin2hex(random_bytes(32));
    @file_put_contents($secretFile, $generated, LOCK_EX);
    return $generated;
}

function base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string
{
    $remainder = strlen($data) % 4;
    if ($remainder > 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    return $decoded === false ? '' : $decoded;
}

function create_admin_token(string $fullName, int $ttlSeconds = 28800): string
{
    $payload = json_encode([
        'sub' => $fullName,
        'iat' => time(),
        'exp' => time() + $ttlSeconds,
        'jti' => bin2hex(random_bytes(8)),
    ], JSON_UNESCAPED_UNICODE);

    $encodedPayload = base64url_encode((string) $payload);
    $signature = hash_hmac('sha256', $encodedPayload, get_token_secret(), true);
    return $encodedPayload . '.' . base64url_encode($signature);
}

function extract_bearer_token(): string
{
    $headers = [];
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            $headers[strtolower((string) $k)] = (string) $v;
        }
    }

    $auth = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? ($headers['authorization'] ?? '');

    if (preg_match('/^Bearer\s+(.+)$/i', trim((string) $auth), $m)) {
        return trim($m[1]);
    }

    $fallback = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ($headers['x-admin-token'] ?? '');
    return trim((string) $fallback);
}

function require_admin_token(): array
{
    $token = extract_bearer_token();
    if ($token === '' || substr_count($token, '.') !== 1) {
        json_response([
            'ok' => false,
            'error_code' => 'unauthorized',
            'message' => 'Admin session expired or missing.',
        ], 401);
    }

    [$encodedPayload, $encodedSig] = explode('.', $token, 2);
    $expectedSig = base64url_encode(hash_hmac('sha256', $encodedPayload, get_token_secret(), true));
    if (!hash_equals($expectedSig, $encodedSig)) {
        json_response([
            'ok' => false,
            'error_code' => 'unauthorized',
            'message' => 'Invalid admin token.',
        ], 401);
    }

    $payloadJson = base64url_decode($encodedPayload);
    $payload = json_decode($payloadJson, true);
    if (!is_array($payload) || ($payload['sub'] ?? '') !== ADMIN_FULL_NAME || (int) ($payload['exp'] ?? 0) < time()) {
        json_response([
            'ok' => false,
            'error_code' => 'unauthorized',
            'message' => 'Admin token expired.',
        ], 401);
    }

    return $payload;
}

function is_valid_pdf_file(string $tmpPath): bool
{
    if (!is_uploaded_file($tmpPath) || !is_readable($tmpPath)) {
        return false;
    }

    $handle = @fopen($tmpPath, 'rb');
    if (!$handle) {
        return false;
    }
    $header = fread($handle, 5);
    fclose($handle);
    if ($header !== '%PDF-') {
        return false;
    }

    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo) {
            $mime = finfo_file($finfo, $tmpPath);
            finfo_close($finfo);
            if ($mime !== false && !in_array($mime, ['application/pdf', 'application/x-pdf', 'application/octet-stream'], true)) {
                return false;
            }
        }
    }

    return true;
}

function sanitize_audio_url(?string $raw): ?string
{
    $trimmed = trim((string) $raw);
    if ($trimmed === '') {
        return null;
    }
    if (!filter_var($trimmed, FILTER_VALIDATE_URL)) {
        return null;
    }
    $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));
    if (!in_array($scheme, ['http', 'https'], true)) {
        return null;
    }
    return $trimmed;
}

function save_cover_from_base64(?string $dataUrl, string $prefix): ?string
{
    $raw = trim((string) $dataUrl);
    if ($raw === '') {
        return null;
    }
    if (!preg_match('/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i', $raw, $m)) {
        return null;
    }
    $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
    $binary = base64_decode($m[2], true);
    if ($binary === false || strlen($binary) === 0 || strlen($binary) > MAX_COVER_BYTES) {
        return null;
    }
    if (@getimagesizefromstring($binary) === false) {
        return null;
    }

    ensure_directories();
    $fileName = $prefix . '_' . bin2hex(random_bytes(8)) . '.' . $ext;
    $destPath = UPLOAD_COVER_DIR . '/' . $fileName;
    if (@file_put_contents($destPath, $binary) === false) {
        return null;
    }
    return 'uploads/covers/' . $fileName;
}

function safe_unlink_upload(?string $relativePath): void
{
    $path = trim((string) $relativePath);
    if ($path === '') {
        return;
    }
    $normalized = ltrim(str_replace('\\', '/', $path), '/');
    if (strpos($normalized, 'uploads/') !== 0) {
        return;
    }
    $baseUploads = realpath(ROOT_DIR . '/uploads');
    $target = realpath(ROOT_DIR . '/' . $normalized);
    if ($baseUploads !== false && $target !== false && strpos($target, $baseUploads . DIRECTORY_SEPARATOR) === 0 && is_file($target)) {
        @unlink($target);
    }
}
