<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error_code' => 'method_not_allowed', 'message' => 'POST required.'], 405);
}

$raw = file_get_contents('php://input');
$input = json_decode((string) $raw, true);
if (!is_array($input)) {
    $input = $_POST;
}

$fullName = trim((string) ($input['full_name'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($fullName === '' || $password === '') {
    json_response([
        'ok' => false,
        'error_code' => 'missing_fields',
        'message' => 'Full name and password are required.',
    ], 400);
}

$nameMatches = hash_equals(ADMIN_FULL_NAME, $fullName);
$computedHash = hash('sha256', ADMIN_PASSWORD_SALT . ':' . $password);
$passMatches = hash_equals(ADMIN_PASSWORD_HASH, $computedHash);

if (!$nameMatches || !$passMatches) {
    json_response([
        'ok' => false,
        'error_code' => 'invalid_credentials',
        'message' => 'Invalid admin name or password.',
    ], 401);
}

$token = create_admin_token(ADMIN_FULL_NAME);

json_response([
    'ok' => true,
    'token' => $token,
    'admin' => [
        'full_name' => ADMIN_FULL_NAME,
    ],
]);
