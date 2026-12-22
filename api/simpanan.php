<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';
require_once 'tanggal_daftar_helper.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id = $_GET['id'] ?? null;
$member_id = $_GET['member_id'] ?? null;

function applyMutation($pdo, $member_id, $aksi, $jenis, $nominal) {
    $col = "simpanan_" . strtolower($jenis);
    if (!in_array($col, ['simpanan_pokok', 'simpanan_wajib', 'simpanan_sukarela'])) {
        throw new Exception("Invalid jenis simpanan");
    }
    
    if ($aksi === 'setor') {
        $stmt = $pdo->prepare("UPDATE members SET $col = $col + :nominal WHERE id = :id");
        $stmt->execute(['nominal' => $nominal, 'id' => $member_id]);
    } elseif ($aksi === 'tarik') {
        $stmt = $pdo->prepare("SELECT $col FROM members WHERE id = :id");
        $stmt->execute(['id' => $member_id]);
        $balance = $stmt->fetchColumn();
        if ($balance < $nominal) throw new Exception("Insufficient balance for withdrawal");
        
        $stmt = $pdo->prepare("UPDATE members SET $col = $col - :nominal WHERE id = :id");
        $stmt->execute(['nominal' => $nominal, 'id' => $member_id]);
    } else {
        throw new Exception("Invalid aksi");
    }
}

function reverseMutation($pdo, $member_id, $aksi, $jenis, $nominal) {
    $col = "simpanan_" . strtolower($jenis);
    if (!in_array($col, ['simpanan_pokok', 'simpanan_wajib', 'simpanan_sukarela'])) {
        throw new Exception("Invalid jenis simpanan");
    }
    if ($aksi === 'setor') {
        $stmt = $pdo->prepare("UPDATE members SET $col = GREATEST(0, $col - :nominal) WHERE id = :id");
        $stmt->execute(['nominal' => $nominal, 'id' => $member_id]);
    } elseif ($aksi === 'tarik') {
        $stmt = $pdo->prepare("UPDATE members SET $col = $col + :nominal WHERE id = :id");
        $stmt->execute(['nominal' => $nominal, 'id' => $member_id]);
    }
}

function ensureMemberMutasiDetails($pdo, $member_id) {
    $bulanLong = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    $wajibMonthly = 50000;

    $stmtM = $pdo->prepare("SELECT id, nama, simpanan_pokok, simpanan_wajib, simpanan_sukarela FROM members WHERE id = :id");
    $stmtM->execute(['id' => $member_id]);
    $m = $stmtM->fetch(PDO::FETCH_ASSOC);
    if (!$m) return;

    $curPokok = (float)($m['simpanan_pokok'] ?? 0);
    $curWajib = (float)($m['simpanan_wajib'] ?? 0);
    $curSukarela = (float)($m['simpanan_sukarela'] ?? 0);

    // 1. Ensure Pokok in savings_mutasi ONLY if member has simpanan_pokok > 0
    if ($curPokok > 0) {
        $stmtChkP = $pdo->prepare("SELECT COUNT(*) FROM savings_mutasi WHERE member_id = :id AND jenis = 'pokok'");
        $stmtChkP->execute(['id' => $member_id]);
        if ($stmtChkP->fetchColumn() == 0) {
            $pdo->prepare("INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal) VALUES (:id, 'setor', 'pokok', :nom, 0, 2025, 'Simpanan Pokok Anggota KKMP', NOW())")
                ->execute(['id' => $member_id, 'nom' => $curPokok]);
        }
    }

    // 2. Clean legacy lump-sum rows with bulan = 0 or 'Periode Sebelumnya'
    $stmtDel = $pdo->prepare("DELETE FROM savings_mutasi WHERE member_id = :id AND jenis = 'wajib' AND (bulan = 0 OR bulan IS NULL OR keterangan LIKE '%Periode Sebelumnya%')");
    $stmtDel->execute(['id' => $member_id]);

    // 3. Check existing monthly records for wajib
    $stmtMutW = $pdo->prepare("SELECT bulan, tahun, nominal FROM savings_mutasi WHERE member_id = :id AND jenis = 'wajib' AND aksi = 'setor'");
    $stmtMutW->execute(['id' => $member_id]);
    $mutRows = $stmtMutW->fetchAll(PDO::FETCH_ASSOC);

    $existingPaidSet = [];
    $totalRecordedWajib = 0;
    foreach ($mutRows as $mr) {
        $k = "{$mr['tahun']}_{$mr['bulan']}";
        $existingPaidSet[$k] = true;
        $totalRecordedWajib += (float)$mr['nominal'];
    }

    // If totalRecordedWajib is less than curWajib, distribute remaining into standard sequence:
    // 2025: Bulan 8, 9, 10, 11, 12 (5 bulan)
    // 2026: Bulan 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 (12 bulan)
    $missingWajib = $curWajib - $totalRecordedWajib;
    if ($missingWajib > 0) {
        $sequence = [
            ['tahun' => 2025, 'bulan' => 8],
            ['tahun' => 2025, 'bulan' => 9],
            ['tahun' => 2025, 'bulan' => 10],
            ['tahun' => 2025, 'bulan' => 11],
            ['tahun' => 2025, 'bulan' => 12],
            ['tahun' => 2026, 'bulan' => 1],
            ['tahun' => 2026, 'bulan' => 2],
            ['tahun' => 2026, 'bulan' => 3],
            ['tahun' => 2026, 'bulan' => 4],
            ['tahun' => 2026, 'bulan' => 5],
            ['tahun' => 2026, 'bulan' => 6],
            ['tahun' => 2026, 'bulan' => 7],
            ['tahun' => 2026, 'bulan' => 8],
            ['tahun' => 2026, 'bulan' => 9],
            ['tahun' => 2026, 'bulan' => 10],
            ['tahun' => 2026, 'bulan' => 11],
            ['tahun' => 2026, 'bulan' => 12]
        ];

        $insWajib = $pdo->prepare("INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal) VALUES (:id, 'setor', 'wajib', :nom, :bulan, :tahun, :ket, NOW())");

        $allocated = 0;
        foreach ($sequence as $item) {
            if ($allocated >= $missingWajib) break;
            $k = "{$item['tahun']}_{$item['bulan']}";
            if (!isset($existingPaidSet[$k])) {
                $amount = min($wajibMonthly, $missingWajib - $allocated);
                if ($amount > 0) {
                    $insWajib->execute([
                        'id' => $member_id,
                        'nom' => $amount,
                        'bulan' => $item['bulan'],
                        'tahun' => $item['tahun'],
                        'ket' => "Setoran Wajib {$bulanLong[$item['bulan']]} {$item['tahun']}"
                    ]);
                    $existingPaidSet[$k] = true;
                    $allocated += $amount;
                }
            }
        }
    }
}

