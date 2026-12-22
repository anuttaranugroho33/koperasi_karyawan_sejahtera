<?php
// api/auth.php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$action = $_GET['action'] ?? 'login';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'check') {
    if (isset($_SESSION['user'])) {
        echo json_encode(['status' => 'success', 'user' => $_SESSION['user']]);
    } else {
        echo json_encode(['status' => 'error', 'message' => 'Not authenticated.']);
    }
    exit;
}

if ($action === 'logout') {
    $_SESSION = [];
    if (session_id() != "" || isset($_COOKIE[session_name()])) {
        setcookie(session_name(), '', time() - 42000, '/');
    }
    session_destroy();
    echo json_encode(['status' => 'success', 'message' => 'Logged out successfully.']);
    exit;
}

if ($method === 'POST') {
    $inputJSON = file_get_contents('php://input');
    $input = json_decode($inputJSON, true);

    $username = trim($input['username'] ?? '');
    $password = $input['password'] ?? '';

    if (empty($username) || empty($password)) {
        echo json_encode(['status' => 'error', 'message' => 'Username dan password wajib diisi.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("SELECT id, username, password, role FROM users WHERE LOWER(username) = LOWER(:username) LIMIT 1");
        $stmt->execute([':username' => $username]);
        $user = $stmt->fetch();

        $lowerUser = strtolower($username);

        // Auto-provision default admin only if users table is completely empty
        if (!$user && $lowerUser === 'admin') {
            $countUsers = (int)$pdo->query("SELECT COUNT(*) FROM users")->fetchColumn();
            if ($countUsers === 0 && in_array($password, ['admin123', 'koperasi', 'admin'], true)) {
                $hash = password_hash($password, PASSWORD_BCRYPT);
                $ins = $pdo->prepare("INSERT INTO users (username, password, role) VALUES ('admin', :p, 'admin')");
                $ins->execute([':p' => $hash]);
                $user = ['id' => (int)$pdo->lastInsertId(), 'username' => 'admin', 'password' => $hash, 'role' => 'admin'];
            }
        }

        if ($user) {
            $verified = false;
            if (password_verify($password, $user['password'])) {
                $verified = true;
            } elseif ($password === $user['password']) {
                $verified = true;
                $newHash = password_hash($password, PASSWORD_BCRYPT);
                $upStmt = $pdo->prepare("UPDATE users SET password = :p WHERE id = :id");
                $upStmt->execute([':p' => $newHash, ':id' => $user['id']]);
            }

            if ($verified) {
                $_SESSION['user'] = [
                    'id' => (int)$user['id'],
                    'username' => $user['username'],
                    'role' => $user['role']
                ];

                echo json_encode([
                    'status' => 'success',
                    'message' => 'Login berhasil.',
                    'user' => $_SESSION['user']
                ]);
                exit;
            }
        }

        echo json_encode(['status' => 'error', 'message' => 'Username atau password salah.']);
    } catch (\PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Invalid request method.']);
}
