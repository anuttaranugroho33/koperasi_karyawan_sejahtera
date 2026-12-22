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
$input = json_decode(file_get_contents('php://input'), true);

if (!isset($_SESSION['user'])) {
    echo json_encode(['status' => 'error', 'message' => 'Unauthorized.']);
    exit;
}

if ($method === 'GET') {
    if ($_SESSION['user']['role'] !== 'admin') {
        echo json_encode(['status' => 'error', 'message' => 'Unauthorized. Admin access required.']);
        exit;
    }
    
    try {
        $stmt = $pdo->query("SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT 200");
        $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['status' => 'success', 'data' => $logs]);
    } catch (PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} elseif ($method === 'POST') {
    $action = $input['action'] ?? '';
    $details = $input['details'] ?? '';
    $user = $_SESSION['user']['username'] ?? ($input['user'] ?? 'system');

    if (empty($action) || empty($details)) {
        echo json_encode(['status' => 'error', 'message' => 'Action and details are required.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO audit_log (user, action, details) VALUES (:user, :action, :details)");
        $stmt->execute(['user' => $user, 'action' => $action, 'details' => is_string($details) ? $details : json_encode($details)]);
        echo json_encode(['status' => 'success', 'message' => 'Audit log created.']);
    } catch (PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Invalid method.']);
}
