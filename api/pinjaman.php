<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id = isset($_GET['id']) ? (int)$_GET['id'] : null;

function calculateLoanSchedule($nominal, $tenor, $bungaPersen, $jenisBunga = 'flat', $startDate = null) {
    $nominal = (float)$nominal;
    $tenor = max(1, (int)$tenor);
    $bungaPersen = max(0, (float)$bungaPersen);
    $start = $startDate ? new DateTime($startDate) : new DateTime();

    $schedule = [];
    $totalBunga = 0;
    $pokokPerBulan = round($nominal / $tenor, 2);
    $sisaPokok = $nominal;

    for ($i = 1; $i <= $tenor; $i++) {
        $due = clone $start;
        $due->modify("+{$i} month");

        $pokok = ($i === $tenor) ? round($sisaPokok, 2) : $pokokPerBulan;
        if ($jenisBunga === 'menurun') {
            $bunga = round($sisaPokok * ($bungaPersen / 100), 2);
        } else {
            $bunga = round($nominal * ($bungaPersen / 100), 2);
        }

        $totalAngsuran = round($pokok + $bunga, 2);
        $totalBunga += $bunga;
        $sisaPokok = max(0, round($sisaPokok - $pokok, 2));

        $schedule[] = [
            'angsuran_ke' => $i,
            'jatuh_tempo' => $due->format('Y-m-d'),
            'pokok' => $pokok,
            'bunga' => $bunga,
            'total_angsuran' => $totalAngsuran
        ];
    }

    $totalBayar = round($nominal + $totalBunga, 2);
    $angsuranPertama = $schedule[0]['total_angsuran'] ?? 0;

    return [
        'total_bunga' => round($totalBunga, 2),
        'total_bayar' => $totalBayar,
        'angsuran_per_bulan' => $angsuranPertama,
        'schedule' => $schedule
    ];
}

