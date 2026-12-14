<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error_code' => 'method_not_allowed', 'message' => 'POST required.'], 405);
}

require_admin_token();

$id = (int) ($_POST['id'] ?? 0);
$title = trim((string) ($_POST['title'] ?? ''));
$grade = (int) ($_POST['grade'] ?? 0);
$subject = trim((string) ($_POST['subject'] ?? ''));
$bookType = trim((string) ($_POST['book_type'] ?? ''));
$coverData = (string) ($_POST['cover_data'] ?? '');

if ($id <= 0) {
    json_response(['ok' => false, 'error_code' => 'invalid_id', 'message' => 'Valid book ID is required.'], 400);
}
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

try {
    $pdo = get_pdo();
    $existingStmt = $pdo->prepare('SELECT id, pdf_path, cover_path FROM books WHERE id = :id LIMIT 1');
    $existingStmt->execute([':id' => $id]);
    $existing = $existingStmt->fetch();

    if (!$existing) {
        json_response(['ok' => false, 'error_code' => 'not_found', 'message' => 'Book not found.'], 404);
    }

    $newPdfRelative = (string) $existing['pdf_path'];
    $newCoverRelative = $existing['cover_path'] !== null ? (string) $existing['cover_path'] : null;
    $replacedPdf = false;
    $replacedCover = false;

    if (isset($_FILES['pdf_file']) && is_array($_FILES['pdf_file']) && ($_FILES['pdf_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if ((int) $_FILES['pdf_file']['error'] !== UPLOAD_ERR_OK) {
            json_response(['ok' => false, 'error_code' => 'upload_failed', 'message' => 'PDF upload failed.'], 400);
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
            json_response(['ok' => false, 'error_code' => 'upload_failed', 'message' => 'Failed to save replacement PDF.'], 500);
        }
        $newPdfRelative = 'uploads/pdfs/' . $pdfName;
        $replacedPdf = true;

        $savedCover = save_cover_from_base64($coverData, 'cover');
        if ($savedCover !== null) {
            $newCoverRelative = $savedCover;
            $replacedCover = true;
        }
    }

    $update = $pdo->prepare(
        'UPDATE books
         SET title = :title, grade = :grade, subject = :subject, book_type = :book_type,
             pdf_path = :pdf_path, cover_path = :cover_path
         WHERE id = :id'
    );
    $update->execute([
        ':title' => $title,
        ':grade' => $grade,
        ':subject' => $subject,
        ':book_type' => $bookType,
        ':pdf_path' => $newPdfRelative,
        ':cover_path' => $newCoverRelative,
        ':id' => $id,
    ]);

    if ($replacedPdf) {
        safe_unlink_upload((string) $existing['pdf_path']);
    }
    if ($replacedCover && $existing['cover_path'] !== null) {
        safe_unlink_upload((string) $existing['cover_path']);
    }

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
    ]);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error_code' => 'database_error', 'message' => 'Failed to update book record.'], 500);
}
