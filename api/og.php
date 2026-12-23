<?php
/**
 * Dynamic Branding Image Endpoint (Logo, Favicon/PWA Icon, Open Graph Banner)
 * Reads custom `logo` and `nama_koperasi` from MySQL `settings` table (Menu Pengaturan)
 * and falls back cleanly to static assets if DB/config/GD is unavailable.
 *
 * Intentionally does NOT call session_start() so crawlers (WhatsApp, Telegram, Facebook)
 * receive cacheable PNG responses without session no-store headers.
 */
ob_start();

$rootDir = dirname(__DIR__);
$assetsDir = $rootDir . '/assets';
$defaultLogoPath = $assetsDir . '/logo.png';
$defaultCoopName = 'Koperasi Konsumen Karyawan APP Abadi';

$type = strtolower(trim($_GET['type'] ?? 'og'));
$page = strtolower(trim($_GET['page'] ?? 'main'));
$sizeParam = (int)($_GET['s'] ?? 180);

$customLogoRaw = null;
$customLogoMime = 'image/png';
$coopName = $defaultCoopName;

try {
    $configPath = __DIR__ . '/config.php';
    if (file_exists($configPath)) {
        require_once $configPath;
        if (isset($pdo) && $pdo instanceof PDO) {
            $stmt = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('nama_koperasi', 'logo')");
            if ($stmt) {
                $rows = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);
                if (!empty($rows['nama_koperasi']) && trim($rows['nama_koperasi']) !== '') {
                    $coopName = trim($rows['nama_koperasi']);
                }
                if (!empty($rows['logo']) && is_string($rows['logo'])) {
                    $logoVal = trim($rows['logo']);
                    if (preg_match('#^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$#s', $logoVal, $m)) {
                        $decoded = base64_decode($m[2], true);
                        if ($decoded !== false && strlen($decoded) > 32) {
                            $customLogoRaw = $decoded;
                            $customLogoMime = strtolower($m[1]);
                        }
                    } elseif (strlen($logoVal) > 32 && !preg_match('#^https?://#i', $logoVal)) {
                        $decoded = base64_decode($logoVal, true);
                        if ($decoded !== false && strlen($decoded) > 32) {
                            $customLogoRaw = $decoded;
                        }
                    }
                }
            }
        }
    }
} catch (Throwable $e) {
    // Silent fallback to static brand assets
}

function sendPngBytes(string $bytes, int $maxAge = 300): void {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    header('Content-Type: image/png');
    header('Cache-Control: public, max-age=' . $maxAge);
    header('Content-Length: ' . strlen($bytes));
    echo $bytes;
    exit;
}