try {
    if ($method === 'GET') {
        if ($action === 'simulate') {
            $nominal = (float)($_GET['nominal'] ?? 0);
            $tenor = (int)($_GET['tenor'] ?? 1);
            $bunga = (float)($_GET['bunga'] ?? 1.5);
            $jenis = ($_GET['jenis'] ?? 'flat') === 'menurun' ? 'menurun' : 'flat';
            if ($nominal <= 0) throw new Exception('Nominal pinjaman harus lebih dari 0.');
            $calc = calculateLoanSchedule($nominal, $tenor, $bunga, $jenis);
            echo json_encode(['status' => 'success', 'data' => $calc]);
            exit;
        }

        if ($id) {
            $stmt = $pdo->prepare("
                SELECT p.*, m.nik, m.nip, m.nama AS member_nama, m.departemen, m.jabatan, m.telp
                FROM pinjaman p
                JOIN members m ON p.member_id = m.id
                WHERE p.id = :id
            ");
            $stmt->execute([':id' => $id]);
            $loan = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$loan) throw new Exception('Data pinjaman tidak ditemukan.');

            $stmtAng = $pdo->prepare("SELECT * FROM angsuran_pinjaman WHERE pinjaman_id = :pid ORDER BY angsuran_ke ASC");
            $stmtAng->execute([':pid' => $id]);
            $loan['angsuran'] = $stmtAng->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode(['status' => 'success', 'data' => $loan]);
            exit;
        }

        $statusFilter = $_GET['status'] ?? '';
        $memberFilter = isset($_GET['member_id']) ? (int)$_GET['member_id'] : 0;

        $sql = "
            SELECT p.*, m.nik, m.nip, m.nama AS member_nama, m.departemen, m.jabatan
            FROM pinjaman p
            JOIN members m ON p.member_id = m.id
            WHERE 1=1
        ";
        $params = [];
        if ($statusFilter !== '') {
            $sql .= " AND p.status = :status";
            $params[':status'] = $statusFilter;
        }
        if ($memberFilter > 0) {
            $sql .= " AND p.member_id = :member_id";
            $params[':member_id'] = $memberFilter;
        }
        $sql .= " ORDER BY p.id DESC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $loans = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $summary = [
            'total_pinjaman_aktif' => 0,
            'total_sisa_pokok' => 0,
            'total_sisa_tagihan' => 0,
            'pending_count' => 0,
            'active_count' => 0,
            'paid_off_count' => 0
        ];
        foreach ($loans as $l) {
            if ($l['status'] === 'pending') $summary['pending_count']++;
            if ($l['status'] === 'active') {
                $summary['active_count']++;
                $summary['total_pinjaman_aktif'] += (float)$l['nominal'];
                $summary['total_sisa_pokok'] += (float)$l['sisa_pokok'];
                $summary['total_sisa_tagihan'] += (float)$l['sisa_tagihan'];
            }
            if ($l['status'] === 'paid_off') $summary['paid_off_count']++;
        }

        echo json_encode(['status' => 'success', 'data' => $loans, 'summary' => $summary]);
        exit;
    }

    if ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];
        $currentUser = $_SESSION['user']['username'] ?? ($_SERVER['HTTP_X_USER_NAME'] ?? 'admin');

        if ($action === 'approve' && $id) {
            $pdo->beginTransaction();
            $stmt = $pdo->prepare("SELECT * FROM pinjaman WHERE id = :id FOR UPDATE");
            $stmt->execute([':id' => $id]);
            $loan = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$loan) throw new Exception('Pinjaman tidak ditemukan.');
            if ($loan['status'] !== 'pending') throw new Exception('Hanya pengajuan berstatus pending yang bisa disetujui.');

            $calc = calculateLoanSchedule($loan['nominal'], $loan['tenor_bulan'], $loan['bunga_persen'], $loan['jenis_bunga']);

            $up = $pdo->prepare("
                UPDATE pinjaman
                SET status = 'active',
                    total_bunga = :tb,
                    total_bayar = :tbayar,
                    angsuran_per_bulan = :apb,
                    sisa_pokok = :sp,
                    sisa_tagihan = :st,
                    tanggal_disetujui = NOW(),
                    tanggal_cair = NOW(),
                    disetujui_oleh = :oleh
                WHERE id = :id
            ");
            $up->execute([
                ':tb' => $calc['total_bunga'],
                ':tbayar' => $calc['total_bayar'],
                ':apb' => $calc['angsuran_per_bulan'],
                ':sp' => $loan['nominal'],
                ':st' => $calc['total_bayar'],
                ':oleh' => $currentUser,
                ':id' => $id
            ]);

            $insAng = $pdo->prepare("
                INSERT INTO angsuran_pinjaman (pinjaman_id, member_id, angsuran_ke, jatuh_tempo, pokok, bunga, total_angsuran, status)
                VALUES (:pid, :mid, :ke, :jt, :pokok, :bunga, :total, 'belum')
            ");
            foreach ($calc['schedule'] as $row) {
                $insAng->execute([
                    ':pid' => $id,
                    ':mid' => $loan['member_id'],
                    ':ke' => $row['angsuran_ke'],
                    ':jt' => $row['jatuh_tempo'],
                    ':pokok' => $row['pokok'],
                    ':bunga' => $row['bunga'],
                    ':total' => $row['total_angsuran']
                ]);
            }

            $pdo->commit();
            echo json_encode(['status' => 'success', 'message' => 'Pinjaman disetujui & jadwal angsuran dibuat.']);
            exit;
        }

        if ($action === 'reject' && $id) {
            $stmt = $pdo->prepare("UPDATE pinjaman SET status = 'rejected', catatan = :catatan, disetujui_oleh = :oleh WHERE id = :id AND status = 'pending'");
            $stmt->execute([
                ':catatan' => $input['catatan'] ?? 'Ditolak oleh pengurus',
                ':oleh' => $currentUser,
                ':id' => $id
            ]);
            echo json_encode(['status' => 'success', 'message' => 'Pengajuan pinjaman ditolak.']);
            exit;
        }

        if ($action === 'pay_installment') {
            $installmentId = (int)($input['installment_id'] ?? 0);
            $metodeBayar = in_array($input['metode_bayar'] ?? 'Tunai', ['Tunai', 'Transfer', 'Potong Gaji'], true)
                ? $input['metode_bayar'] : 'Tunai';
            if (!$installmentId) throw new Exception('installment_id wajib diisi.');

            $pdo->beginTransaction();
            $stmt = $pdo->prepare("SELECT * FROM angsuran_pinjaman WHERE id = :id FOR UPDATE");
            $stmt->execute([':id' => $installmentId]);
            $ang = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$ang) throw new Exception('Data angsuran tidak ditemukan.');
            if ($ang['status'] === 'lunas') throw new Exception('Angsuran ini sudah lunas.');

            $upAng = $pdo->prepare("UPDATE angsuran_pinjaman SET status = 'lunas', tanggal_bayar = NOW(), metode_bayar = :metode, keterangan = :ket WHERE id = :id");
            $upAng->execute([
                ':metode' => $metodeBayar,
                ':ket' => $input['keterangan'] ?? ('Dibayar via ' . $metodeBayar),
                ':id' => $installmentId
            ]);

            $upLoan = $pdo->prepare("
                UPDATE pinjaman
                SET sisa_pokok = GREATEST(0, sisa_pokok - :pokok),
                    sisa_tagihan = GREATEST(0, sisa_tagihan - :total)
                WHERE id = :pid
            ");
            $upLoan->execute([
                ':pokok' => $ang['pokok'],
                ':total' => $ang['total_angsuran'],
                ':pid' => $ang['pinjaman_id']
            ]);

            $rem = (int)$pdo->query("SELECT COUNT(*) FROM angsuran_pinjaman WHERE pinjaman_id = " . (int)$ang['pinjaman_id'] . " AND status = 'belum'")->fetchColumn();
            if ($rem === 0) {
                $pdo->prepare("UPDATE pinjaman SET status = 'paid_off', sisa_pokok = 0, sisa_tagihan = 0 WHERE id = :pid")
                    ->execute([':pid' => $ang['pinjaman_id']]);
            }

            $pdo->commit();
            echo json_encode(['status' => 'success', 'message' => 'Pembayaran angsuran berhasil dicatat.']);
            exit;
        }

        if ($action === 'payoff' && $id) {
            $metodeBayar = in_array($input['metode_bayar'] ?? 'Tunai', ['Tunai', 'Transfer', 'Potong Gaji'], true)
                ? $input['metode_bayar'] : 'Tunai';

            $pdo->beginTransaction();
            $pdo->prepare("UPDATE angsuran_pinjaman SET status = 'lunas', tanggal_bayar = NOW(), metode_bayar = :metode, keterangan = 'Pelunasan Dipercepat' WHERE pinjaman_id = :pid AND status = 'belum'")
                ->execute([':metode' => $metodeBayar, ':pid' => $id]);
            $pdo->prepare("UPDATE pinjaman SET status = 'paid_off', sisa_pokok = 0, sisa_tagihan = 0 WHERE id = :pid")
                ->execute([':pid' => $id]);
            $pdo->commit();

            echo json_encode(['status' => 'success', 'message' => 'Pinjaman berhasil dilunasi seluruhnya.']);
            exit;
        }

        // Create new loan application
        $memberId = (int)($input['member_id'] ?? 0);
        $nominal = (float)($input['nominal'] ?? 0);
        $tenor = max(1, (int)($input['tenor_bulan'] ?? 1));
        $bunga = isset($input['bunga_persen']) ? (float)$input['bunga_persen'] : 1.5;
        $jenisBunga = ($input['jenis_bunga'] ?? 'flat') === 'menurun' ? 'menurun' : 'flat';
        $biayaAdmin = isset($input['biaya_admin']) ? (float)$input['biaya_admin'] : 0;
        $keperluan = trim($input['keperluan'] ?? '');

        if (!$memberId || $nominal <= 0) {
            throw new Exception('Anggota dan nominal pinjaman wajib diisi.');
        }

        $stmtMem = $pdo->prepare("SELECT id, nama, status_karyawan FROM members WHERE id = :id");
        $stmtMem->execute([':id' => $memberId]);
        $mem = $stmtMem->fetch(PDO::FETCH_ASSOC);
        if (!$mem) throw new Exception('Anggota tidak ditemukan.');
        if (($mem['status_karyawan'] ?? 'aktif') !== 'aktif') {
            throw new Exception("Anggota {$mem['nama']} berstatus {$mem['status_karyawan']}, tidak dapat mengajukan pinjaman.");
        }

        $calc = calculateLoanSchedule($nominal, $tenor, $bunga, $jenisBunga);
        $kode = 'PJM-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));

        $ins = $pdo->prepare("
            INSERT INTO pinjaman (kode_pinjaman, member_id, nominal, tenor_bulan, bunga_persen, jenis_bunga, biaya_admin, total_bunga, total_bayar, angsuran_per_bulan, sisa_pokok, sisa_tagihan, keperluan, status)
            VALUES (:kode, :mid, :nom, :tenor, :bunga, :jenis, :admin, :tbunga, :tbayar, :apb, :sp, :st, :kep, 'pending')
        ");
        $ins->execute([
            ':kode' => $kode,
            ':mid' => $memberId,
            ':nom' => $nominal,
            ':tenor' => $tenor,
            ':bunga' => $bunga,
            ':jenis' => $jenisBunga,
            ':admin' => $biayaAdmin,
            ':tbunga' => $calc['total_bunga'],
            ':tbayar' => $calc['total_bayar'],
            ':apb' => $calc['angsuran_per_bulan'],
            ':sp' => $nominal,
            ':st' => $calc['total_bayar'],
            ':kep' => $keperluan
        ]);

        echo json_encode([
            'status' => 'success',
            'message' => 'Pengajuan pinjaman berhasil dibuat.',
            'data' => ['id' => $pdo->lastInsertId(), 'kode_pinjaman' => $kode]
        ]);
        exit;
    }

    if ($method === 'DELETE' && $id) {
        $stmt = $pdo->prepare("DELETE FROM pinjaman WHERE id = :id AND status IN ('pending', 'rejected')");
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new Exception('Hanya pengajuan berstatus pending atau rejected yang dapat dihapus.');
        }
        echo json_encode(['status' => 'success', 'message' => 'Pengajuan pinjaman dihapus.']);
        exit;
    }
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
