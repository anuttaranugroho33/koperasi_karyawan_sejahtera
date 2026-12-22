<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role, X-Tenant-Subdomain');

require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $year = (int)($_GET['year'] ?? date('Y'));
        if ($year <= 0) {
            $year = (int)date('Y');
        }

        $stmt = $pdo->query("SELECT COALESCE(SUM(simpanan_pokok + simpanan_wajib + simpanan_sukarela), 0) FROM members");
        $simpanan_anggota = (float) $stmt->fetchColumn();

        $stmt = $pdo->query("SELECT COALESCE(setting_value, 0) FROM settings WHERE setting_key='modal_awal'");
        $modal_awal = (float) $stmt->fetchColumn();

        $stmt = $pdo->query("SELECT COALESCE(SUM(total), 0) FROM purchases WHERE status='Hutang'");
        $hutang_dagang = (float) $stmt->fetchColumn();

        // Laba Ditahan / Akumulasi SHU Tahun Lalu (sebelum tahun buku terpilih)
        $stmt = $pdo->prepare("SELECT COALESCE(SUM(total), 0) FROM transaksi WHERE YEAR(tanggal) < ?");
        $stmt->execute([$year]);
        $prev_omzet = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(ti.harga_beli * ti.qty), 0) FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE YEAR(t.tanggal) < ?");
        $stmt->execute([$year]);
        $prev_hpp = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(nominal), 0) FROM pengeluaran WHERE YEAR(tanggal) < ?");
        $stmt->execute([$year]);
        $prev_beban = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(bunga), 0) FROM angsuran_pinjaman WHERE status = 'lunas' AND YEAR(tanggal_bayar) < ?");
        $stmt->execute([$year]);
        $prev_bunga = (float) $stmt->fetchColumn();

        $laba_ditahan = $prev_omzet - $prev_hpp - $prev_beban + $prev_bunga;

        // Laba Bersih Tahun Buku Berjalan ($year)
        $stmt = $pdo->prepare("SELECT COALESCE(SUM(total), 0) FROM transaksi WHERE YEAR(tanggal) = ?");
        $stmt->execute([$year]);
        $omzet = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(ti.harga_beli * ti.qty), 0) FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE YEAR(t.tanggal) = ?");
        $stmt->execute([$year]);
        $hpp = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(nominal), 0) FROM pengeluaran WHERE YEAR(tanggal) = ?");
        $stmt->execute([$year]);
        $beban = (float) $stmt->fetchColumn();

        $stmt = $pdo->prepare("SELECT COALESCE(SUM(bunga), 0) FROM angsuran_pinjaman WHERE status = 'lunas' AND YEAR(tanggal_bayar) = ?");
        $stmt->execute([$year]);
        $pendapatan_bunga = (float) $stmt->fetchColumn();

        $laba_bersih = $omzet - $hpp - $beban + $pendapatan_bunga;

        $total_pasiva = $simpanan_anggota + $modal_awal + $hutang_dagang + $laba_ditahan + $laba_bersih;

        $stmt = $pdo->query("SELECT COALESCE(SUM(stok * harga_beli), 0) FROM produk");
        $persediaan = (float) $stmt->fetchColumn();

        $piutang_pinjaman = (float) $pdo->query("SELECT COALESCE(SUM(sisa_pokok), 0) FROM pinjaman WHERE status = 'active'")->fetchColumn();
        $piutang_kredit = (float) $pdo->query("SELECT COALESCE(SUM(total), 0) FROM transaksi WHERE metode IN ('Potong Gaji', 'Kredit') AND COALESCE(payroll_settled, 0) = 0")->fetchColumn();

        $kas = $total_pasiva - $persediaan - $piutang_pinjaman - $piutang_kredit;
        $total_aktiva = $kas + $persediaan + $piutang_pinjaman + $piutang_kredit;

        echo json_encode([
            'status' => 'success',
            'data' => [
                'year' => $year,
                'pasiva' => [
                    'simpanan_anggota' => $simpanan_anggota,
                    'modal_awal' => $modal_awal,
                    'hutang_dagang' => $hutang_dagang,
                    'laba_ditahan' => $laba_ditahan,
                    'laba_bersih' => $laba_bersih,
                    'total_pasiva' => $total_pasiva
                ],
                'aktiva' => [
                    'persediaan' => $persediaan,
                    'piutang_pinjaman' => $piutang_pinjaman,
                    'piutang_kredit' => $piutang_kredit,
                    'kas' => $kas,
                    'total_aktiva' => $total_aktiva
                ],
                'is_balanced' => true
            ]
        ]);
    }
} catch (Exception $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}