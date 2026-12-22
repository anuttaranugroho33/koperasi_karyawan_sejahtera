<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$bulan = isset($_GET['bulan']) ? (int)$_GET['bulan'] : (int)date('n');
$tahun = isset($_GET['tahun']) ? (int)$_GET['tahun'] : (int)date('Y');

function computePayrollPreview($pdo, $bulan, $tahun) {
    $wajibDefault = (float)($pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'wajib_default'")->fetchColumn() ?: 50000);
    $periodEnd = sprintf('%04d-%02d-%02d', $tahun, $bulan, cal_days_in_month(CAL_GREGORIAN, $bulan, $tahun));

    $members = $pdo->query("SELECT id, nik, nip, nama, departemen, jabatan, status_karyawan FROM members WHERE COALESCE(status_karyawan, 'aktif') = 'aktif' ORDER BY nama ASC")->fetchAll(PDO::FETCH_ASSOC);

    $stmtWajibPaid = $pdo->prepare("SELECT DISTINCT member_id FROM savings_mutasi WHERE jenis = 'wajib' AND aksi = 'setor' AND bulan = :b AND tahun = :t");
    $stmtWajibPaid->execute([':b' => $bulan, ':t' => $tahun]);
    $wajibPaidSet = array_flip($stmtWajibPaid->fetchAll(PDO::FETCH_COLUMN));

    $stmtAng = $pdo->prepare("
        SELECT a.member_id, SUM(a.total_angsuran) AS total_ang
        FROM angsuran_pinjaman a
        JOIN pinjaman p ON a.pinjaman_id = p.id
        WHERE a.status = 'belum' AND p.status = 'active' AND a.jatuh_tempo <= :end_date
        GROUP BY a.member_id
    ");
    $stmtAng->execute([':end_date' => $periodEnd]);
    $angMap = $stmtAng->fetchAll(PDO::FETCH_KEY_PAIR);

    $stmtKredit = $pdo->prepare("
        SELECT member_id, SUM(total) AS total_kredit
        FROM transaksi
        WHERE member_id IS NOT NULL
          AND metode IN ('Potong Gaji', 'Kredit')
          AND COALESCE(payroll_settled, 0) = 0
          AND DATE(tanggal) <= :end_date
        GROUP BY member_id
    ");
    $stmtKredit->execute([':end_date' => $periodEnd]);
    $kreditMap = $stmtKredit->fetchAll(PDO::FETCH_KEY_PAIR);

    $items = [];
    $totals = [
        'simpanan_wajib' => 0,
        'angsuran_pinjaman' => 0,
        'kredit_toko' => 0,
        'total_potongan' => 0
    ];

    foreach ($members as $m) {
        $mid = (int)$m['id'];
        $wajib = isset($wajibPaidSet[$mid]) ? 0 : $wajibDefault;
        $ang = (float)($angMap[$mid] ?? 0);
        $kredit = (float)($kreditMap[$mid] ?? 0);
        $total = $wajib + $ang + $kredit;

        if ($total <= 0) continue;

        $items[] = [
            'member_id' => $mid,
            'nik' => $m['nik'],
            'nip' => $m['nip'] ?: '-',
            'nama' => $m['nama'],
            'departemen' => $m['departemen'] ?: '-',
            'simpanan_wajib' => $wajib,
            'angsuran_pinjaman' => $ang,
            'kredit_toko' => $kredit,
            'total_potongan' => $total,
            'status' => 'pending'
        ];

        $totals['simpanan_wajib'] += $wajib;
        $totals['angsuran_pinjaman'] += $ang;
        $totals['kredit_toko'] += $kredit;
        $totals['total_potongan'] += $total;
    }

    return ['items' => $items, 'totals' => $totals, 'period_end' => $periodEnd];
}

try {
    if ($method === 'GET') {
        $stmtBatch = $pdo->prepare("SELECT * FROM payroll_batches WHERE bulan = :b AND tahun = :t LIMIT 1");
        $stmtBatch->execute([':b' => $bulan, ':t' => $tahun]);
        $batch = $stmtBatch->fetch(PDO::FETCH_ASSOC);

        if ($batch && $batch['status'] === 'confirmed') {
            $stmtItems = $pdo->prepare("
                SELECT pi.*, m.nik, COALESCE(m.nip, '-') AS nip, m.nama, COALESCE(m.departemen, '-') AS departemen
                FROM payroll_items pi
                JOIN members m ON pi.member_id = m.id
                WHERE pi.batch_id = :bid
                ORDER BY m.nama ASC
            ");
            $stmtItems->execute([':bid' => $batch['id']]);
            $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode([
                'status' => 'success',
                'batch_status' => 'confirmed',
                'batch' => $batch,
                'items' => $items,
                'totals' => [
                    'simpanan_wajib' => (float)$batch['total_simpanan_wajib'],
                    'angsuran_pinjaman' => (float)$batch['total_angsuran_pinjaman'],
                    'kredit_toko' => (float)$batch['total_kredit_toko'],
                    'total_potongan' => (float)$batch['total_potongan']
                ]
            ]);
            exit;
        }

        $preview = computePayrollPreview($pdo, $bulan, $tahun);
        echo json_encode([
            'status' => 'success',
            'batch_status' => 'draft',
            'bulan' => $bulan,
            'tahun' => $tahun,
            'items' => $preview['items'],
            'totals' => $preview['totals']
        ]);
        exit;
    }

    if ($method === 'POST' && $action === 'confirm') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];
        $bulan = (int)($input['bulan'] ?? $bulan);
        $tahun = (int)($input['tahun'] ?? $tahun);
        $currentUser = $_SESSION['user']['username'] ?? ($_SERVER['HTTP_X_USER_NAME'] ?? 'admin');

        $stmtCheck = $pdo->prepare("SELECT id, status FROM payroll_batches WHERE bulan = :b AND tahun = :t LIMIT 1");
        $stmtCheck->execute([':b' => $bulan, ':t' => $tahun]);
        $existing = $stmtCheck->fetch(PDO::FETCH_ASSOC);
        if ($existing && $existing['status'] === 'confirmed') {
            throw new Exception("Potong gaji periode {$bulan}/{$tahun} sudah pernah dikonfirmasi.");
        }

        $preview = computePayrollPreview($pdo, $bulan, $tahun);
        if (empty($preview['items'])) {
            throw new Exception("Tidak ada tagihan potong gaji untuk periode {$bulan}/{$tahun}.");
        }

        $periodEnd = $preview['period_end'];

        $pdo->beginTransaction();

        if ($existing) {
            $pdo->prepare("DELETE FROM payroll_batches WHERE id = :id")->execute([':id' => $existing['id']]);
        }

        $insBatch = $pdo->prepare("
            INSERT INTO payroll_batches (bulan, tahun, total_simpanan_wajib, total_angsuran_pinjaman, total_kredit_toko, total_potongan, status, created_by, confirmed_at)
            VALUES (:b, :t, :sw, :ap, :kt, :tot, 'confirmed', :user, NOW())
        ");
        $insBatch->execute([
            ':b' => $bulan,
            ':t' => $tahun,
            ':sw' => $preview['totals']['simpanan_wajib'],
            ':ap' => $preview['totals']['angsuran_pinjaman'],
            ':kt' => $preview['totals']['kredit_toko'],
            ':tot' => $preview['totals']['total_potongan'],
            ':user' => $currentUser
        ]);
        $batchId = (int)$pdo->lastInsertId();

        $insItem = $pdo->prepare("
            INSERT INTO payroll_items (batch_id, member_id, simpanan_wajib, angsuran_pinjaman, kredit_toko, total_potongan, status)
            VALUES (:bid, :mid, :sw, :ap, :kt, :tot, 'paid')
        ");

        $insWajib = $pdo->prepare("
            INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal)
            VALUES (:mid, 'setor', 'wajib', :nom, :b, :t, :ket, NOW())
        ");
        $upMemberWajib = $pdo->prepare("UPDATE members SET simpanan_wajib = simpanan_wajib + :nom WHERE id = :mid");

        $selDueAng = $pdo->prepare("
            SELECT a.* FROM angsuran_pinjaman a
            JOIN pinjaman p ON a.pinjaman_id = p.id
            WHERE a.member_id = :mid AND a.status = 'belum' AND p.status = 'active' AND a.jatuh_tempo <= :end_date
        ");
        $upAng = $pdo->prepare("UPDATE angsuran_pinjaman SET status = 'lunas', tanggal_bayar = NOW(), metode_bayar = 'Potong Gaji', keterangan = :ket WHERE id = :id");
        $upLoan = $pdo->prepare("UPDATE pinjaman SET sisa_pokok = GREATEST(0, sisa_pokok - :pokok), sisa_tagihan = GREATEST(0, sisa_tagihan - :total) WHERE id = :pid");
        $upKredit = $pdo->prepare("UPDATE transaksi SET payroll_settled = 1 WHERE member_id = :mid AND metode IN ('Potong Gaji', 'Kredit') AND COALESCE(payroll_settled, 0) = 0 AND DATE(tanggal) <= :end_date");

        foreach ($preview['items'] as $item) {
            $mid = (int)$item['member_id'];
            $insItem->execute([
                ':bid' => $batchId,
                ':mid' => $mid,
                ':sw' => $item['simpanan_wajib'],
                ':ap' => $item['angsuran_pinjaman'],
                ':kt' => $item['kredit_toko'],
                ':tot' => $item['total_potongan']
            ]);

            if ($item['simpanan_wajib'] > 0) {
                $insWajib->execute([
                    ':mid' => $mid,
                    ':nom' => $item['simpanan_wajib'],
                    ':b' => $bulan,
                    ':t' => $tahun,
                    ':ket' => "Potong Gaji {$bulan}/{$tahun}"
                ]);
                $upMemberWajib->execute([':nom' => $item['simpanan_wajib'], ':mid' => $mid]);
            }

            if ($item['angsuran_pinjaman'] > 0) {
                $selDueAng->execute([':mid' => $mid, ':end_date' => $periodEnd]);
                $dueRows = $selDueAng->fetchAll(PDO::FETCH_ASSOC);
                $touchedLoans = [];
                foreach ($dueRows as $dr) {
                    $upAng->execute([':ket' => "Potong Gaji {$bulan}/{$tahun}", ':id' => $dr['id']]);
                    $upLoan->execute([':pokok' => $dr['pokok'], ':total' => $dr['total_angsuran'], ':pid' => $dr['pinjaman_id']]);
                    $touchedLoans[(int)$dr['pinjaman_id']] = true;
                }
                foreach (array_keys($touchedLoans) as $pid) {
                    $rem = (int)$pdo->query("SELECT COUNT(*) FROM angsuran_pinjaman WHERE pinjaman_id = {$pid} AND status = 'belum'")->fetchColumn();
                    if ($rem === 0) {
                        $pdo->prepare("UPDATE pinjaman SET status = 'paid_off', sisa_pokok = 0, sisa_tagihan = 0 WHERE id = :pid")->execute([':pid' => $pid]);
                    }
                }
            }

            if ($item['kredit_toko'] > 0) {
                $upKredit->execute([':mid' => $mid, ':end_date' => $periodEnd]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => "Potong gaji periode {$bulan}/{$tahun} berhasil dikonfirmasi!"]);
        exit;
    }
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
