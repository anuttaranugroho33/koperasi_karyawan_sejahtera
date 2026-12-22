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

$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

function autoRepairGenders($pdo) {
    try {
        $pCount = (int)$pdo->query("SELECT COUNT(*) FROM members WHERE gender = 'P'")->fetchColumn();
        if ($pCount > 0) return;

        $backupFiles = [
            __DIR__ . '/../BACKUP_KKMP_2026-09-03.json',
            __DIR__ . '/../BACKUP_KKMP_2026-09-19.json',
            __DIR__ . '/BACKUP_KKMP_2026-09-03.json'
        ];
        $backupMembers = [];
        foreach ($backupFiles as $bf) {
            if (file_exists($bf)) {
                $json = json_decode(file_get_contents($bf), true);
                $raw = $json['database']['kkmp_members'] ?? ($json['kkmp_members'] ?? ($json['members'] ?? []));
                foreach ($raw as $rm) {
                    if (!empty($rm['nik'])) $backupMembers[trim($rm['nik'])] = $rm;
                    if (!empty($rm['id'])) $backupMembers['id_' . $rm['id']] = $rm;
                }
                break;
            }
        }

        $stmt = $pdo->query("SELECT id, nik, nama, gender FROM members");
        $all = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $femaleKeywords = ['IBU ', 'NY. ', 'SDR. PEREMPUAN', 'HJ. ', 'SITI ', 'NURHAYATI', 'SURYANTI', 'SUSILAWATI', 'YATI', 'YETMAWATI', 'ESTU PRIANDARI', 'ACU SUPRIATIN', 'KATRI YUNI YANTI'];
        $up = $pdo->prepare("UPDATE members SET gender = :gender WHERE id = :id");

        foreach ($all as $m) {
            $nik = trim($m['nik'] ?? '');
            $nama = strtoupper(trim($m['nama'] ?? ''));
            $bm = $backupMembers[$nik] ?? ($backupMembers['id_' . $m['id']] ?? null);

            $isFemale = false;
            if ($bm && in_array(strtoupper(trim($bm['gender'] ?? '')), ['P', 'PEREMPUAN', 'WANITA'])) {
                $isFemale = true;
            } elseif (strlen($nik) === 16 && $nik !== '1234567890123456') {
                $day = (int)substr($nik, 6, 2);
                if ($day >= 41 && $day <= 71) {
                    $isFemale = true;
                }
            }

            if (!$isFemale) {
                foreach ($femaleKeywords as $kw) {
                    if (strpos($nama, $kw) !== false) {
                        $isFemale = true;
                        break;
                    }
                }
            }

            $g = $isFemale ? 'P' : 'L';
            if ($m['gender'] !== $g) {
                $up->execute([':gender' => $g, ':id' => $m['id']]);
            }
        }
    } catch (\Exception $ignored) {}
}

try {
    if ($method === 'GET') {
        autoRepairGenders($pdo);
        if ($id) {
            $stmt = $pdo->prepare("SELECT m.*, COALESCE((SELECT SUM(t.total) FROM transaksi t WHERE t.member_id = m.id AND t.metode IN ('Potong Gaji', 'Kredit') AND COALESCE(t.payroll_settled, 0) = 0), 0) AS kredit_terpakai FROM members m WHERE m.id = :id");
            $stmt->execute(['id' => $id]);
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$member) throw new Exception("Member not found");
            echo json_encode(["status" => "success", "data" => $member]);
        } else {
            $query = "SELECT m.*, COALESCE((SELECT SUM(t.total) FROM transaksi t WHERE t.member_id = m.id AND t.metode IN ('Potong Gaji', 'Kredit') AND COALESCE(t.payroll_settled, 0) = 0), 0) AS kredit_terpakai FROM members m WHERE 1=1";
            $params = [];
            if (!empty($_GET['search'])) {
                $query .= " AND (m.nama LIKE :search OR m.nik LIKE :search OR m.nip LIKE :search OR m.departemen LIKE :search)";
                $params['search'] = '%' . $_GET['search'] . '%';
            }
            $query .= " ORDER BY m.id ASC";
            $stmt = $pdo->prepare($query);
            $stmt->execute($params);
            echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        }
    } elseif ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        if (empty($input['nik']) || empty($input['nama'])) throw new Exception("NIK and Nama are required");
        
        $stmt = $pdo->prepare("INSERT INTO members (nik, nip, nama, departemen, jabatan, status_karyawan, plafon_kredit, gender, telp, alamat, tanggal_daftar) VALUES (:nik, :nip, :nama, :departemen, :jabatan, :status_karyawan, :plafon_kredit, :gender, :telp, :alamat, NOW())");
        $stmt->execute([
            'nik' => $input['nik'],
            'nip' => $input['nip'] ?? null,
            'nama' => $input['nama'],
            'departemen' => $input['departemen'] ?? null,
            'jabatan' => $input['jabatan'] ?? null,
            'status_karyawan' => in_array($input['status_karyawan'] ?? 'aktif', ['aktif', 'resign', 'cuti']) ? $input['status_karyawan'] : 'aktif',
            'plafon_kredit' => isset($input['plafon_kredit']) && $input['plafon_kredit'] !== '' ? (float)$input['plafon_kredit'] : 1000000,
            'gender' => $input['gender'] ?? 'L',
            'telp' => $input['telp'] ?? null,
            'alamat' => $input['alamat'] ?? null
        ]);
        echo json_encode(["status" => "success", "message" => "Member added", "data" => ["id" => $pdo->lastInsertId()]]);
    } elseif ($method === 'PUT') {
        if (!$id) throw new Exception("ID is required");
        $input = json_decode(file_get_contents('php://input'), true);
        
        $stmt = $pdo->prepare("UPDATE members SET nik = :nik, nip = :nip, nama = :nama, departemen = :departemen, jabatan = :jabatan, status_karyawan = :status_karyawan, plafon_kredit = :plafon_kredit, gender = :gender, telp = :telp, alamat = :alamat WHERE id = :id");
        $stmt->execute([
            'nik' => $input['nik'] ?? null,
            'nip' => $input['nip'] ?? null,
            'nama' => $input['nama'] ?? null,
            'departemen' => $input['departemen'] ?? null,
            'jabatan' => $input['jabatan'] ?? null,
            'status_karyawan' => in_array($input['status_karyawan'] ?? 'aktif', ['aktif', 'resign', 'cuti']) ? $input['status_karyawan'] : 'aktif',
            'plafon_kredit' => isset($input['plafon_kredit']) && $input['plafon_kredit'] !== '' ? (float)$input['plafon_kredit'] : 1000000,
            'gender' => $input['gender'] ?? 'L',
            'telp' => $input['telp'] ?? null,
            'alamat' => $input['alamat'] ?? null,
            'id' => $id
        ]);
        echo json_encode(["status" => "success", "message" => "Member updated"]);
    } elseif ($method === 'DELETE') {
        if (!$id) throw new Exception("ID is required");
        $stmt = $pdo->prepare("DELETE FROM members WHERE id = :id");
        $stmt->execute(['id' => $id]);
        echo json_encode(["status" => "success", "message" => "Member deleted"]);
    }
} catch (Exception $e) {
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>