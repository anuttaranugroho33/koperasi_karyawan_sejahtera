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
        echo json_encode(['status' => 'success', 'message' => 'Settings updated successfully.']);
    } catch (PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Invalid method.']);
}
