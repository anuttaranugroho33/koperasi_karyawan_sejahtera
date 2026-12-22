<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$isAdmin = false;
if (isset($_SESSION['user']) && $_SESSION['user']['role'] === 'admin') {
    $isAdmin = true;
} elseif (isset($_SERVER['HTTP_X_USER_ROLE']) && $_SERVER['HTTP_X_USER_ROLE'] === 'admin') {
    $isAdmin = true;
}

if (!$isAdmin) {
    echo json_encode(['status' => 'error', 'message' => 'Unauthorized. Admin access required.']);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;
$input = json_decode(file_get_contents('php://input'), true);

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT id, username, role, created_at FROM users ORDER BY id");
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(['status' => 'success', 'data' => $users]);
} elseif ($method === 'POST') {
    $username = $input['username'] ?? '';
    $password = $input['password'] ?? '';
    $role = $input['role'] ?? 'user';

    if (empty($username) || empty($password)) {
        echo json_encode(['status' => 'error', 'message' => 'Username and password are required.']);
        exit;
    }

    $hashed_password = password_hash($password, PASSWORD_BCRYPT);
    try {
        $stmt = $pdo->prepare("INSERT INTO users (username, password, role) VALUES (:username, :password, :role)");
        $stmt->execute(['username' => $username, 'password' => $hashed_password, 'role' => $role]);
        echo json_encode(['status' => 'success', 'message' => 'User created successfully.']);
    } catch (PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} elseif ($method === 'PUT' && $id) {
    $username = $input['username'] ?? '';
    $role = $input['role'] ?? '';
    $password = $input['password'] ?? '';

    if (empty($username) || empty($role)) {
        echo json_encode(['status' => 'error', 'message' => 'Username and role are required.']);
        exit;
    }

    try {
        if (!empty($password)) {
            $hashed_password = password_hash($password, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare("UPDATE users SET username = :username, role = :role, password = :password WHERE id = :id");
            $stmt->execute(['username' => $username, 'role' => $role, 'password' => $hashed_password, 'id' => $id]);
        } else {
            $stmt = $pdo->prepare("UPDATE users SET username = :username, role = :role WHERE id = :id");
            $stmt->execute(['username' => $username, 'role' => $role, 'id' => $id]);
        }
        echo json_encode(['status' => 'success', 'message' => 'User updated successfully.']);
    } catch (PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} elseif ($method === 'DELETE' && $id) {
    if ($id == 1) {
        echo json_encode(['status' => 'error', 'message' => 'Cannot delete the protected admin account (ID 1).']);
        exit;
    }
    
    try {
        $stmt = $pdo->prepare("DELETE FROM users WHERE id = :id");
        $stmt->execute(['id' => $id]);
        if ($stmt->rowCount() > 0) {
            echo json_encode(['status' => 'success', 'message' => 'User deleted successfully.']);
        } else {
            echo json_encode(['status' => 'error', 'message' => 'User not found.']);
        }
    } catch (PDOException $e) {
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Invalid method or missing ID.']);
}
