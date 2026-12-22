<?php
session_start();
// Handle CORS and preflight
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role, X-Tenant-Subdomain');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

function normalizeProductInput($rawInput) {
    $input = is_array($rawInput) ? $rawInput : [];
    $barcode = isset($input['barcode']) ? trim((string)$input['barcode']) : '';
    $nama = isset($input['nama']) ? trim((string)$input['nama']) : '';
    $kategori = isset($input['kategori']) ? trim((string)$input['kategori']) : '';
    $expired = isset($input['expired_date']) ? trim((string)$input['expired_date']) : '';
    if ($expired === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $expired)) {
        $expired = null;
    }

    return [
        'barcode' => $barcode !== '' ? $barcode : null,
        'nama' => $nama,
        'kategori' => $kategori !== '' ? $kategori : 'Umum',
        'harga_beli' => is_numeric($input['harga_beli'] ?? null) ? (float)$input['harga_beli'] : 0,
        'harga_jual' => is_numeric($input['harga_jual'] ?? null) ? (float)$input['harga_jual'] : 0,
        'stok' => is_numeric($input['stok'] ?? null) ? (int)$input['stok'] : 0,
        'expired_date' => $expired,
        'dana_operasional' => is_numeric($input['dana_operasional'] ?? null) ? (float)$input['dana_operasional'] : 0,
    ];
}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id = $_GET['id'] ?? null;

try {
    if ($method === 'GET') {
        if ($action === 'low_stock_csv') {
            $stmt = $pdo->query("SELECT * FROM produk WHERE stok < 10 ORDER BY id DESC");
            $products = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            header('Content-Type: text/csv');
            header('Content-Disposition: attachment; filename="low_stock_products.csv"');
            
            $output = fopen('php://output', 'w');
            if (count($products) > 0) {
                fputcsv($output, array_keys($products[0]));
                foreach ($products as $row) {
                    fputcsv($output, $row);
                }
            }
            fclose($output);
            exit;
        }

        header('Content-Type: application/json');
        
        $query = "SELECT * FROM produk WHERE 1=1";
        $params = [];
        
        if (!empty($_GET['kategori'])) {
            $query .= " AND kategori = :kategori";
            $params['kategori'] = $_GET['kategori'];
        }
        if (!empty($_GET['search'])) {
            $query .= " AND (nama LIKE :search OR barcode LIKE :search)";
            $params['search'] = '%' . $_GET['search'] . '%';
        }
        if (!empty($_GET['status'])) {
            if ($_GET['status'] === 'low_stock') {
                $query .= " AND stok < 10";
            } elseif ($_GET['status'] === 'expired') {
                $query .= " AND expired_date <= CURDATE()";
            }
        }
        $query .= " ORDER BY id ASC";
        
        $stmt = $pdo->prepare($query);
        $stmt->execute($params);
        $products = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        echo json_encode(["status" => "success", "data" => $products]);
    }
    elseif ($method === 'POST') {
        header('Content-Type: application/json');
        $raw = json_decode(file_get_contents('php://input'), true);
        $data = normalizeProductInput($raw ?: $_POST);
        if ($data['nama'] === '') {
            throw new Exception("Nama produk wajib diisi");
        }
        
        $stmt = $pdo->prepare("INSERT INTO produk (barcode, nama, kategori, harga_beli, harga_jual, stok, expired_date, dana_operasional) VALUES (:barcode, :nama, :kategori, :harga_beli, :harga_jual, :stok, :expired_date, :dana_operasional)");
        $stmt->execute($data);
        
        echo json_encode(["status" => "success", "message" => "Product added successfully", "data" => ["id" => $pdo->lastInsertId()]]);
    }
    elseif ($method === 'PUT') {
        header('Content-Type: application/json');
        if ($action === 'clear_reprint') {
            $pdo->exec("UPDATE produk SET reprint_label = 0 WHERE reprint_label = 1");
            echo json_encode(["status" => "success", "message" => "Reprint labels cleared"]);
            exit;
        }
        
        if (!$id) throw new Exception("ID is required");
        $raw = json_decode(file_get_contents('php://input'), true);
        $data = normalizeProductInput($raw ?: $_POST);
        if ($data['nama'] === '') {
            throw new Exception("Nama produk wajib diisi");
        }
        
        $stmt = $pdo->prepare("SELECT harga_jual FROM produk WHERE id = :id");
        $stmt->execute(['id' => $id]);
        $old_product = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$old_product) throw new Exception("Product not found");
        
        $reprint_label = ($data['harga_jual'] != (float)$old_product['harga_jual']) ? 1 : 0;
        
        // Stok tidak diubah via Edit Produk (harus lewat Belanja Stok / Stok Opname)
        unset($data['stok']);
        $stmt = $pdo->prepare("UPDATE produk SET barcode = :barcode, nama = :nama, kategori = :kategori, harga_beli = :harga_beli, harga_jual = :harga_jual, expired_date = :expired_date, dana_operasional = :dana_operasional, reprint_label = CASE WHEN :set_reprint = 1 THEN 1 ELSE reprint_label END WHERE id = :id");
        $data['set_reprint'] = $reprint_label;
        $data['id'] = $id;
        $stmt->execute($data);
        
        echo json_encode(["status" => "success", "message" => "Product updated successfully"]);
    }
    elseif ($method === 'DELETE') {
        header('Content-Type: application/json');
        if (!$id) throw new Exception("ID is required");
        $stmt = $pdo->prepare("DELETE FROM produk WHERE id = :id");
        $stmt->execute(['id' => $id]);
        echo json_encode(["status" => "success", "message" => "Product deleted successfully"]);
    }
} catch (Throwable $e) {
    if (!headers_sent()) {
        header('Content-Type: application/json');
    }
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>