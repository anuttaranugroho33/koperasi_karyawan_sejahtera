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

$type = $_GET['type'] ?? '';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($type === 'transaksi') {
            $start = $_GET['start_date'] ?? '2000-01-01';
            $end = $_GET['end_date'] ?? '2100-12-31';
            $search = $_GET['search'] ?? '';
            $payment = $_GET['payment'] ?? '';

            $sql = "SELECT t.*, m.nama as member_nama FROM transaksi t LEFT JOIN members m ON t.member_id = m.id WHERE DATE(t.tanggal) >= ? AND DATE(t.tanggal) <= ?";
            $params = [$start, $end];

            if ($search) {
                $sql .= " AND (t.id LIKE ? OR m.nama LIKE ?)";
                $params[] = "%$search%";
                $params[] = "%$search%";
            }
            if ($payment) {
                $sql .= " AND t.metode = ?";
                $params[] = $payment;
            }
            $sql .= " ORDER BY t.tanggal DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $transaksi = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fetch items
            $t_ids = array_column($transaksi, 'id');
            $items = [];
            if ($t_ids) {
                $in = str_repeat('?,', count($t_ids) - 1) . '?';
                $stmt = $pdo->prepare("SELECT ti.*, p.nama FROM transaksi_items ti LEFT JOIN produk p ON ti.produk_id = p.id WHERE ti.transaksi_id IN ($in)");
                $stmt->execute($t_ids);
                foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $item) {
                    $items[$item['transaksi_id']][] = $item;
                }
            }
            foreach ($transaksi as &$t) {
                $t['items'] = $items[$t['id']] ?? [];
            }
            echo json_encode(['status' => 'success', 'data' => $transaksi]);

        } elseif ($type === 'detail_transaksi') {
            $id = $_GET['id'] ?? 0;
            $stmt = $pdo->prepare("SELECT t.*, m.nama as member_nama FROM transaksi t LEFT JOIN members m ON t.member_id = m.id WHERE t.id = ?");
            $stmt->execute([$id]);
            $trans = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($trans) {
                $stmt = $pdo->prepare("SELECT ti.*, p.nama FROM transaksi_items ti LEFT JOIN produk p ON ti.produk_id = p.id WHERE ti.transaksi_id = ?");
                $stmt->execute([$id]);
                $trans['items'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
            }
            echo json_encode(['status' => 'success', 'data' => $trans]);
        } elseif ($type === 'rekap_simpanan') {
            $year = $_GET['year'] ?? 'all';
            $month = $_GET['month'] ?? 'all';
            $hasYear = ($year !== 'all' && $year !== '' && is_numeric($year) && (int)$year > 0);
            $hasMonth = ($month !== 'all' && $month !== '' && is_numeric($month) && (int)$month >= 1 && (int)$month <= 12);
            $y = $hasYear ? (int)$year : null;
            $m = $hasMonth ? (int)$month : null;

            if ($hasYear || $hasMonth) {
                $conds = [];
                $params = [];
                if ($hasYear) {
                    $conds[] = "((sm.tahun = ? AND sm.tahun > 0) OR ((sm.tahun IS NULL OR sm.tahun = 0) AND YEAR(sm.tanggal) = ?))";
                    $params[] = $y;
                    $params[] = $y;
                }
                if ($hasMonth) {
                    $conds[] = "((sm.bulan = ? AND sm.bulan > 0) OR ((sm.bulan IS NULL OR sm.bulan = 0) AND MONTH(sm.tanggal) = ?))";
                    $params[] = $m;
                    $params[] = $m;
                }
                $joinCond = implode(' AND ', $conds);
                $stmt = $pdo->prepare("
                    SELECT 
                        m.id, 
                        m.nik, 
                        m.nama,
                        COALESCE(SUM(CASE 
                            WHEN sm.jenis = 'pokok' AND sm.aksi = 'setor' THEN sm.nominal 
                            WHEN sm.jenis = 'pokok' AND sm.aksi = 'tarik' THEN -sm.nominal 
                            ELSE 0 
                        END), 0) as simpanan_pokok,
                        COALESCE(SUM(CASE 
                            WHEN sm.jenis = 'wajib' AND sm.aksi = 'setor' THEN sm.nominal 
                            WHEN sm.jenis = 'wajib' AND sm.aksi = 'tarik' THEN -sm.nominal 
                            ELSE 0 
                        END), 0) as simpanan_wajib,
                        COALESCE(SUM(CASE 
                            WHEN sm.jenis = 'sukarela' AND sm.aksi = 'setor' THEN sm.nominal 
                            WHEN sm.jenis = 'sukarela' AND sm.aksi = 'tarik' THEN -sm.nominal 
                            ELSE 0 
                        END), 0) as simpanan_sukarela,
                        COALESCE(SUM(CASE 
                            WHEN sm.aksi = 'setor' THEN sm.nominal 
                            WHEN sm.aksi = 'tarik' THEN -sm.nominal 
                            ELSE 0 
                        END), 0) as total_simpanan
                    FROM members m
                    LEFT JOIN savings_mutasi sm ON m.id = sm.member_id AND $joinCond
                    GROUP BY m.id, m.nik, m.nama
                    ORDER BY m.nama
                ");
                $stmt->execute($params);
                echo json_encode([
                    'status' => 'success',
                    'data' => $stmt->fetchAll(PDO::FETCH_ASSOC),
                    'year' => $hasYear ? $y : 'all',
                    'month' => $hasMonth ? $m : 'all'
                ]);
            } else {
                $stmt = $pdo->query("SELECT id, nik, nama, simpanan_pokok, simpanan_wajib, simpanan_sukarela, (simpanan_pokok + simpanan_wajib + simpanan_sukarela) as total_simpanan FROM members ORDER BY nama");
                echo json_encode([
                    'status' => 'success',
                    'data' => $stmt->fetchAll(PDO::FETCH_ASSOC),
                    'year' => 'all',
                    'month' => 'all'
                ]);
            }
        } elseif ($type === 'rekap_simpanan_tahunan') {
            $year = (int)($_GET['year'] ?? date('Y'));
            $stmtM = $pdo->query("SELECT id, nik, nama, simpanan_pokok, simpanan_sukarela FROM members ORDER BY nama");
            $members = $stmtM->fetchAll(PDO::FETCH_ASSOC);

            $stmtS = $pdo->prepare("SELECT member_id, bulan, SUM(nominal) as total FROM savings_mutasi WHERE tahun = ? AND jenis = 'wajib' AND aksi = 'setor' GROUP BY member_id, bulan");
            $stmtS->execute([$year]);
            $savings = $stmtS->fetchAll(PDO::FETCH_ASSOC);

            $matrix = [];
            foreach ($savings as $s) {
                $matrix[$s['member_id']][$s['bulan']] = (float)$s['total'];
            }

            foreach ($members as &$m) {
                $m['tahun'] = $year;
                $m['bulan'] = $matrix[$m['id']] ?? [];
            }
            echo json_encode(['status' => 'success', 'data' => $members]);
        } elseif ($type === 'laba_rugi') {
            $monthRaw = strtoupper(trim((string)($_GET['month'] ?? date('m'))));
            $year = (int)($_GET['year'] ?? date('Y'));
            if ($year <= 0) $year = (int)date('Y');
            $isFullYear = ($monthRaw === '' || $monthRaw === 'ALL' || $monthRaw === '0');
            $month = $isFullYear ? null : (int)$monthRaw;

            // Kondisi periode (tahun penuh atau bulan tertentu)
            $condT  = $isFullYear ? "YEAR(t.tanggal) = ?" : "MONTH(t.tanggal) = ? AND YEAR(t.tanggal) = ?";
            $condTx = $isFullYear ? "YEAR(tanggal) = ?"   : "MONTH(tanggal) = ? AND YEAR(tanggal) = ?";
            $params = $isFullYear ? [$year] : [$month, $year];

            $stmt = $pdo->prepare("SELECT COALESCE(SUM(total),0) FROM transaksi WHERE $condTx");
            $stmt->execute($params);
            $omzet = (float)$stmt->fetchColumn();

            $stmt = $pdo->prepare("SELECT COALESCE(SUM(ti.harga_beli * ti.qty),0) FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE $condT");
            $stmt->execute($params);
            $hpp = (float)$stmt->fetchColumn();
            $laba_kotor = $omzet - $hpp;

            $stmt = $pdo->prepare("SELECT kategori, SUM(nominal) as total FROM pengeluaran WHERE $condTx GROUP BY kategori ORDER BY total DESC");
            $stmt->execute($params);
            $beban_detail = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $total_beban = (float)array_sum(array_column($beban_detail, 'total'));

            $laba_bersih = $laba_kotor - $total_beban;

            $stmt = $pdo->prepare("SELECT COALESCE(MAX(p.nama), 'Produk') as nama_produk,
                    SUM(ti.qty) as qty,
                    ROUND(SUM(ti.harga_beli*ti.qty)/NULLIF(SUM(ti.qty),0)) as harga_beli,
                    ROUND(SUM(ti.harga_jual*ti.qty)/NULLIF(SUM(ti.qty),0)) as harga_jual,
                    SUM((ti.harga_jual-ti.harga_beli)*ti.qty) as margin
                FROM transaksi_items ti
                JOIN transaksi t ON ti.transaksi_id = t.id
                LEFT JOIN produk p ON ti.produk_id = p.id
                WHERE $condT
                GROUP BY ti.produk_id
                ORDER BY margin DESC LIMIT 10");
            $stmt->execute($params);
            $top10_margin = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Rincian per bulan (khusus tampilan satu tahun penuh)
            $monthly = [];
            if ($isFullYear) {
                for ($m = 1; $m <= 12; $m++) {
                    $monthly[$m] = ['bulan' => $m, 'omzet' => 0, 'hpp' => 0, 'beban' => 0];
                }
                $stmt = $pdo->prepare("SELECT MONTH(tanggal) m, SUM(total) v FROM transaksi WHERE YEAR(tanggal) = ? GROUP BY MONTH(tanggal)");
                $stmt->execute([$year]);
                foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) $monthly[(int)$r['m']]['omzet'] = (float)$r['v'];

                $stmt = $pdo->prepare("SELECT MONTH(t.tanggal) m, SUM(ti.harga_beli*ti.qty) v FROM transaksi_items ti JOIN transaksi t ON ti.transaksi_id = t.id WHERE YEAR(t.tanggal) = ? GROUP BY MONTH(t.tanggal)");
                $stmt->execute([$year]);
                foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) $monthly[(int)$r['m']]['hpp'] = (float)$r['v'];

                $stmt = $pdo->prepare("SELECT MONTH(tanggal) m, SUM(nominal) v FROM pengeluaran WHERE YEAR(tanggal) = ? GROUP BY MONTH(tanggal)");
                $stmt->execute([$year]);
                foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) $monthly[(int)$r['m']]['beban'] = (float)$r['v'];

                foreach ($monthly as &$mm) {
                    $mm['laba_kotor'] = $mm['omzet'] - $mm['hpp'];
                    $mm['laba_bersih'] = $mm['laba_kotor'] - $mm['beban'];
                }
                unset($mm);
                $monthly = array_values($monthly);
            }

            echo json_encode([
                'status' => 'success',
                'data' => [
                    'periode' => $isFullYear ? 'ALL' : str_pad((string)$month, 2, '0', STR_PAD_LEFT),
                    'year' => $year,
                    'omzet' => $omzet,
                    'hpp' => $hpp,
                    'laba_kotor' => $laba_kotor,
                    'beban_detail' => $beban_detail,
                    'total_beban' => $total_beban,
                    'laba_bersih' => $laba_bersih,
                    'top10_margin' => $top10_margin,
                    'monthly' => $monthly
                ]
            ]);
        } elseif ($type === 'dana_operasional') {
            $monthRaw = strtoupper(trim((string)($_GET['month'] ?? date('m'))));
            $year = (int)($_GET['year'] ?? date('Y'));
            if ($year <= 0) $year = (int)date('Y');
            $isFullYear = ($monthRaw === '' || $monthRaw === 'ALL' || $monthRaw === '0');
            $condT  = $isFullYear ? "YEAR(t.tanggal) = ?" : "MONTH(t.tanggal) = ? AND YEAR(t.tanggal) = ?";
            $params = $isFullYear ? [$year] : [(int)$monthRaw, $year];

            $stmt = $pdo->prepare("SELECT p.nama as nama_produk,
                    SUM(ti.qty) as qty,
                    p.dana_operasional as dana_operasional,
                    SUM(ti.qty * p.dana_operasional) as subtotal
                FROM transaksi_items ti
                JOIN transaksi t ON ti.transaksi_id = t.id
                JOIN produk p ON ti.produk_id = p.id
                WHERE $condT
                GROUP BY p.id, p.nama, p.dana_operasional
                HAVING subtotal > 0
                ORDER BY subtotal DESC");
            $stmt->execute($params);
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($type === 'void_log') {
            $stmt = $pdo->query("SELECT * FROM void_log ORDER BY voided_at DESC");
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } elseif ($type === 'purchases') {
            $search = trim($_GET['search'] ?? '');
            $sql = "SELECT p.*, COALESCE(NULLIF(p.supplier_nama, ''), s.nama, 'Supplier') as supplier_nama FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id";
            if ($search !== '') {
                $sql .= " WHERE (p.nota LIKE ? OR p.supplier_nama LIKE ? OR s.nama LIKE ?)";
                $stmt = $pdo->prepare($sql . " ORDER BY p.tanggal DESC");
                $stmt->execute(["%$search%", "%$search%", "%$search%"]);
            } else {
                $stmt = $pdo->query($sql . " ORDER BY p.tanggal DESC");
            }
            $purchases = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $p_ids = array_column($purchases, 'id');
            $items = [];
            if ($p_ids) {
                $in = str_repeat('?,', count($p_ids) - 1) . '?';
                $stmt = $pdo->prepare("SELECT pi.*, COALESCE(NULLIF(pi.nama_produk, ''), pr.nama, 'Barang') as nama_produk, COALESCE(NULLIF(pi.nama_produk, ''), pr.nama, 'Barang') as nama, pr.barcode FROM purchase_items pi LEFT JOIN produk pr ON pi.produk_id = pr.id WHERE pi.purchase_id IN ($in)");
                $stmt->execute($p_ids);
                foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $item) {
                    $items[$item['purchase_id']][] = $item;
                }
            }
            foreach ($purchases as &$p) {
                $p['items'] = $items[$p['id']] ?? [];
            }
            echo json_encode(['status' => 'success', 'data' => $purchases]);
        } elseif ($type === 'detail_belanja') {
            $id = $_GET['id'] ?? null;
            if (!$id) {
                echo json_encode(['status' => 'error', 'message' => 'ID nota pembelian diperlukan']);
                exit;
            }
            $stmt = $pdo->prepare("SELECT p.*, COALESCE(NULLIF(p.supplier_nama, ''), s.nama, 'Supplier') as supplier_nama FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE p.id = ?");
            $stmt->execute([$id]);
            $purchase = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$purchase) {
                echo json_encode(['status' => 'error', 'message' => 'Data pembelian tidak ditemukan']);
                exit;
            }
            $stmtItems = $pdo->prepare("SELECT pi.*, COALESCE(NULLIF(pi.nama_produk, ''), pr.nama, 'Barang') as nama_produk, COALESCE(NULLIF(pi.nama_produk, ''), pr.nama, 'Barang') as nama, pr.barcode FROM purchase_items pi LEFT JOIN produk pr ON pi.produk_id = pr.id WHERE pi.purchase_id = ?");
            $stmtItems->execute([$id]);
            $purchase['items'] = $stmtItems->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['status' => 'success', 'data' => $purchase]);
        }
    }
} catch (Exception $e) {
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}