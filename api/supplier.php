<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

try {
    if ($method === 'GET') {
        $stmt = $pdo->query("SELECT * FROM suppliers ORDER BY nama");
        echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } elseif ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (empty($input['nama'])) throw new Exception("Nama is required");
        $stmt = $pdo->prepare("INSERT INTO suppliers (nama, telp, alamat, kategori) VALUES (:nama, :telp, :alamat, :kategori)");
        $stmt->execute([
            'nama' => $input['nama'],
            'telp' => $input['telp'] ?? null,
            'alamat' => $input['alamat'] ?? null,
            'kategori' => $input['kategori'] ?? null
        ]);
        echo json_encode(["status" => "success", "message" => "Supplier added", "data" => ["id" => $pdo->lastInsertId()]]);
    } elseif ($method === 'PUT') {
        if (!$id) throw new Exception("ID is required");
        $input = json_decode(file_get_contents('php://input'), true);
        $stmt = $pdo->prepare("UPDATE suppliers SET nama = :nama, telp = :telp, alamat = :alamat, kategori = :kategori WHERE id = :id");
        $stmt->execute([
            'nama' => $input['nama'] ?? null,
            'telp' => $input['telp'] ?? null,
            'alamat' => $input['alamat'] ?? null,
            'kategori' => $input['kategori'] ?? null,
            'id' => $id
        ]);
        echo json_encode(["status" => "success", "message" => "Supplier updated"]);
    } elseif ($method === 'DELETE') {
        if (!$id) throw new Exception("ID is required");
        $stmt = $pdo->prepare("DELETE FROM suppliers WHERE id = :id");
        $stmt->execute(['id' => $id]);
        echo json_encode(["status" => "success", "message" => "Supplier deleted"]);
    }
} catch (Exception $e) {
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>