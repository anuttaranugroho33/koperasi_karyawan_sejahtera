<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'POST' && ($action === 'login' || $action === 'verify' || $action === '')) {
        $raw = file_get_contents('php://input');
        $input = json_decode($raw, true);
        if (!$input) {
            $input = $_POST;
        }

        $nik = trim($input['nik'] ?? $_POST['nik'] ?? $_GET['nik'] ?? '');
        $nama = trim($input['nama'] ?? $_POST['nama'] ?? $_GET['nama'] ?? '');

        if (empty($nik) && empty($nama)) {
            echo json_encode([
                'status' => 'error',
                'message' => 'Silakan masukkan NIK atau Nama Lengkap Anda.'
            ]);
            exit();
        }

        $cleanNik = preg_replace('/[^0-9]/', '', $nik);
        $cleanNama = preg_replace('/\s+/', ' ', trim($nama));

        $member = null;

        // 1. Try match by both NIK and Nama
        if (!empty($cleanNik) && !empty($cleanNama)) {
            $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                FROM members 
                WHERE (nik = :nik OR REPLACE(REPLACE(nik, ' ', ''), '-', '') = :clean_nik) 
                AND LOWER(TRIM(nama)) = LOWER(:nama) 
                LIMIT 1");
            $stmt->execute([
                ':nik' => $nik,
                ':clean_nik' => $cleanNik,
                ':nama' => $cleanNama
            ]);
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        // 2. Try match by NIK only
        if (!$member && !empty($cleanNik)) {
            $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                FROM members 
                WHERE (nik = :nik OR REPLACE(REPLACE(nik, ' ', ''), '-', '') = :clean_nik) 
                LIMIT 1");
            $stmt->execute([
                ':nik' => $nik,
                ':clean_nik' => $cleanNik
            ]);
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        // 3. Try match by Nama only
        if (!$member && !empty($cleanNama)) {
            $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                FROM members 
                WHERE LOWER(TRIM(nama)) = LOWER(:nama) 
                LIMIT 1");
            $stmt->execute([':nama' => $cleanNama]);
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        // 4. Try fuzzy match by Nama
        if (!$member && !empty($cleanNama)) {
            $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                FROM members 
                WHERE LOWER(TRIM(nama)) LIKE LOWER(:nama) 
                LIMIT 1");
            $stmt->execute([':nama' => '%' . $cleanNama . '%']);
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        // 5. Smart fallback: jika kolom NIK dan Nama terbalik diinput pengguna
        if (!$member) {
            $swappedNik = preg_replace('/[^0-9]/', '', $nama);
            $swappedNama = preg_replace('/\s+/', ' ', trim($nik));
            if (!empty($swappedNik)) {
                $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                    FROM members 
                    WHERE (nik = :nik OR REPLACE(REPLACE(nik, ' ', ''), '-', '') = :clean_nik) 
                    LIMIT 1");
                $stmt->execute([':nik' => $nama, ':clean_nik' => $swappedNik]);
                $member = $stmt->fetch(PDO::FETCH_ASSOC);
            }
            if (!$member && !empty($swappedNama) && preg_match('/[a-zA-Z]/', $swappedNama)) {
                $stmt = $pdo->prepare("SELECT id, nik, nama, gender, telp, alamat, poin, simpanan_pokok, simpanan_wajib, simpanan_sukarela, tanggal_daftar 
                    FROM members 
                    WHERE LOWER(TRIM(nama)) LIKE LOWER(:nama) 
                    LIMIT 1");
                $stmt->execute([':nama' => '%' . $swappedNama . '%']);
                $member = $stmt->fetch(PDO::FETCH_ASSOC);
            }
        }

        if (!$member) {
            echo json_encode([
                'status' => 'error',
                'message' => 'Data anggota tidak ditemukan. Pastikan NIK atau Nama Lengkap sudah sesuai dengan yang terdaftar di Koperasi.'
            ]);
            exit();
        }

        echo json_encode([
            'status' => 'success',
            'data' => $member
        ]);
        exit();

    } elseif ($method === 'GET' && $action === 'savings') {
        $memberId = (int)($_GET['member_id'] ?? 0);
        if (!$memberId) throw new Exception("Member ID required");

        $stmt = $pdo->prepare("SELECT id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal FROM savings_mutasi WHERE member_id = ? ORDER BY tanggal DESC LIMIT 20");
        $stmt->execute([$memberId]);
        $savings = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $savings]);
        exit();

    } elseif ($method === 'GET' && $action === 'transactions') {
        $memberId = (int)($_GET['member_id'] ?? 0);
        if (!$memberId) throw new Exception("Member ID required");

        $stmt = $pdo->prepare("SELECT id, tanggal, total, bayar, kembalian, metode FROM transaksi WHERE member_id = ? ORDER BY tanggal DESC LIMIT 20");
        $stmt->execute([$memberId]);
        $transactions = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $transactions]);
        exit();

    } elseif ($method === 'GET' && $action === 'kendali') {
        $memberId = (int)($_GET['member_id'] ?? 0);
        $year = (int)($_GET['year'] ?? date('Y'));
        if (!$memberId) throw new Exception("Member ID required");

        $stmt = $pdo->prepare("SELECT bulan, nominal, tanggal, keterangan FROM savings_mutasi WHERE member_id = ? AND jenis = 'wajib' AND tahun = ? ORDER BY bulan ASC");
        $stmt->execute([$memberId, $year]);
        $wajibLogs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $wajibLogs]);
        exit();

    } elseif ($method === 'GET' && $action === 'catalog') {
        $stmt = $pdo->query("SELECT id, nama, kategori, harga_jual as harga, stok FROM produk WHERE stok >= 0 ORDER BY nama ASC");
        $catalog = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $catalog]);
        exit();

    } elseif ($method === 'POST' && $action === 'update_profile') {
        $input = json_decode(file_get_contents('php://input'), true);
        $memberId = (int)($input['member_id'] ?? 0);
        $telp = trim($input['telp'] ?? '');
        $alamat = trim($input['alamat'] ?? '');
        $gender = trim($input['gender'] ?? 'L');

        if (!$memberId) throw new Exception("Member ID required");

        $stmt = $pdo->prepare("UPDATE members SET telp = :telp, alamat = :alamat, gender = :gender WHERE id = :id");
        $stmt->execute([
            ':telp' => $telp,
            ':alamat' => $alamat,
            ':gender' => $gender,
            ':id' => $memberId
        ]);

        echo json_encode(['status' => 'success', 'message' => 'Profil berhasil diperbarui']);
        exit();

    } elseif ($method === 'GET' && $action === 'loans') {
        $memberId = (int)($_GET['member_id'] ?? 0);
        if (!$memberId) throw new Exception("Member ID required");

        $stmt = $pdo->prepare("SELECT id, kode_pinjaman, nominal, tenor_bulan, bunga_persen, jenis_bunga, total_bayar, angsuran_per_bulan, sisa_pokok, sisa_tagihan, keperluan, status, tanggal_pengajuan, tanggal_cair FROM pinjaman WHERE member_id = ? ORDER BY id DESC");
        $stmt->execute([$memberId]);
        $loans = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $loans]);
        exit();

    } elseif ($method === 'GET' && ($action === 'store_info' || $action === 'branding')) {
        $stmt = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('nama_koperasi', 'logo', 'telepon', 'alamat')");
        $settings = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

        if (empty($settings['nama_koperasi'])) {
            $settings['nama_koperasi'] = 'Koperasi Konsumen Karyawan APP Abadi';
        }

        echo json_encode([
            'status' => 'success',
            'data' => [
                'nama_koperasi' => $settings['nama_koperasi'],
                'telepon' => $settings['telepon'] ?? '',
                'alamat' => $settings['alamat'] ?? '',
                'logo' => $settings['logo'] ?? ''
            ]
        ]);
        exit();

    } else {
        throw new Exception("Invalid request or action");
    }

} catch (Exception $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    exit();
}