<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role, X-Tenant-Subdomain');

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';
$id = isset($_GET['id']) ? $_GET['id'] : null;

if ($method === 'OPTIONS') {
    http_response_code(200);
    exit();
}

try {
    if ($method === 'POST' && $action === '') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) {
            throw new Exception("Invalid JSON input");
        }

        $nota = isset($input['nota']) ? $input['nota'] : null;
        $supplier_id = isset($input['supplier_id']) && $input['supplier_id'] !== '' ? $input['supplier_id'] : null;
        $supplier_nama = isset($input['supplier_nama']) ? $input['supplier_nama'] : null;
        $total = isset($input['total']) ? (float)$input['total'] : 0;
        $status = isset($input['status']) ? $input['status'] : 'Lunas';
        $keterangan = isset($input['keterangan']) ? $input['keterangan'] : null;
        $items = isset($input['items']) ? $input['items'] : [];

        if (empty($items)) {
            throw new Exception("Items cannot be empty");
        }

        $purchaseTanggal = date('Y-m-d H:i:s');
        if (isset($input['tanggal']) && trim((string)$input['tanggal']) !== '') {
            $rawTanggal = trim((string)$input['tanggal']);
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawTanggal)) {
                $dt = \DateTime::createFromFormat('Y-m-d', $rawTanggal);
                if (!$dt || $dt->format('Y-m-d') !== $rawTanggal) {
                    http_response_code(400);
                    echo json_encode(['status' => 'error', 'message' => 'Format tanggal nota tidak valid (gunakan YYYY-MM-DD).']);
                    exit();
                }
                if ($rawTanggal < '2020-01-01') {
                    http_response_code(400);
                    echo json_encode(['status' => 'error', 'message' => 'Tanggal nota tidak boleh sebelum tahun 2020.']);
                    exit();
                }
                $purchaseTanggal = $rawTanggal . ' ' . date('H:i:s');
            } elseif (preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/', $rawTanggal)) {
                $norm = str_replace('T', ' ', $rawTanggal);
                $dt = \DateTime::createFromFormat('Y-m-d H:i:s', $norm);
                if (!$dt || $dt->format('Y-m-d H:i:s') !== $norm) {
                    http_response_code(400);
                    echo json_encode(['status' => 'error', 'message' => 'Format tanggal nota tidak valid (gunakan YYYY-MM-DD).']);
                    exit();
                }
                if (substr($norm, 0, 10) < '2020-01-01') {
                    http_response_code(400);
                    echo json_encode(['status' => 'error', 'message' => 'Tanggal nota tidak boleh sebelum tahun 2020.']);
                    exit();
                }
                $purchaseTanggal = $norm;
            } else {
                http_response_code(400);
                echo json_encode(['status' => 'error', 'message' => 'Format tanggal nota tidak valid (gunakan YYYY-MM-DD).']);
                exit();
            }
        }

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("INSERT INTO purchases (tanggal, nota, supplier_id, supplier_nama, total, status, keterangan) VALUES (:tanggal, :nota, :supplier_id, :supplier_nama, :total, :status, :keterangan)");
        $stmt->execute([
            ':tanggal' => $purchaseTanggal,
            ':nota' => $nota,
            ':supplier_id' => $supplier_id,
            ':supplier_nama' => $supplier_nama,
            ':total' => $total,
            ':status' => $status,
            ':keterangan' => $keterangan
        ]);
        
        $purchase_id = $pdo->lastInsertId();

        $stmtItem = $pdo->prepare("INSERT INTO purchase_items (purchase_id, produk_id, nama_produk, qty, harga_beli) VALUES (:purchase_id, :produk_id, :nama_produk, :qty, :harga_beli)");
        $stmtStock = $pdo->prepare("UPDATE produk SET stok = stok + :qty, harga_beli = :harga_beli WHERE id = :produk_id");

        foreach ($items as $item) {
            $stmtItem->execute([
                ':purchase_id' => $purchase_id,
                ':produk_id' => $item['produk_id'],
                ':nama_produk' => $item['nama_produk'],
                ':qty' => $item['qty'],
                ':harga_beli' => $item['harga_beli']
            ]);

            $stmtStock->execute([
                ':qty' => $item['qty'],
                ':harga_beli' => $item['harga_beli'],
                ':produk_id' => $item['produk_id']
            ]);
        }

        if ($status === 'Lunas') {
            $namaPengeluaran = 'Pembelian Nota ' . ($nota ?: $purchase_id);
            $stmtPengeluaran = $pdo->prepare("INSERT INTO pengeluaran (tanggal, kategori, nama, nominal, purchase_id) VALUES (:tanggal, 'Belanja Barang', :nama, :nominal, :purchase_id)");
            $stmtPengeluaran->execute([
                ':tanggal' => $purchaseTanggal,
                ':nama' => $namaPengeluaran,
                ':nominal' => $total,
                ':purchase_id' => $purchase_id
            ]);
        }

        $pdo->commit();
        echo json_encode(['status' => 'success', 'purchase_id' => $purchase_id, 'tanggal' => $purchaseTanggal, 'message' => 'Pembelian berhasil disimpan']);
        exit();

    } elseif ($method === 'POST' && $action === 'void' && $id) {
        $pdo->beginTransaction();

        $stmtPurch = $pdo->prepare("SELECT * FROM purchases WHERE id = :id");
        $stmtPurch->execute([':id' => $id]);
        $purchase = $stmtPurch->fetch(PDO::FETCH_ASSOC);

        if (!$purchase) {
            throw new Exception("Purchase not found");
        }

        $stmtItems = $pdo->prepare("SELECT * FROM purchase_items WHERE purchase_id = :id");
        $stmtItems->execute([':id' => $id]);
        $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

        $stmtStock = $pdo->prepare("UPDATE produk SET stok = stok - :qty WHERE id = :produk_id");
        foreach ($items as $item) {
            $stmtStock->execute([
                ':qty' => $item['qty'],
                ':produk_id' => $item['produk_id']
            ]);
        }

        $stmtDelPengeluaran = $pdo->prepare("DELETE FROM pengeluaran WHERE purchase_id = :id");
        $stmtDelPengeluaran->execute([':id' => $id]);

        $stmtDelPurch = $pdo->prepare("DELETE FROM purchases WHERE id = :id");
        $stmtDelPurch->execute([':id' => $id]);
        
        $stmtDelItems = $pdo->prepare("DELETE FROM purchase_items WHERE purchase_id = :id");
        $stmtDelItems->execute([':id' => $id]);

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => 'Pembelian berhasil dibatalkan']);
        exit();

    } elseif ($method === 'POST' && $action === 'pay_debt' && $id) {
        $pdo->beginTransaction();

        $stmtPurch = $pdo->prepare("SELECT * FROM purchases WHERE id = :id AND status = 'Hutang'");
        $stmtPurch->execute([':id' => $id]);
        $purchase = $stmtPurch->fetch(PDO::FETCH_ASSOC);

        if (!$purchase) {
            throw new Exception("Purchase debt not found or already paid");
        }

        $stmtUpdate = $pdo->prepare("UPDATE purchases SET status = 'Lunas' WHERE id = :id");
        $stmtUpdate->execute([':id' => $id]);

        $namaPengeluaran = 'Pelunasan Nota ' . ($purchase['nota'] ?: $purchase['id']);
        $stmtPengeluaran = $pdo->prepare("INSERT INTO pengeluaran (tanggal, kategori, nama, nominal, purchase_id) VALUES (NOW(), 'Belanja Barang', :nama, :nominal, :purchase_id)");
        $stmtPengeluaran->execute([
            ':nama' => $namaPengeluaran,
            ':nominal' => $purchase['total'],
            ':purchase_id' => $id
        ]);

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => 'Hutang pembelian berhasil dilunasi']);
        exit();

    } else {
        http_response_code(405);
        echo json_encode(['status' => 'error', 'message' => 'Method or action not supported']);
        exit();
    }
} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    exit();
}
