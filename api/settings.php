<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$input = json_decode(file_get_contents('php://input'), true);

if ($method === 'GET') {
    if ($action === 'branding') {
        try {
            $stmt = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('nama_koperasi', 'logo', 'telepon')");
            $settings = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);
            if (empty($settings['nama_koperasi'])) {
                $settings['nama_koperasi'] = 'Koperasi Konsumen Karyawan APP Abadi';
            }
            if (!isset($settings['telepon'])) {
                $settings['telepon'] = '';
            }
            echo json_encode(['status' => 'success', 'data' => $settings]);
        } catch (PDOException $e) {
            echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
        }
    } else {
        if (!isset($_SESSION['user'])) {
            echo json_encode(['status' => 'error', 'message' => 'Unauthorized.']);
            exit;
        }
        try {
            $stmt = $pdo->query("SELECT setting_key, setting_value FROM settings");
            $settings = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);
            echo json_encode(['status' => 'success', 'data' => $settings]);
        } catch (PDOException $e) {
            echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
        }
    }
} elseif ($method === 'POST') {
    if (!isset($_SESSION['user']) || $_SESSION['user']['role'] !== 'admin') {
        echo json_encode(['status' => 'error', 'message' => 'Unauthorized. Admin access required.']);
        exit;
    }

    if (!is_array($input)) {
        echo json_encode(['status' => 'error', 'message' => 'Invalid payload. Expected a JSON object.']);
        exit;
    }

    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("INSERT INTO settings (setting_key, setting_value) VALUES (:key, :val) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)");
        foreach ($input as $key => $val) {
            $stmt->execute([':key' => $key, ':val' => (string)$val]);
        }
        $pdo->commit();

        // Best-effort sync disk favicon PNGs when a custom logo is uploaded
        if (!empty($input['logo']) && is_string($input['logo']) && function_exists('imagecreatefromstring') && function_exists('imagepng')) {
            try {
                $logoVal = trim($input['logo']);
                $rawBytes = false;
                if (preg_match('#^data:image/[a-zA-Z0-9.+-]+;base64,(.+)$#s', $logoVal, $m)) {
                    $rawBytes = base64_decode($m[1], true);
                }
                if ($rawBytes !== false && strlen($rawBytes) > 32) {
                    $src = @imagecreatefromstring($rawBytes);
                    if ($src !== false) {
                        $rootDir = dirname(__DIR__);
                        $targets = [
                            ['file' => $rootDir . '/favicon-16x16.png', 'size' => 16],
                            ['file' => $rootDir . '/favicon-32x32.png', 'size' => 32],
                            ['file' => $rootDir . '/apple-touch-icon.png', 'size' => 180],
                        ];
                        $sw = imagesx($src);
                        $sh = imagesy($src);
                        foreach ($targets as $t) {
                            $targetFile = $t['file'];
                            if (!is_writable($targetFile) && !is_writable($rootDir)) continue;
                            $s = $t['size'];
                            $ss = ($s <= 64) ? 4 : 2;
                            $dim = $s * $ss;
                            $badge = imagecreatetruecolor($dim, $dim);
                            imagealphablending($badge, false);
                            imagesavealpha($badge, true);
                            imagefill($badge, 0, 0, imagecolorallocatealpha($badge, 0, 0, 0, 127));
                            imagealphablending($badge, true);
                            $center = (int)round($dim / 2);
                            imagefilledellipse($badge, $center, $center, max(2, $dim - (int)round($dim * 0.04)), max(2, $dim - (int)round($dim * 0.04)), imagecolorallocate($badge, 30, 58, 138));
                            imagefilledellipse($badge, $center, $center, max(2, $dim - (int)round($dim * 0.11)), max(2, $dim - (int)round($dim * 0.11)), imagecolorallocate($badge, 255, 255, 255));
                            $avail = max(1, $dim - (int)round($dim * 0.28));
                            $scale = ($sw > 0 && $sh > 0) ? min($avail / $sw, $avail / $sh) : 1;
                            $dw = max(1, (int)round($sw * $scale));
                            $dh = max(1, (int)round($sh * $scale));
                            imagecopyresampled($badge, $src, $center - (int)round($dw / 2), $center - (int)round($dh / 2), 0, 0, $dw, $dh, $sw, $sh);
                            $out = imagecreatetruecolor($s, $s);
                            imagealphablending($out, false);
                            imagesavealpha($out, true);
                            imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
                            imagecopyresampled($out, $badge, 0, 0, 0, 0, $s, $s, $dim, $dim);
                            @imagepng($out, $targetFile);
                            imagedestroy($out);
                            imagedestroy($badge);
                        }
                        imagedestroy($src);
                    }
                }
            } catch (Throwable $e) {
                // Silent best-effort failure
            }
        }

        echo json_encode(['status' => 'success', 'message' => 'Settings updated successfully.']);
    } catch (PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Invalid method.']);
}
