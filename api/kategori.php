<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

try {
    if ($method === 'GET') {
        $stmt = $pdo->query("SELECT * FROM kategori ORDER BY nama");
        echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } elseif ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (empty($input['nama'])) throw new Exception("Nama is required");
        $stmt = $pdo->prepare("INSERT INTO kategori (nama) VALUES (:nama)");
        $stmt->execute(['nama' => $input['nama']]);
        echo json_encode(["status" => "success", "message" => "Category added", "data" => ["id" => $pdo->lastInsertId()]]);
    } elseif ($method === 'DELETE') {
        if (!$id) throw new Exception("ID is required");
        $stmt = $pdo->prepare("DELETE FROM kategori WHERE id = :id");
        $stmt->execute(['id' => $id]);
        echo json_encode(["status" => "success", "message" => "Category deleted"]);
    }
} catch (Exception $e) {
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>