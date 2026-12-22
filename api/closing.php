<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role, X-Tenant-Subdomain');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

function ensureShiftSchema($pdo) {
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `kasir_shifts` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `opened_at` DATETIME NOT NULL,
            `kasir` VARCHAR(50) NOT NULL,
            `saldo_awal` DECIMAL(15,2) NOT NULL DEFAULT 0,
            `catatan` TEXT,
            `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
            `closed_at` DATETIME DEFAULT NULL,
            `closing_id` INT DEFAULT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Throwable $ignored) {}

    try {
        $col = $pdo->query("SHOW COLUMNS FROM `closing_history` LIKE 'saldo_awal'")->fetch();
        if (!$col) {
            $pdo->exec("ALTER TABLE `closing_history` ADD COLUMN `saldo_awal` DECIMAL(15,2) NOT NULL DEFAULT 0 AFTER `total_non_tunai`");
        }
    } catch (Throwable $ignored) {}
}

function getActiveShift($pdo) {
    try {
        $stmt = $pdo->query("SELECT * FROM kasir_shifts WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    } catch (Throwable $e) {
        return null;
    }
}

function getClosingSummaryData($pdo) {
    $last_closing = $pdo->query("SELECT MAX(tanggal) FROM closing_history")->fetchColumn();
    if (!$last_closing) {
        $last_closing = '2000-01-01 00:00:00';
    }

    $activeShift = getActiveShift($pdo);
    $saldoAwal = $activeShift ? (float)$activeShift['saldo_awal'] : 0.0;

    $stmt = $pdo->prepare("SELECT 
            COUNT(*) AS tx_count,
            COALESCE(SUM(total), 0) AS total_penjualan,
            COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(metode, 'tunai'))) IN ('tunai', 'cash') THEN total ELSE 0 END), 0) AS total_tunai,
            COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(metode, 'tunai'))) NOT IN ('tunai', 'cash') THEN total ELSE 0 END), 0) AS total_non_tunai
        FROM transaksi
        WHERE tanggal > ?");
    $stmt->execute([$last_closing]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    $tunai = (float)($row['total_tunai'] ?? 0);
    return [
        'last_closing' => $last_closing,
        'active_shift' => $activeShift,
        'saldo_awal' => $saldoAwal,
        'count' => (int)($row['tx_count'] ?? 0),
        'total_penjualan' => (float)($row['total_penjualan'] ?? 0),
        'tunai' => $tunai,
        'non_tunai' => (float)($row['total_non_tunai'] ?? 0),
        'expected_cash' => $saldoAwal + $tunai
    ];
}

ensureShiftSchema($pdo);
$action = $_GET['action'] ?? '';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'shift_status') {
            $activeShift = getActiveShift($pdo);
            $lastSaldoAwal = 0.0;
            $closedToday = false;
            try {
                $val = $pdo->query("SELECT saldo_awal FROM kasir_shifts ORDER BY id DESC LIMIT 1")->fetchColumn();
                if ($val !== false) $lastSaldoAwal = (float)$val;
                $stmtToday = $pdo->prepare("SELECT COUNT(*) FROM closing_history WHERE DATE(tanggal) = ?");
                $stmtToday->execute([date('Y-m-d')]);
                $closedToday = ((int)$stmtToday->fetchColumn()) > 0;
            } catch (Throwable $ignored) {}

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'is_open' => $activeShift !== null,
                    'closed_today' => $closedToday,
                    'active_shift' => $activeShift,
                    'last_saldo_awal' => $lastSaldoAwal
                ]
            ]);
        } elseif ($action === 'summary') {
            $sum = getClosingSummaryData($pdo);
            echo json_encode([
                'status' => 'success',
                'data' => [
                    'tanggal' => date('Y-m-d H:i:s'),
                    'awal' => $sum['saldo_awal'],
                    'saldo_awal' => $sum['saldo_awal'],
                    'shift_opened_at' => $sum['active_shift']['opened_at'] ?? null,
                    'count' => $sum['count'],
                    'tunai' => $sum['tunai'],
                    'nonTunai' => $sum['non_tunai'],
                    'expected_cash' => $sum['expected_cash'],
                    'transaksi_count' => $sum['count'],
                    'total_penjualan' => $sum['total_penjualan'],
                    'total_tunai' => $sum['tunai'],
                    'total_non_tunai' => $sum['non_tunai'],
                    'last_closing' => $sum['last_closing']
                ]
            ]);
        } elseif ($action === 'history') {
            $stmt = $pdo->query("SELECT * FROM closing_history ORDER BY tanggal DESC");
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        }
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];

        if ($action === 'open_shift') {
            $kasir = $_SERVER['HTTP_X_USER_NAME'] ?? ($_SESSION['user']['username'] ?? ($input['kasir'] ?? 'kasir'));
            $saldoAwal = isset($input['saldo_awal']) && is_numeric($input['saldo_awal']) ? (float)$input['saldo_awal'] : 0.0;
            if ($saldoAwal < 0) {
                throw new Exception("Kas awal tidak boleh negatif.");
            }
            $catatan = trim((string)($input['catatan'] ?? '')) ?: 'Buka Toko / Kas Awal Laci';
            $nowStr = date('Y-m-d H:i:s');

            $activeShift = getActiveShift($pdo);
            if ($activeShift) {
                // Perbarui kas awal shift yang sedang terbuka jika kasir mengubahnya
                $up = $pdo->prepare("UPDATE kasir_shifts SET saldo_awal = ?, catatan = ?, kasir = ? WHERE id = ?");
                $up->execute([$saldoAwal, $catatan, $kasir, $activeShift['id']]);
                $shiftId = $activeShift['id'];
                $openedAt = $activeShift['opened_at'];
            } else {
                $ins = $pdo->prepare("INSERT INTO kasir_shifts (opened_at, kasir, saldo_awal, catatan, status) VALUES (?, ?, ?, ?, 'OPEN')");
                $ins->execute([$nowStr, $kasir, $saldoAwal, $catatan]);
                $shiftId = $pdo->lastInsertId();
                $openedAt = $nowStr;
            }

            echo json_encode([
                'status' => 'success',
                'message' => 'Shift toko berhasil dibuka.',
                'data' => [
                    'id' => $shiftId,
                    'opened_at' => $openedAt,
                    'kasir' => $kasir,
                    'saldo_awal' => $saldoAwal,
                    'catatan' => $catatan,
                    'status' => 'OPEN'
                ]
            ]);
            exit;
        }

        $sum = getClosingSummaryData($pdo);

        $kasir = $_SERVER['HTTP_X_USER_NAME'] ?? ($_SESSION['user']['username'] ?? ($input['kasir'] ?? 'kasir'));
        $saldoAwal = isset($input['saldo_awal']) && is_numeric($input['saldo_awal']) ? (float)$input['saldo_awal'] : $sum['saldo_awal'];
        $txCount = isset($input['transaksi_count']) ? (int)$input['transaksi_count'] : $sum['count'];
        $totalPenjualan = isset($input['total_penjualan']) ? (float)$input['total_penjualan'] : $sum['total_penjualan'];
        $totalTunai = isset($input['total_tunai']) ? (float)$input['total_tunai'] : $sum['tunai'];
        $totalNonTunai = isset($input['total_non_tunai']) ? (float)$input['total_non_tunai'] : $sum['non_tunai'];
        $saldoFisik = (float)($input['saldo_fisik'] ?? 0);
        $expectedCash = $saldoAwal + $totalTunai;
        $selisih = $saldoFisik - $expectedCash;
        $catatan = trim((string)($input['catatan'] ?? '-')) ?: '-';

        if (abs($selisih) < 0.01) {
            $status = 'SESUAI';
            $selisih = 0;
        } elseif ($selisih > 0) {
            $status = 'LEBIH';
        } else {
            $status = 'KURANG';
        }

        $nowStr = date('Y-m-d H:i:s');
        $hasSaldoAwalCol = false;
        try {
            $hasSaldoAwalCol = (bool)$pdo->query("SHOW COLUMNS FROM `closing_history` LIKE 'saldo_awal'")->fetch();
        } catch (Throwable $ignored) {}

        if ($hasSaldoAwalCol) {
            $stmt = $pdo->prepare("INSERT INTO closing_history (tanggal, kasir, transaksi_count, total_penjualan, total_tunai, total_non_tunai, saldo_awal, saldo_fisik, selisih, catatan, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $nowStr, $kasir, $txCount, $totalPenjualan, $totalTunai, $totalNonTunai,
                $saldoAwal, $saldoFisik, $selisih, $catatan, $status
            ]);
        } else {
            $stmt = $pdo->prepare("INSERT INTO closing_history (tanggal, kasir, transaksi_count, total_penjualan, total_tunai, total_non_tunai, saldo_fisik, selisih, catatan, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $nowStr, $kasir, $txCount, $totalPenjualan, $totalTunai, $totalNonTunai,
                $saldoFisik, $selisih, $catatan, $status
            ]);
        }

        $newId = $pdo->lastInsertId();

        // Tutup semua shift OPEN
        try {
            $pdo->prepare("UPDATE kasir_shifts SET status = 'CLOSED', closed_at = ?, closing_id = ? WHERE status = 'OPEN'")
                ->execute([$nowStr, $newId]);
        } catch (Throwable $ignored) {}

        echo json_encode([
            'status' => 'success',
            'message' => 'Closing saved successfully.',
            'data' => [
                'id' => $newId,
                'tanggal' => $nowStr,
                'kasir' => $kasir,
                'saldo_awal' => $saldoAwal,
                'transaksi_count' => $txCount,
                'total_penjualan' => $totalPenjualan,
                'saldo_sistem' => $totalTunai,
                'saldo_non_tunai' => $totalNonTunai,
                'expected_cash' => $expectedCash,
                'saldo_fisik' => $saldoFisik,
                'selisih' => $selisih,
                'status' => $status,
                'catatan' => $catatan
            ]
        ]);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        $id = $_GET['id'] ?? 0;
        $stmt = $pdo->prepare("DELETE FROM closing_history WHERE id = ?");
        $stmt->execute([$id]);
        echo json_encode(['status' => 'success', 'message' => 'Deleted successfully.']);
    }
} catch (Throwable $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