try {
    $pdo->exec("ALTER TABLE savings_mutasi MODIFY COLUMN bulan INT NULL DEFAULT 0");
} catch (Exception $e) {}

try {
    if ($method === 'GET') {
        if ($action === 'sync_all_members_mutasi') {
            $pdo->beginTransaction();
            $stmtAll = $pdo->query("SELECT id FROM members");
            $allIds = $stmtAll->fetchAll(PDO::FETCH_COLUMN);
            foreach ($allIds as $mId) {
                ensureMemberMutasiDetails($pdo, $mId);
            }
            $pdo->commit();
            echo json_encode(["status" => "success", "message" => "Seluruh rincian mutasi simpanan 2025 & 2026 anggota berhasil diselaraskan!", "count" => count($allIds)]);
            exit;
        }

        if (!$member_id) throw new Exception("member_id is required");
        
        ensureMemberMutasiDetails($pdo, $member_id);

        $stmt = $pdo->prepare("SELECT * FROM savings_mutasi WHERE member_id = :member_id ORDER BY tahun DESC, bulan DESC, id DESC");
        $stmt->execute(['member_id' => $member_id]);
        echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } elseif ($method === 'POST') {
        if ($action === 'restore_all_pokok') {
            $pdo->beginTransaction();
            $defaultNominal = 100000;
            $curYear = (int)date('Y');
            $stmt = $pdo->query("SELECT id, simpanan_pokok FROM members");
            $members = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $restoredCount = 0;

            $insertPokok = $pdo->prepare("INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal) VALUES (:id, 'setor', 'pokok', :nom, 0, :tahun, 'Simpanan Pokok Anggota KKMP', NOW())");
            $updateMemberP = $pdo->prepare("UPDATE members SET simpanan_pokok = :nom WHERE id = :id");

            foreach ($members as $m) {
                $mId = $m['id'];
                $chk = $pdo->prepare("SELECT COUNT(*) FROM savings_mutasi WHERE member_id = :id AND jenis = 'pokok'");
                $chk->execute(['id' => $mId]);
                if ($chk->fetchColumn() == 0) {
                    $insertPokok->execute(['id' => $mId, 'nom' => $defaultNominal, 'tahun' => $curYear]);
                    $updateMemberP->execute(['id' => $mId, 'nom' => $defaultNominal]);
                    $restoredCount++;
                } else {
                    // Recalculate pokok
                    $sumStmt = $pdo->prepare("SELECT SUM(CASE WHEN aksi='setor' THEN nominal ELSE -nominal END) FROM savings_mutasi WHERE member_id = :id AND jenis = 'pokok'");
                    $sumStmt->execute(['id' => $mId]);
                    $sumP = (float)$sumStmt->fetchColumn();
                    $updateMemberP->execute(['id' => $mId, 'nom' => $sumP]);
                }
            }
            $pdo->commit();
            echo json_encode(["status" => "success", "message" => "Berhasil memulihkan Simpanan Pokok untuk $restoredCount anggota", "restored_count" => $restoredCount]);
            exit;
        } elseif ($action === 'recalculate') {
            if (!$member_id) throw new Exception("member_id is required");
            $pdo->beginTransaction();
            $curYear = (int)date('Y');
            foreach (['pokok', 'wajib', 'sukarela'] as $jenis) {
                $stmt = $pdo->prepare("SELECT SUM(CASE WHEN aksi='setor' THEN nominal ELSE 0 END) - SUM(CASE WHEN aksi='tarik' THEN nominal ELSE 0 END) FROM savings_mutasi WHERE member_id = :id AND jenis = :jenis");
                $stmt->execute(['id' => $member_id, 'jenis' => $jenis]);
                $total = (float)$stmt->fetchColumn();
                
                // If mutasi is 0 or less, ensure it does not go below 0
                if ($total < 0) $total = 0;

                $col = "simpanan_$jenis";
                $update = $pdo->prepare("UPDATE members SET $col = :total WHERE id = :id");
                $update->execute(['total' => $total, 'id' => $member_id]);
            }
            $pdo->commit();
            echo json_encode(["status" => "success", "message" => "Balances recalculated"]);
        } else {
            $input = json_decode(file_get_contents('php://input'), true);
            $pdo->beginTransaction();
            $stmt = $pdo->prepare("INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal) VALUES (:member_id, :aksi, :jenis, :nominal, :bulan, :tahun, :keterangan, NOW())");
            $stmt->execute([
                'member_id' => $input['member_id'],
                'aksi' => $input['aksi'],
                'jenis' => $input['jenis'],
                'nominal' => $input['nominal'],
                'bulan' => (isset($input['bulan']) && $input['bulan'] !== '' && $input['bulan'] !== null) ? intval($input['bulan']) : 0,
                'tahun' => (isset($input['tahun']) && $input['tahun'] !== '' && $input['tahun'] !== null) ? intval($input['tahun']) : intval(date('Y')),
                'keterangan' => $input['keterangan'] ?? null
            ]);
            applyMutation($pdo, $input['member_id'], $input['aksi'], $input['jenis'], $input['nominal']);
            // Sesuaikan tanggal_daftar dengan periode setoran Simpanan Pokok pertama
            if (strtolower($input['jenis'] ?? '') === 'pokok') {
                syncTanggalDaftarAnggota($pdo, $input['member_id']);
            }
            $pdo->commit();
            echo json_encode(["status" => "success", "message" => "Mutation added"]);
        }
    } elseif ($method === 'PUT') {
        if (!$id) throw new Exception("ID is required");
        $input = json_decode(file_get_contents('php://input'), true);
        $pdo->beginTransaction();
        
        $stmt = $pdo->prepare("SELECT * FROM savings_mutasi WHERE id = :id");
        $stmt->execute(['id' => $id]);
        $old = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$old) throw new Exception("Mutation not found");
        
        reverseMutation($pdo, $old['member_id'], $old['aksi'], $old['jenis'], $old['nominal']);
        
        $stmt = $pdo->prepare("UPDATE savings_mutasi SET member_id = :member_id, aksi = :aksi, jenis = :jenis, nominal = :nominal, bulan = :bulan, tahun = :tahun, keterangan = :keterangan WHERE id = :id");
        $stmt->execute([
            'member_id' => $input['member_id'] ?? $old['member_id'],
            'aksi' => $input['aksi'] ?? $old['aksi'],
            'jenis' => $input['jenis'] ?? $old['jenis'],
            'nominal' => $input['nominal'] ?? $old['nominal'],
            'bulan' => $input['bulan'] ?? $old['bulan'],
            'tahun' => $input['tahun'] ?? $old['tahun'],
            'keterangan' => $input['keterangan'] ?? $old['keterangan'],
            'id' => $id
        ]);
        
        applyMutation($pdo, $input['member_id'] ?? $old['member_id'], $input['aksi'] ?? $old['aksi'], $input['jenis'] ?? $old['jenis'], $input['nominal'] ?? $old['nominal']);
        
        // Sesuaikan tanggal_daftar jika mutasi pokok berubah
        $newJenis = strtolower($input['jenis'] ?? $old['jenis']);
        if ($newJenis === 'pokok' || strtolower($old['jenis']) === 'pokok') {
            syncTanggalDaftarAnggota($pdo, $input['member_id'] ?? $old['member_id']);
        }
        
        $pdo->commit();
        echo json_encode(["status" => "success", "message" => "Mutation updated"]);
    } elseif ($method === 'DELETE') {
        if (!$id) throw new Exception("ID is required");
        $pdo->beginTransaction();
        
        $stmt = $pdo->prepare("SELECT * FROM savings_mutasi WHERE id = :id");
        $stmt->execute(['id' => $id]);
        $old = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$old) throw new Exception("Mutation not found");
        
        reverseMutation($pdo, $old['member_id'], $old['aksi'], $old['jenis'], $old['nominal']);
        
        $stmt = $pdo->prepare("DELETE FROM savings_mutasi WHERE id = :id");
        $stmt->execute(['id' => $id]);
        
        // Sesuaikan tanggal_daftar jika mutasi pokok dihapus
        if (strtolower($old['jenis']) === 'pokok') {
            syncTanggalDaftarAnggota($pdo, $old['member_id']);
        }
        
        $pdo->commit();
        echo json_encode(["status" => "success", "message" => "Mutation deleted"]);
    }
} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>