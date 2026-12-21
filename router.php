<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$publicFiles = [
    '/index.html',
    '/style.css',
    '/main.js',
    '/mountain-road.webp',
    '/step1.webp',
    '/step3.webp',
    '/step4.webp',
];

if ($path === '/' || $path === '') {
    header('Content-Type: text/html; charset=UTF-8');
    readfile(__DIR__ . '/index.html');
    return true;
}

if (is_string($path) && in_array($path, $publicFiles, true)) {
    return false;
}

http_response_code(404);
header('Content-Type: text/plain; charset=UTF-8');
echo "Not Found";
return true;
