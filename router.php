<?php
declare(strict_types=1);

// Serve only the prototype, even when legacy exercises or dotfiles exist beside it.
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$files = [
    '/vendor/leaflet.js', '/vendor/leaflet.css', '/src/ride.css', '/src/venues.js',
    '/src/elevation.js', '/src/geography.js', '/src/basemap.js', '/src/profile.js', '/src/demo.js',
    '/index.html', '/style.css', '/main.js', '/src/map.js', '/src/catalog.js',
    '/src/photo.js', '/src/spot.js', '/src/storage.js', '/src/dialogs.css', '/src/views.css',
    '/mountain-road.webp', '/step1.webp', '/step3.webp', '/step4.webp',
    '/assets/aya.webp', '/assets/yuma.webp', '/assets/ren.webp', '/assets/sample.webp',
    '/assets/mark.svg', '/assets/kanagawa.webp', '/assets/shonan.webp',
    '/assets/miyagase.webp', '/assets/hakone.webp', '/assets/cafe.webp',
];

header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: no-referrer");
header("Permissions-Policy: geolocation=(self), microphone=(), camera=()");
// Exercise the same relative URLs under the repository's GitHub Pages path.
$prefix = '/Share-Location-Ver1.0/';
if (str_starts_with($path, $prefix)) $path = substr($path, strlen($prefix) - 1);
if ($path === '/') $path = '/index.html';
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true) || !in_array($path, $files, true)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=UTF-8');
    echo "Not Found";
    return;
}

$types = [
    'html' => 'text/html; charset=UTF-8', 'js' => 'text/javascript; charset=UTF-8',
    'css' => 'text/css; charset=UTF-8', 'webp' => 'image/webp', 'svg' => 'image/svg+xml',
];
header('Content-Type: ' . $types[pathinfo($path, PATHINFO_EXTENSION)]);
header('Cache-Control: no-cache');
$filename = __DIR__ . $path;
$etag = '"' . hash_file('sha256', $filename) . '"';
header("ETag: $etag");
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
    http_response_code(304);
    return;
}
readfile($filename);
