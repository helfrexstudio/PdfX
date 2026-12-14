<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error_code' => 'method_not_allowed', 'message' => 'POST required.'], 405);
}

require_admin_token();

$raw = file_get_contents('php://input');
$input = json_decode((string) $raw, true);
if (!is_array($input)) {
    $input = $_POST;
}

$id = (int) ($input['id'] ?? 0);
if ($id <= 0) {
    json_response(['ok' => false, 'error_code' => 'invalid_id', 'message' => 'Valid book ID is required.'], 400);
}

try {
    $pdo = get_pdo();
    $existingStmt = $pdo->prepare('SELECT id, pdf_path, cover_path FROM books WHERE id = :id LIMIT 1');
    $existingStmt->execute([':id' => $id]);
    $existing = $existingStmt->fetch();

    if (!$existing) {
        json_response(['ok' => false, 'error_code' => 'not_found', 'message' => 'Book not found.'], 404);
    }

    $del = $pdo->prepare('DELETE FROM books WHERE id = :id');
    $del->execute([':id' => $id]);

    safe_unlink_upload((string) $existing['pdf_path']);
    if ($existing['cover_path'] !== null) {
        safe_unlink_upload((string) $existing['cover_path']);
    }

    json_response([
        'ok' => true,
        'deleted_id' => $id,
    ]);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error_code' => 'database_error', 'message' => 'Failed to delete book record.'], 500);
}
