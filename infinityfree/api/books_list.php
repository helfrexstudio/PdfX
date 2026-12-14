<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(['ok' => false, 'error_code' => 'method_not_allowed', 'message' => 'GET required.'], 405);
}

$q = trim((string) ($_GET['q'] ?? ''));
$gradeRaw = trim((string) ($_GET['grade'] ?? ''));
$subject = trim((string) ($_GET['subject'] ?? ''));
$bookType = trim((string) ($_GET['book_type'] ?? ''));

$where = [];
$params = [];

if ($q !== '') {
    $where[] = 'title LIKE :q';
    $params[':q'] = '%' . $q . '%';
}

if ($gradeRaw !== '' && $gradeRaw !== 'all') {
    $grade = (int) $gradeRaw;
    if (in_array($grade, ALLOWED_GRADES, true)) {
        $where[] = 'grade = :grade';
        $params[':grade'] = $grade;
    }
}

if ($subject !== '' && $subject !== 'all' && in_array($subject, ALLOWED_SUBJECTS, true)) {
    $where[] = 'subject = :subject';
    $params[':subject'] = $subject;
}

if ($bookType !== '' && $bookType !== 'all' && in_array($bookType, ALLOWED_TYPES, true)) {
    $where[] = 'book_type = :book_type';
    $params[':book_type'] = $bookType;
}

$sql = 'SELECT id, title, grade, subject, book_type, pdf_path, cover_path, created_at, updated_at FROM books';
if (count($where) > 0) {
    $sql .= ' WHERE ' . implode(' AND ', $where);
}
$sql .= ' ORDER BY created_at DESC, id DESC';

try {
    $pdo = get_pdo();
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $books = array_map(static function (array $row): array {
        return [
            'id' => (int) $row['id'],
            'title' => (string) $row['title'],
            'grade' => (int) $row['grade'],
            'subject' => (string) $row['subject'],
            'book_type' => (string) $row['book_type'],
            'pdf_path' => (string) $row['pdf_path'],
            'cover_path' => $row['cover_path'] !== null ? (string) $row['cover_path'] : null,
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
    }, $rows);

    json_response(['ok' => true, 'books' => $books]);
} catch (Throwable $e) {
    json_response([
        'ok' => false,
        'error_code' => 'database_error',
        'message' => 'Veritabanı xətası: ' . $e->getMessage(),
    ], 500);
}
