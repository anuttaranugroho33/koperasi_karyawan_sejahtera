<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

$action = $_GET['action'] ?? '';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'summary') {
            $stmt = $pdo->query("SELECT SUM(total) as total_omzet, COUNT(*) as total_transaksi FROM transaksi WHERE DATE(tanggal) = CURDATE()");
            $transaksi = $stmt->fetch(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT COUNT(*) as total_produk FROM produk");
            $produk = $stmt->fetch(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT SUM((ti.harga_jual - ti.harga_beli) * ti.qty) as total_laba FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE DATE(t.tanggal) = CURDATE()");
            $laba = $stmt->fetch(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT SUM(nominal) as total_beban FROM pengeluaran WHERE tanggal = CURDATE()");
            $beban = $stmt->fetch(PDO::FETCH_ASSOC);

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'total_omzet' => $transaksi['total_omzet'] ?? 0,
                    'total_transaksi' => $transaksi['total_transaksi'] ?? 0,
                    'total_produk' => $produk['total_produk'] ?? 0,
                    'total_laba' => $laba['total_laba'] ?? 0,
                    'total_beban' => $beban['total_beban'] ?? 0
                ]
            ]);
        } elseif ($action === 'charts') {
            // sales_7days
            $stmt = $pdo->query("SELECT DATE(tanggal) as date, SUM(total) as total FROM transaksi WHERE tanggal >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) GROUP BY DATE(tanggal) ORDER BY date ASC");
            $sales_7days = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // top5_stock
            $stmt = $pdo->query("SELECT nama, stok FROM produk ORDER BY stok DESC LIMIT 5");
            $top5_stock = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // top5_sold
            $stmt = $pdo->query("SELECT p.nama, SUM(ti.qty) as qty FROM transaksi_items ti JOIN produk p ON ti.produk_id = p.id GROUP BY p.id ORDER BY qty DESC LIMIT 5");
            $top5_sold = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // peak_hours
            $stmt = $pdo->query("SELECT HOUR(tanggal) as hour, COUNT(*) as count FROM transaksi WHERE DATE(tanggal) = CURDATE() GROUP BY HOUR(tanggal)");
            $hours = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $peak_hours = array_fill(0, 24, 0);
            foreach ($hours as $h) {
                $peak_hours[$h['hour']] = (int)$h['count'];
            }

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'sales_7days' => $sales_7days,
                    'top5_stock' => $top5_stock,
                    'top5_sold' => $top5_sold,
                    'peak_hours' => $peak_hours
                ]
            ]);
        } elseif ($action === 'alerts') {
            $stmt = $pdo->query("SELECT id, nama, stok FROM produk WHERE stok < 10 AND stok > 0 ORDER BY stok ASC");
            $low_stock = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT id, nama, stok FROM produk WHERE stok <= 0 ORDER BY stok ASC");
            $out_of_stock = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT id, nama, expired_date FROM produk WHERE expired_date IS NOT NULL AND expired_date <= CURDATE()");
            $expired = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $stmt = $pdo->query("SELECT id, nama, expired_date FROM produk WHERE expired_date IS NOT NULL AND expired_date > CURDATE() AND expired_date <= DATE_ADD(CURDATE(), INTERVAL 90 DAY)");
            $near_expired = $stmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'low_stock' => $low_stock,
                    'out_of_stock' => $out_of_stock,
                    'expired' => $expired,
                    'near_expired' => $near_expired
                ]
            ]);
        } elseif ($action === 'recent') {
            $stmt = $pdo->query("SELECT t.*, m.nama as member_nama FROM transaksi t LEFT JOIN members m ON t.member_id = m.id ORDER BY t.id DESC LIMIT 5");
            $recent = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['status' => 'success', 'data' => $recent]);
        } elseif ($action === 'financial_health') {
            $month = $_GET['month'] ?? date('m');
            $year = $_GET['year'] ?? date('Y');

            $stmt = $pdo->prepare("SELECT SUM(total) as omzet FROM transaksi WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?");
            $stmt->execute([$month, $year]);
            $omzet = $stmt->fetchColumn() ?? 0;

            $stmt = $pdo->prepare("SELECT SUM(ti.harga_beli * ti.qty) as hpp FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE MONTH(t.tanggal) = ? AND YEAR(t.tanggal) = ?");
            $stmt->execute([$month, $year]);
            $hpp = $stmt->fetchColumn() ?? 0;

            $stmt = $pdo->prepare("SELECT SUM(nominal) as beban FROM pengeluaran WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?");
            $stmt->execute([$month, $year]);
            $beban = $stmt->fetchColumn() ?? 0;

            $laba_bersih = $omzet - $hpp - $beban;

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'omzet' => $omzet,
                    'hpp' => $hpp,
                    'beban' => $beban,
                    'laba_bersih' => $laba_bersih
                ]
            ]);
        }
    }
} catch (Exception $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
