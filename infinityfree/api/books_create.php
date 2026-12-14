<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error_code' => 'method_not_allowed', 'message' => 'POST required.'], 405);
}

require_admin_token();

if (empty($_POST) && empty($_FILES) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    json_response([
        'ok' => false,
        'error_code' => 'payload_too_large',
        'message' => 'Yüklənən PDF faylı serverin maksimum ölçü limitini aşır (InfinityFree ~10 MB).',
    ], 413);
}

$title = trim((string) ($_POST['title'] ?? ''));
$grade = (int) ($_POST['grade'] ?? 0);
$subject = trim((string) ($_POST['subject'] ?? ''));
$bookType = trim((string) ($_POST['book_type'] ?? ''));
$coverData = (string) ($_POST['cover_data'] ?? '');

if ($title === '' || str_length_utf8($title) > 255) {
    json_response(['ok' => false, 'error_code' => 'invalid_title', 'message' => 'Book title is required.'], 400);
}
if (!in_array($grade, ALLOWED_GRADES, true)) {
    json_response(['ok' => false, 'error_code' => 'invalid_grade', 'message' => 'Grade must be between 7 and 11.'], 400);
}
if (!in_array($subject, ALLOWED_SUBJECTS, true)) {
    json_response(['ok' => false, 'error_code' => 'invalid_subject', 'message' => 'Invalid subject selected.'], 400);
}
if (!in_array($bookType, ALLOWED_TYPES, true)) {
    json_response(['ok' => false, 'error_code' => 'invalid_type', 'message' => 'Invalid book type selected.'], 400);
}

if (!isset($_FILES['pdf_file']) || !is_array($_FILES['pdf_file']) || ($_FILES['pdf_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    json_response(['ok' => false, 'error_code' => 'missing_pdf', 'message' => 'A valid PDF file is required.'], 400);
}

$pdfFile = $_FILES['pdf_file'];
if ((int) ($pdfFile['size'] ?? 0) <= 0 || (int) $pdfFile['size'] > MAX_PDF_BYTES) {
    json_response(['ok' => false, 'error_code' => 'pdf_size_error', 'message' => 'PDF size exceeds 50 MB limit.'], 400);
}
if (!is_valid_pdf_file((string) $pdfFile['tmp_name'])) {
    json_response(['ok' => false, 'error_code' => 'invalid_pdf', 'message' => 'Uploaded file is not a valid PDF.'], 400);
}

ensure_directories();
$pdfName = 'book_' . bin2hex(random_bytes(8)) . '.pdf';
$pdfDest = UPLOAD_PDF_DIR . '/' . $pdfName;
if (!move_uploaded_file((string) $pdfFile['tmp_name'], $pdfDest)) {
    json_response(['ok' => false, 'error_code' => 'upload_failed', 'message' => 'Failed to save PDF file.'], 500);
}
$pdfRelative = 'uploads/pdfs/' . $pdfName;

$coverRelative = save_cover_from_base64($coverData, 'cover');

try {
    $pdo = get_pdo();
    $stmt = $pdo->prepare(
        'INSERT INTO books (title, grade, subject, book_type, pdf_path, cover_path)
         VALUES (:title, :grade, :subject, :book_type, :pdf_path, :cover_path)'
    );
    $stmt->execute([
        ':title' => $title,
        ':grade' => $grade,
        ':subject' => $subject,
        ':book_type' => $bookType,
        ':pdf_path' => $pdfRelative,
        ':cover_path' => $coverRelative,
    ]);

    $id = (int) $pdo->lastInsertId();
    $fetch = $pdo->prepare('SELECT id, title, grade, subject, book_type, pdf_path, cover_path, created_at, updated_at FROM books WHERE id = :id');
    $fetch->execute([':id' => $id]);
    $row = $fetch->fetch();

    json_response([
        'ok' => true,
        'book' => [
            'id' => (int) $row['id'],
            'title' => (string) $row['title'],
            'grade' => (int) $row['grade'],
            'subject' => (string) $row['subject'],
            'book_type' => (string) $row['book_type'],
            'pdf_path' => (string) $row['pdf_path'],
            'cover_path' => $row['cover_path'] !== null ? (string) $row['cover_path'] : null,
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ],
    ], 201);
} catch (Throwable $e) {
    safe_unlink_upload($pdfRelative);
    safe_unlink_upload($coverRelative);
    json_response(['ok' => false, 'error_code' => 'database_error', 'message' => 'Failed to save book record.'], 500);
}
