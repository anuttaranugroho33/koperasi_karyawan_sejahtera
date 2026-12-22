<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? $_GET['id'] : null;

if ($method === 'OPTIONS') {
    http_response_code(200);
    exit();
}

try {
    if ($method === 'GET') {
        $month = isset($_GET['month']) ? $_GET['month'] : null;
        if ($month !== null && (strtoupper(trim($month)) === 'ALL' || trim($month) === '')) $month = null;
        $year = isset($_GET['year']) ? $_GET['year'] : null;
        $search = isset($_GET['search']) ? $_GET['search'] : null;

        $whereParams = [];
        $whereSql = [];

        if ($month) {
            $whereSql[] = "MONTH(tanggal) = :month";
            $whereParams[':month'] = (int)$month;
        }
        if ($year) {
            $whereSql[] = "YEAR(tanggal) = :year";
            $whereParams[':year'] = (int)$year;
        }
        if ($search) {
            $whereSql[] = "(nama LIKE :search1 OR kategori LIKE :search2)";
            $whereParams[':search1'] = '%' . $search . '%';
            $whereParams[':search2'] = '%' . $search . '%';
        }

        $whereClause = count($whereSql) > 0 ? "WHERE " . implode(" AND ", $whereSql) : "";

        $stmt = $pdo->prepare("SELECT * FROM pengeluaran $whereClause ORDER BY tanggal DESC");
        $stmt->execute($whereParams);
        $expenses = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stats = [
            'total_today' => 0,
            'total_month' => 0,
            'top_category' => null,
            'trend_percent' => 0
        ];

        $stmtToday = $pdo->query("SELECT SUM(nominal) as total FROM pengeluaran WHERE DATE(tanggal) = CURDATE()");
        $resToday = $stmtToday->fetch(PDO::FETCH_ASSOC);
        $stats['total_today'] = $resToday['total'] ? (float)$resToday['total'] : 0;

        $stmtMonth = $pdo->query("SELECT SUM(nominal) as total FROM pengeluaran WHERE MONTH(tanggal) = MONTH(CURDATE()) AND YEAR(tanggal) = YEAR(CURDATE())");
        $resMonth = $stmtMonth->fetch(PDO::FETCH_ASSOC);
        $stats['total_month'] = $resMonth['total'] ? (float)$resMonth['total'] : 0;

        $stmtLastMonth = $pdo->query("SELECT SUM(nominal) as total FROM pengeluaran WHERE MONTH(tanggal) = MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH)) AND YEAR(tanggal) = YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH))");
        $resLastMonth = $stmtLastMonth->fetch(PDO::FETCH_ASSOC);
        $totalLastMonth = $resLastMonth['total'] ? (float)$resLastMonth['total'] : 0;

        if ($totalLastMonth > 0) {
            $stats['trend_percent'] = round((($stats['total_month'] - $totalLastMonth) / $totalLastMonth) * 100, 2);
        } else if ($stats['total_month'] > 0) {
            $stats['trend_percent'] = 100;
        }

        $stmtCat = $pdo->query("SELECT kategori, SUM(nominal) as total FROM pengeluaran GROUP BY kategori ORDER BY total DESC LIMIT 1");
        $resCat = $stmtCat->fetch(PDO::FETCH_ASSOC);
        if ($resCat) {
            $stats['top_category'] = $resCat['kategori'];
        }

        echo json_encode([
            'status' => 'success',
            'data' => $expenses,
            'stats' => $stats
        ]);
        exit();

    } elseif ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) throw new Exception("Invalid JSON input");

        $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d H:i:s');
        $kategori = isset($input['kategori']) ? $input['kategori'] : '';
        $nama = isset($input['nama']) ? $input['nama'] : '';
        $nominal = isset($input['nominal']) ? (float)$input['nominal'] : 0;

        $stmt = $pdo->prepare("INSERT INTO pengeluaran (tanggal, kategori, nama, nominal) VALUES (:tanggal, :kategori, :nama, :nominal)");
        $stmt->execute([
            ':tanggal' => $tanggal,
            ':kategori' => $kategori,
            ':nama' => $nama,
            ':nominal' => $nominal
        ]);

        echo json_encode(['status' => 'success', 'message' => 'Pengeluaran berhasil ditambahkan', 'id' => $pdo->lastInsertId()]);
        exit();

    } elseif ($method === 'PUT' && $id) {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) throw new Exception("Invalid JSON input");

        $tanggal = isset($input['tanggal']) ? $input['tanggal'] : null;
        $kategori = isset($input['kategori']) ? $input['kategori'] : null;
        $nama = isset($input['nama']) ? $input['nama'] : null;
        $nominal = isset($input['nominal']) ? (float)$input['nominal'] : null;

        $updates = [];
        $params = [':id' => $id];
        
        if ($tanggal !== null) { $updates[] = "tanggal = :tanggal"; $params[':tanggal'] = $tanggal; }
        if ($kategori !== null) { $updates[] = "kategori = :kategori"; $params[':kategori'] = $kategori; }
        if ($nama !== null) { $updates[] = "nama = :nama"; $params[':nama'] = $nama; }
        if ($nominal !== null) { $updates[] = "nominal = :nominal"; $params[':nominal'] = $nominal; }

        if (empty($updates)) {
            throw new Exception("No fields to update");
        }

        $sql = "UPDATE pengeluaran SET " . implode(", ", $updates) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        echo json_encode(['status' => 'success', 'message' => 'Pengeluaran berhasil diupdate']);
        exit();

    } elseif ($method === 'DELETE' && $id) {
        $void_purchase = isset($_GET['void_purchase']) && $_GET['void_purchase'] == 'true';

        $pdo->beginTransaction();

        $stmtGet = $pdo->prepare("SELECT * FROM pengeluaran WHERE id = :id");
        $stmtGet->execute([':id' => $id]);
        $expense = $stmtGet->fetch(PDO::FETCH_ASSOC);

        if (!$expense) {
            throw new Exception("Pengeluaran not found");
        }

        $stmtDel = $pdo->prepare("DELETE FROM pengeluaran WHERE id = :id");
        $stmtDel->execute([':id' => $id]);

        if ($void_purchase && !empty($expense['purchase_id'])) {
            $purchase_id = $expense['purchase_id'];
            
            $stmtPurch = $pdo->prepare("SELECT * FROM purchases WHERE id = :id");
            $stmtPurch->execute([':id' => $purchase_id]);
            $purchase = $stmtPurch->fetch(PDO::FETCH_ASSOC);
            
            if ($purchase) {
                $stmtItems = $pdo->prepare("SELECT * FROM purchase_items WHERE purchase_id = :id");
                $stmtItems->execute([':id' => $purchase_id]);
                $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

                $stmtStock = $pdo->prepare("UPDATE produk SET stok = stok - :qty WHERE id = :produk_id");
                foreach ($items as $item) {
                    $stmtStock->execute([
                        ':qty' => $item['qty'],
                        ':produk_id' => $item['produk_id']
                    ]);
                }

                $stmtDelPurch = $pdo->prepare("DELETE FROM purchases WHERE id = :id");
                $stmtDelPurch->execute([':id' => $purchase_id]);
                
                $stmtDelItems = $pdo->prepare("DELETE FROM purchase_items WHERE purchase_id = :id");
                $stmtDelItems->execute([':id' => $purchase_id]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success', 'message' => 'Pengeluaran berhasil dihapus']);
        exit();
    } else {
        http_response_code(405);
        echo json_encode(['status' => 'error', 'message' => 'Method not supported']);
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
