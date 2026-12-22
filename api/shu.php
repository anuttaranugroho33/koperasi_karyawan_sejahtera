<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role, X-Tenant-Subdomain');

require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

$action = $_GET['action'] ?? '';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];
        if ($action === 'calculate' || $action === 'save') {
            $year = (int)($input['periode'] ?? date('Y'));
            if ($year <= 2000) {
                $year = (int)date('Y');
            }
            $basisUsaha = (($input['basis_usaha'] ?? 'transaksi_tahun') === 'poin_akumulasi')
                ? 'poin_akumulasi'
                : 'transaksi_tahun';

            $alokasi = $input['alokasi'] ?? [
                'jasa_modal' => 20,
                'jasa_usaha' => 25,
                'cadangan' => 25,
                'pengurus' => 15,
                'sosial' => 15
            ];

            // If client provides explicit laba (>= 0), use it; else calculate from DB for $year
            if (isset($input['laba']) && $input['laba'] !== '' && is_numeric($input['laba']) && (float)$input['laba'] >= 0) {
                $laba_bersih = (float)$input['laba'];
            } else {
                $stmt = $pdo->prepare("SELECT COALESCE(SUM(total), 0) FROM transaksi WHERE YEAR(tanggal) = ?");
                $stmt->execute([$year]);
                $omzet = (float) $stmt->fetchColumn();

                $stmt = $pdo->prepare("SELECT COALESCE(SUM(ti.harga_beli * ti.qty), 0) FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE YEAR(t.tanggal) = ?");
                $stmt->execute([$year]);
                $hpp = (float) $stmt->fetchColumn();

                $stmt = $pdo->prepare("SELECT COALESCE(SUM(nominal), 0) FROM pengeluaran WHERE YEAR(tanggal) = ? AND COALESCE(kategori, '') != 'Belanja Barang'");
                $stmt->execute([$year]);
                $beban = (float) $stmt->fetchColumn();

                $stmt = $pdo->prepare("SELECT COALESCE(SUM(bunga), 0) FROM angsuran_pinjaman WHERE status = 'lunas' AND YEAR(tanggal_bayar) = ?");
                $stmt->execute([$year]);
                $bungaPinjaman = (float) $stmt->fetchColumn();

                $laba_bersih = max(0, $omzet - $hpp - $beban + $bungaPinjaman);
            }

            $p_modal = (float)($alokasi['jasa_modal'] ?? 20);
            $p_usaha = (float)($alokasi['jasa_usaha'] ?? 25);
            $p_cadangan = (float)($alokasi['cadangan'] ?? 25);
            $p_pengurus = (float)($alokasi['pengurus'] ?? 15);
            $p_sosial = (float)($alokasi['sosial'] ?? 15);

            $breakdown = [
                'jasa_modal' => $laba_bersih * ($p_modal / 100),
                'jasa_usaha' => $laba_bersih * ($p_usaha / 100),
                'cadangan' => $laba_bersih * ($p_cadangan / 100),
                'pengurus' => $laba_bersih * ($p_pengurus / 100),
                'sosial' => $laba_bersih * ($p_sosial / 100)
            ];

            // Distribute to all members
            $stmt = $pdo->query("SELECT id, nik, nama, (simpanan_pokok + simpanan_wajib) as simpanan, poin FROM members ORDER BY nama ASC");
            $members = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Total belanja anggota khusus pada tahun buku $year
            $stmtTx = $pdo->prepare("SELECT member_id, COALESCE(SUM(total), 0) AS total_belanja, COUNT(*) AS trx_count FROM transaksi WHERE member_id IS NOT NULL AND YEAR(tanggal) = ? GROUP BY member_id");
            $stmtTx->execute([$year]);
            $belanjaMap = [];
            $trxCountMap = [];
            foreach ($stmtTx->fetchAll(PDO::FETCH_ASSOC) as $rowTx) {
                $mid = (int)$rowTx['member_id'];
                $belanjaMap[$mid] = (float)$rowTx['total_belanja'];
                $trxCountMap[$mid] = (int)$rowTx['trx_count'];
            }

            $total_simpanan = array_sum(array_column($members, 'simpanan'));
            $total_poin = array_sum(array_column($members, 'poin'));
            $total_belanja_tahun = array_sum($belanjaMap);

            $member_rows = [];
            foreach ($members as $m) {
                $mid = (int)$m['id'];
                $memberBelanja = $belanjaMap[$mid] ?? 0.0;
                $memberTrxCount = $trxCountMap[$mid] ?? 0;

                $prop_modal = $total_simpanan > 0 ? ((float)$m['simpanan'] / $total_simpanan) : 0;
                $jm = $prop_modal * $breakdown['jasa_modal'];

                if ($basisUsaha === 'transaksi_tahun') {
                    $prop_usaha = $total_belanja_tahun > 0 ? ($memberBelanja / $total_belanja_tahun) : 0;
                } else {
                    $prop_usaha = $total_poin > 0 ? ((float)$m['poin'] / $total_poin) : 0;
                }
                $ju = $prop_usaha * $breakdown['jasa_usaha'];

                $tot = $jm + $ju;

                $member_rows[] = [
                    'member_id' => $m['id'],
                    'nik' => $m['nik'],
                    'member_nama' => $m['nama'],
                    'simpanan' => (float)$m['simpanan'],
                    'poin' => (int)$m['poin'],
                    'belanja_tahun' => $memberBelanja,
                    'trx_count' => $memberTrxCount,
                    'jasa_modal' => round($jm),
                    'jasa_usaha' => round($ju),
                    'total' => round($tot)
                ];
            }

            $result = [
                'periode' => $year,
                'basis_usaha' => $basisUsaha,
                'total_belanja_tahun' => $total_belanja_tahun,
                'laba_bersih' => $laba_bersih,
                'alokasi' => $alokasi,
                'breakdown' => $breakdown,
                'members' => $member_rows
            ];

            if ($action === 'save') {
                $total_dibagikan = $breakdown['jasa_modal'] + $breakdown['jasa_usaha'];
                $saveData = $input['data'] ?? $member_rows;
                if (is_array($saveData) && isset($saveData['members']) && is_array($saveData['members'])) {
                    $sumMembers = array_sum(array_column($saveData['members'], 'total'));
                    if ($sumMembers > 0) $total_dibagikan = $sumMembers;
                } elseif (is_array($saveData) && !empty($saveData) && isset($saveData[0]['total'])) {
                    $sumMembers = array_sum(array_column($saveData, 'total'));
                    if ($sumMembers > 0) $total_dibagikan = $sumMembers;
                }
                $stmt = $pdo->prepare("INSERT INTO shu_history (periode, laba_bersih, total_dibagikan, details_json) VALUES (?, ?, ?, ?)");
                $stmt->execute([$year, $laba_bersih, $total_dibagikan, json_encode($saveData)]);
                echo json_encode(['status' => 'success', 'message' => 'Arsip SHU berhasil disimpan.']);
            } else {
                echo json_encode(['status' => 'success', 'data' => $result]);
            }
        }
    } elseif ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'history') {
            $stmt = $pdo->query("SELECT * FROM shu_history ORDER BY id DESC");
            $history = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['status' => 'success', 'data' => $history]);
        }
    } elseif ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        $id = $_GET['id'] ?? null;
        if ($id) {
            $stmt = $pdo->prepare("DELETE FROM shu_history WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode(['status' => 'success', 'message' => 'Arsip SHU dihapus.']);
        }
    }
} catch (\Exception $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