function sendImageFileFallback(string $path, string $contentType = 'image/png', int $maxAge = 300): void {
    if (!is_file($path)) {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code(404);
        header('Content-Type: text/plain');
        echo 'Asset not found';
        exit;
    }
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    header('Content-Type: ' . $contentType);
    header('Cache-Control: public, max-age=' . $maxAge);
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

function findBoldFontPath(): ?string {
    $candidates = [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
        '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
    ];
    foreach ($candidates as $f) {
        if (is_file($f) && is_readable($f)) {
            return $f;
        }
    }
    return null;
}

function fitCopyCentered($canvas, $src, int $cx, int $cy, int $maxW, int $maxH): void {
    $sw = imagesx($src);
    $sh = imagesy($src);
    if ($sw <= 0 || $sh <= 0) return;
    $scale = min($maxW / $sw, $maxH / $sh);
    $dw = max(1, (int)round($sw * $scale));
    $dh = max(1, (int)round($sh * $scale));
    $dx = $cx - (int)round($dw / 2);
    $dy = $cy - (int)round($dh / 2);
    imagealphablending($canvas, true);
    imagecopyresampled($canvas, $src, $dx, $dy, 0, 0, $dw, $dh, $sw, $sh);
}

function wrapTextLines(string $text, string $fontPath, int $fontSize, int $maxWidth, int $maxLines = 2): array {
    $words = preg_split('/\s+/', trim($text));
    if (!$words) return [];
    $lines = [];
    $current = '';
    foreach ($words as $word) {
        $test = ($current === '') ? $word : ($current . ' ' . $word);
        $box = imagettfbbox($fontSize, 0, $fontPath, $test);
        $width = abs($box[2] - $box[0]);
        if ($width <= $maxWidth || $current === '') {
            $current = $test;
        } else {
            $lines[] = $current;
            $current = $word;
            if (count($lines) >= $maxLines - 1) {
                break;
            }
        }
    }
    // Append remaining words if we exited early
    $usedWords = 0;
    foreach ($lines as $ln) {
        $usedWords += count(preg_split('/\s+/', trim($ln)));
    }
    if (count($lines) < $maxLines) {
        $rest = implode(' ', array_slice($words, $usedWords));
        if ($rest !== '') {
            $lines[] = $rest;
        }
    }
    return array_slice($lines, 0, $maxLines);
}

$hasGd = extension_loaded('gd') && function_exists('imagecreatefromstring') && function_exists('imagepng');

// -----------------------------------------------------------------
// 1. TYPE = LOGO
// -----------------------------------------------------------------
if ($type === 'logo') {
    if ($customLogoRaw !== null) {
        if ($hasGd) {
            $im = @imagecreatefromstring($customLogoRaw);
            if ($im !== false) {
                imagealphablending($im, false);
                imagesavealpha($im, true);
                ob_start();
                imagepng($im);
                $bytes = ob_get_clean();
                imagedestroy($im);
                if ($bytes) {
                    sendPngBytes($bytes, 300);
                }
            }
        }
        // Fallback: output decoded raw bytes with declared mime
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        $allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
        $ct = in_array($customLogoMime, $allowedMimes, true) ? $customLogoMime : 'image/png';
        header('Content-Type: ' . $ct);
        header('Cache-Control: public, max-age=300');
        header('Content-Length: ' . strlen($customLogoRaw));
        echo $customLogoRaw;
        exit;
    }
    sendImageFileFallback($defaultLogoPath, 'image/png', 300);
}

// -----------------------------------------------------------------
// 2. TYPE = ICON (favicon / apple-touch-icon / PWA icon)
// -----------------------------------------------------------------
if ($type === 'icon') {
    $allowedSizes = [16, 32, 48, 180, 192, 512];
    $s = in_array($sizeParam, $allowedSizes, true) ? $sizeParam : 180;

    if ($hasGd) {
        $src = null;
        if ($customLogoRaw !== null) {
            $src = @imagecreatefromstring($customLogoRaw);
        }
        if ($src === false || $src === null) {
            if (is_file($defaultLogoPath)) {
                $src = @imagecreatefrompng($defaultLogoPath);
            }
        }

        if ($src !== false && $src !== null) {
            // Supersample 2x for smoother edges
            $ss = ($s <= 64) ? 4 : 2;
            $dim = $s * $ss;
            $badge = imagecreatetruecolor($dim, $dim);
            imagealphablending($badge, false);
            imagesavealpha($badge, true);
            $trans = imagecolorallocatealpha($badge, 0, 0, 0, 127);
            imagefill($badge, 0, 0, $trans);

            imagealphablending($badge, true);
            $blue = imagecolorallocate($badge, 30, 58, 138);
            $white = imagecolorallocate($badge, 255, 255, 255);
            $outerDiam = max(2, $dim - (int)round($dim * 0.04));
            $innerDiam = max(2, $dim - (int)round($dim * 0.11));
            $center = (int)round($dim / 2);
            imagefilledellipse($badge, $center, $center, $outerDiam, $outerDiam, $blue);
            imagefilledellipse($badge, $center, $center, $innerDiam, $innerDiam, $white);

            $pad = (int)round($dim * 0.14);
            $avail = max(1, $dim - $pad * 2);
            fitCopyCentered($badge, $src, $center, $center, $avail, $avail);
            imagedestroy($src);

            $out = imagecreatetruecolor($s, $s);
            imagealphablending($out, false);
            imagesavealpha($out, true);
            $outTrans = imagecolorallocatealpha($out, 0, 0, 0, 127);
            imagefill($out, 0, 0, $outTrans);
            imagecopyresampled($out, $badge, 0, 0, 0, 0, $s, $s, $dim, $dim);
            imagedestroy($badge);

            ob_start();
            imagepng($out);
            $bytes = ob_get_clean();
            imagedestroy($out);
            if ($bytes) {
                sendPngBytes($bytes, 300);
            }
        }
    }

    // Fallback static icons if GD unavailable
    if ($s === 16) sendImageFileFallback($rootDir . '/favicon-16x16.png');
    if ($s === 32) sendImageFileFallback($rootDir . '/favicon-32x32.png');
    sendImageFileFallback($rootDir . '/apple-touch-icon.png');
}

// -----------------------------------------------------------------
// 3. DEFAULT: TYPE = OG (1200x630 Open Graph / WhatsApp Preview)
// -----------------------------------------------------------------
$templatePath = ($page === 'portal')
    ? ($assetsDir . '/og-cek-saldo.png')
    : ($assetsDir . '/og-image.png');

if (!$hasGd || !is_file($templatePath)) {
    sendImageFileFallback($templatePath, 'image/png', 300);
}

$hasCustomName = (strcasecmp($coopName, $defaultCoopName) !== 0 && $coopName !== '');

// Fast path: neither custom logo nor custom name set -> serve crisp pre-generated PNG
if ($customLogoRaw === null && !$hasCustomName) {
    sendImageFileFallback($templatePath, 'image/png', 300);
}

$canvas = @imagecreatefrompng($templatePath);
if ($canvas === false) {
    sendImageFileFallback($templatePath, 'image/png', 300);
}

imagealphablending($canvas, true);

// Replace logo inside white circular badge at exact (cx=230, cy=210)
if ($customLogoRaw !== null) {
    $logoIm = @imagecreatefromstring($customLogoRaw);
    if ($logoIm !== false) {
        $white = imagecolorallocate($canvas, 255, 255, 255);
        imagefilledellipse($canvas, 230, 210, 196, 196, $white);
        fitCopyCentered($canvas, $logoIm, 230, 210, 148, 148);
        imagedestroy($logoIm);
    }
}

// Optional: repaint cooperative name band on left panel if admin changed `nama_koperasi`
if ($hasCustomName) {
    $fontPath = findBoldFontPath();
    if ($fontPath !== null) {
        // Match the linear gradient (#111827 -> #1e3a8a, 72% y + 28% x over 460x630)
        for ($y = 378; $y <= 448; $y++) {
            $ty = $y / 629.0;
            for ($x = 15; $x <= 445; $x++) {
                $tx = $x / 459.0;
                $t = min(1.0, max(0.0, 0.72 * $ty + 0.28 * $tx));
                $r = (int)round(17 + (30 - 17) * $t);
                $g = (int)round(24 + (58 - 24) * $t);
                $b = (int)round(39 + (138 - 39) * $t);
                $col = imagecolorallocate($canvas, $r, $g, $b);
                imagesetpixel($canvas, $x, $y, $col);
            }
        }

        $amber = imagecolorallocate($canvas, 245, 158, 11);
        $upperName = function_exists('mb_strtoupper') ? mb_strtoupper($coopName, 'UTF-8') : strtoupper($coopName);
        $fontSize = 15;
        $lines = wrapTextLines($upperName, $fontPath, $fontSize, 410, 2);
        if (count($lines) === 1) {
            $fontSize = 18;
            $box = imagettfbbox($fontSize, 0, $fontPath, $lines[0]);
            $tw = abs($box[2] - $box[0]);
            $tx = (int)round(230 - $tw / 2);
            imagettftext($canvas, $fontSize, 0, $tx, 420, $amber, $fontPath, $lines[0]);
        } else {
            $yPositions = [405, 434];
            foreach ($lines as $idx => $line) {
                $box = imagettfbbox($fontSize, 0, $fontPath, $line);
                $tw = abs($box[2] - $box[0]);
                $tx = (int)round(230 - $tw / 2);
                imagettftext($canvas, $fontSize, 0, $tx, $yPositions[$idx], $amber, $fontPath, $line);
            }
        }
    }
}

ob_start();
imagepng($canvas);
$bytes = ob_get_clean();
imagedestroy($canvas);

if ($bytes) {
    sendPngBytes($bytes, 300);
}
sendImageFileFallback($templatePath, 'image/png', 300);
