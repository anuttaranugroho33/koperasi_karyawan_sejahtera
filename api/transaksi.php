<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role');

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
        // Save new sale transaction
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) {
            throw new Exception("Invalid JSON input");
        }

        $member_id = isset($input['member_id']) && $input['member_id'] !== '' ? $input['member_id'] : null;
        $member_nama = isset($input['member_nama']) ? $input['member_nama'] : null;
        $kasir_username = isset($input['kasir_username']) ? $input['kasir_username'] : 'admin';
        $total = isset($input['total']) ? (float)$input['total'] : 0;
        $bayar = isset($input['bayar']) ? (float)$input['bayar'] : 0;
        $kembalian = isset($input['kembalian']) ? (float)$input['kembalian'] : 0;
        $metode = isset($input['metode']) ? trim($input['metode']) : 'Tunai';
        $items = isset($input['items']) ? $input['items'] : [];

        if (empty($items)) {
            throw new Exception("Items cannot be empty");
        }

        // Validasi metode Potong Gaji / Kredit Karyawan
        $isCreditSale = in_array($metode, ['Potong Gaji', 'Kredit'], true);
        if ($isCreditSale) {
            if (!$member_id) {
                throw new Exception("Transaksi {$metode} wajib memilih Anggota Karyawan terlebih dahulu.");
            }
            $stmtMem = $pdo->prepare("SELECT id, nama, status_karyawan, plafon_kredit FROM members WHERE id = :id LIMIT 1");
            $stmtMem->execute([':id' => $member_id]);
            $mem = $stmtMem->fetch(PDO::FETCH_ASSOC);
            if (!$mem) {
                throw new Exception("Data anggota karyawan tidak ditemukan.");
            }
            if (($mem['status_karyawan'] ?? 'aktif') !== 'aktif') {
                throw new Exception("Anggota {$mem['nama']} berstatus {$mem['status_karyawan']}, tidak dapat melakukan transaksi kredit/potong gaji.");
            }
            $plafon = (float)($mem['plafon_kredit'] ?? 1000000);
            $stmtUsed = $pdo->prepare("SELECT COALESCE(SUM(total), 0) FROM transaksi WHERE member_id = :id AND metode IN ('Potong Gaji', 'Kredit') AND COALESCE(payroll_settled, 0) = 0");
            $stmtUsed->execute([':id' => $member_id]);
            $usedCredit = (float)$stmtUsed->fetchColumn();
            if (($usedCredit + $total) > $plafon) {
                $sisa = max(0, $plafon - $usedCredit);
                throw new Exception("Melebihi plafon kredit karyawan! Sisa limit {$mem['nama']}: Rp " . number_format($sisa, 0, ',', '.'));
            }
            $bayar = 0;
            $kembalian = 0;
        }

        $isAdmin = isset($_SESSION['user']) && strtolower((string)($_SESSION['user']['role'] ?? '')) === 'admin';
        $today = date('Y-m-d');
        $rawTanggal = trim((string)($input['tanggal'] ?? ''));

        if ($rawTanggal === '' || $rawTanggal === $today) {
            $savedTanggal = date('Y-m-d H:i:s');
            $isBackdated = false;
        } else {
            $dt = DateTime::createFromFormat('Y-m-d', $rawTanggal);
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawTanggal) || !$dt || $dt->format('Y-m-d') !== $rawTanggal) {
                throw new Exception("Format tanggal transaksi tidak valid (gunakan YYYY-MM-DD).");
            }
            if (!$isAdmin) {
                http_response_code(403);
                echo json_encode([
                    'status' => 'error',
                    'message' => 'Hanya Admin yang diperbolehkan mengubah tanggal transaksi. Jika sesi login habis, silakan login ulang sebagai Admin.'
                ]);
                exit();
            }
            if ($rawTanggal > $today) {
                throw new Exception("Tanggal transaksi tidak boleh melebihi hari ini ({$today}).");
            }
            if ($rawTanggal < '2020-01-01') {
                throw new Exception("Tanggal transaksi terlalu lama (minimal 2020-01-01).");
            }
            $savedTanggal = $rawTanggal . ' ' . date('H:i:s');
            $isBackdated = true;
        }

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("INSERT INTO transaksi (tanggal, total, bayar, kembalian, member_id, member_nama, kasir_username, metode, payroll_settled) VALUES (:tanggal, :total, :bayar, :kembalian, :member_id, :member_nama, :kasir_username, :metode, :payroll_settled)");
        $stmt->execute([
            ':tanggal' => $savedTanggal,
            ':total' => $total,
            ':bayar' => $bayar,
            ':kembalian' => $kembalian,
            ':member_id' => $member_id,
            ':member_nama' => $member_nama,
            ':kasir_username' => $kasir_username,
            ':metode' => $metode,
            ':payroll_settled' => $isCreditSale ? 0 : 1
        ]);
        
        $transaksi_id = $pdo->lastInsertId();

        $stmtItem = $pdo->prepare("INSERT INTO transaksi_items (transaksi_id, produk_id, nama_produk, harga_beli, harga_jual, qty, subtotal) VALUES (:transaksi_id, :produk_id, :nama_produk, :harga_beli, :harga_jual, :qty, :subtotal)");
        $stmtStock = $pdo->prepare("UPDATE produk SET stok = stok - :qty WHERE id = :produk_id");

        foreach ($items as $item) {
            $stmtItem->execute([
                ':transaksi_id' => $transaksi_id,
                ':produk_id' => $item['produk_id'],
                ':nama_produk' => $item['nama_produk'],
                ':harga_beli' => isset($item['harga_beli']) ? $item['harga_beli'] : 0,
                ':harga_jual' => $item['harga_jual'],
                ':qty' => $item['qty'],
                ':subtotal' => $item['subtotal']
            ]);

            $stmtStock->execute([
                ':qty' => $item['qty'],
                ':produk_id' => $item['produk_id']
            ]);
        }

        if ($member_id && $total > 0) {
            $stmtSet = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('point_rate_nominal', 'point_rate_trans')");
            $pointSettings = $stmtSet->fetchAll(PDO::FETCH_KEY_PAIR);
            $rateNominal = (float)($pointSettings['point_rate_nominal'] ?? 10000);
            $rateTrans = (float)($pointSettings['point_rate_trans'] ?? 1);

            $poin_gained = $rateTrans + ($rateNominal > 0 ? floor($total / $rateNominal) : 0);

            if ($poin_gained > 0) {
                $stmtMember = $pdo->prepare("UPDATE members SET poin = poin + :poin_gained WHERE id = :member_id");
                $stmtMember->execute([
                    ':poin_gained' => $poin_gained,
                    ':member_id' => $member_id
                ]);
            }
        }

        $pdo->commit();
        echo json_encode([
            'status' => 'success',
            'transaksi_id' => $transaksi_id,
            'tanggal' => $savedTanggal,
            'is_backdated' => $isBackdated,
            'data' => [
                'id' => $transaksi_id,
                'transaksi_id' => $transaksi_id,
                'tanggal' => $savedTanggal,
                'is_backdated' => $isBackdated
            ],
            'message' => 'Transaksi berhasil'
        ]);
        exit();

    } elseif ($method === 'POST' && $action === 'void' && $id) {
        $pdo->beginTransaction();

        $stmtTrans = $pdo->prepare("SELECT * FROM transaksi WHERE id = :id");
        $stmtTrans->execute([':id' => $id]);
        $transaksi = $stmtTrans->fetch(PDO::FETCH_ASSOC);

        if (!$transaksi) {
            throw new Exception("Transaksi not found");
        }

        $stmtItems = $pdo->prepare("SELECT * FROM transaksi_items WHERE transaksi_id = :id");
        $stmtItems->execute([':id' => $id]);
        $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

        $stmtRestoreStock = $pdo->prepare("UPDATE produk SET stok = stok + :qty WHERE id = :produk_id");
        foreach ($items as $item) {
            $stmtRestoreStock->execute([
                ':qty' => $item['qty'],
                ':produk_id' => $item['produk_id']
            ]);
        }

        if ($transaksi['member_id'] && $transaksi['total'] > 0) {
            $stmtSet = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('point_rate_nominal', 'point_rate_trans')");
            $pointSettings = $stmtSet->fetchAll(PDO::FETCH_KEY_PAIR);
            $rateNominal = (float)($pointSettings['point_rate_nominal'] ?? 10000);
            $rateTrans = (float)($pointSettings['point_rate_trans'] ?? 1);

            $poin_amount = $rateTrans + ($rateNominal > 0 ? floor($transaksi['total'] / $rateNominal) : 0);

            if ($poin_amount > 0) {
                $stmtReversePoin = $pdo->prepare("UPDATE members SET poin = GREATEST(0, poin - :poin_amount) WHERE id = :member_id");
                $stmtReversePoin->execute([
                    ':poin_amount' => $poin_amount,
                    ':member_id' => $transaksi['member_id']
                ]);
            }
        }

        $voided_by = isset($_SESSION['username']) ? $_SESSION['username'] : 'admin';
        $fullDetails = [
            'transaksi' => $transaksi,
            'items' => $items
        ];
        
        $stmtVoidLog = $pdo->prepare("INSERT INTO void_log (transaksi_id, tanggal_transaksi, voided_at, voided_by, metode, total, member_nama, details_json) VALUES (:transaksi_id, :tanggal_transaksi, NOW(), :voided_by, :metode, :total, :member_nama, :details_json)");
        $stmtVoidLog->execute([
            ':transaksi_id' => $transaksi['id'],
            ':tanggal_transaksi' => $transaksi['tanggal'],
            ':voided_by' => $voided_by,
            ':metode' => $transaksi['metode'],
            ':total' => $transaksi['total'],
            ':member_nama' => $transaksi['member_nama'],
            ':details_json' => json_encode($fullDetails)
        ]);

        $stmtDel = $pdo->prepare("DELETE FROM transaksi WHERE id = :id");
        $stmtDel->execute([':id' => $id]);
        
        $stmtDelItems = $pdo->prepare("DELETE FROM transaksi_items WHERE transaksi_id = :id");
        $stmtDelItems->execute([':id' => $id]);

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => 'Transaksi berhasil dibatalkan']);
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
