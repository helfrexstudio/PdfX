<?php
declare(strict_types=1);

define('HELFREX_FORCE_ADMIN', true);
$scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '/adminpdf/index.php');
$baseFromAdmin = preg_replace('#/adminpdf(?:/index\.php)?$#', '', $scriptName);
define('HELFREX_BASE_PATH', rtrim((string) $baseFromAdmin, '/'));

require __DIR__ . '/../index.php';
