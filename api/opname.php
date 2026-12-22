<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

$action = $_GET['action'] ?? '';

// Helper untuk memastikan nama kolom produk di tabel stok_opname_log (nama_produk vs produk_nama)
function getOpnameProdCol($pdo) {
    static $cachedCol = null;
    if ($cachedCol !== null) return $cachedCol;

    try {
        $cols = $pdo->query("SHOW COLUMNS FROM stok_opname_log")->fetchAll(PDO::FETCH_COLUMN);
        if (in_array('nama_produk', $cols)) {
            $cachedCol = 'nama_produk';
        } elseif (in_array('produk_nama', $cols)) {
            $cachedCol = 'produk_nama';
        } else {
            // Jika kolom belum ada sama sekali, tambahkan nama_produk
            $pdo->exec("ALTER TABLE stok_opname_log ADD COLUMN nama_produk VARCHAR(200) NOT NULL DEFAULT '' AFTER produk_id");
            $cachedCol = 'nama_produk';
        }
    } catch (\Exception $e) {
        $cachedCol = 'nama_produk';
    }
    return $cachedCol;
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'search') {
            $q = $_GET['q'] ?? '';
            $stmt = $pdo->prepare("SELECT id as produk_id, id, barcode, nama as nama_produk, nama, kategori, stok, harga_beli, harga_jual FROM produk WHERE nama LIKE ? OR barcode LIKE ? ORDER BY nama ASC LIMIT 20");
            $stmt->execute(["%$q%", "%$q%"]);
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($action === 'history') {
            $col = getOpnameProdCol($pdo);
            $stmt = $pdo->query("SELECT id, tanggal, produk_id, {$col} as nama_produk, stok_sistem, stok_fisik, selisih, alasan FROM stok_opname_log ORDER BY tanggal DESC LIMIT 100");
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        }
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!isset($_SESSION['user'])) {
            echo json_encode(['status' => 'error', 'message' => 'Unauthorized.']);
            exit;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        $produk_id = (int)($input['produk_id'] ?? $input['id'] ?? 0);
        $stok_sistem = (int)($input['stok_sistem'] ?? 0);
        $stok_fisik = (int)($input['stok_fisik'] ?? 0);
        $selisih = (int)($input['selisih'] ?? ($stok_fisik - $stok_sistem));
        $alasan = $input['alasan'] ?? 'Stock Opname';

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("SELECT nama, harga_beli FROM produk WHERE id = ?");
        $stmt->execute([$produk_id]);
        $prod = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$prod) {
            throw new Exception("Produk tidak ditemukan.");
        }

        // 1. Update stok produk
        $stmt = $pdo->prepare("UPDATE produk SET stok = ? WHERE id = ?");
        $stmt->execute([$stok_fisik, $produk_id]);

        // 2. Insert ke log opname (menggunakan nama kolom yang sesuai)
        $col = getOpnameProdCol($pdo);
        $stmt = $pdo->prepare("INSERT INTO stok_opname_log (produk_id, {$col}, stok_sistem, stok_fisik, selisih, alasan, tanggal) VALUES (?, ?, ?, ?, ?, ?, NOW())");
        $stmt->execute([$produk_id, $prod['nama'], $stok_sistem, $stok_fisik, $selisih, $alasan]);

        // 3. Catat audit log
        try {
            $adminUser = $_SESSION['user']['username'] ?? 'admin';
            $auditStmt = $pdo->prepare("INSERT INTO audit_log (timestamp, user, action, details) VALUES (NOW(), ?, 'OPNAME', ?)");
            $auditStmt->execute([$adminUser, "Audit Stok '{$prod['nama']}': Sistem $stok_sistem, Fisik $stok_fisik, Selisih $selisih ($alasan)"]);
        } catch(Exception $e) {}

        // 4. Jika selisih minus (barang hilang/rusak), catat ke pengeluaran
        if ($selisih < 0) {
            $loss = abs($selisih) * (float)$prod['harga_beli'];
            if ($loss > 0) {
                $stmt = $pdo->prepare("INSERT INTO pengeluaran (tanggal, kategori, nama, nominal) VALUES (CURDATE(), 'Kerugian Barang', ?, ?)");
                $stmt->execute(["Opname: " . $prod['nama'] . " (" . abs($selisih) . " unit)", $loss]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => 'Stok berhasil disesuaikan dan dicatat!']);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        if ($action === 'clear_history') {
            $pdo->query("TRUNCATE stok_opname_log");
            echo json_encode(['status' => 'success', 'message' => 'Riwayat opname berhasil dibersihkan.']);
        }
    }
} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}