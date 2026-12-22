<?php
session_start();
header('Content-Type: application/json');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-User-Name, X-User-Role');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once 'config.php';

function parseCsvOrTsv($text) {
    $lines = preg_split('/\r\n|\r|\n/', trim($text));
    if (empty($lines)) return [];
    
    // Detect delimiter: tab (\t) or comma (,) or semicolon (;)
    $firstLine = $lines[0];
    $delimiter = ',';
    if (substr_count($firstLine, "\t") > substr_count($firstLine, ",")) {
        $delimiter = "\t";
    } elseif (substr_count($firstLine, ";") > substr_count($firstLine, ",")) {
        $delimiter = ";";
    }

    $rows = [];
    foreach ($lines as $line) {
        if (trim($line) === '') continue;
        $rows[] = str_getcsv($line, $delimiter, '"', "\\");
    }
    return $rows;
}

function convertToCsvUrl($url) {
    if (strpos($url, 'output=csv') !== false || strpos($url, 'format=csv') !== false || strpos($url, 'tqx=out:csv') !== false) {
        return $url;
    }
    
    if (preg_match('/\/d\/([a-zA-Z0-9-_]+)/', $url, $matches)) {
        $sheetId = $matches[1];
        $gid = 0;
        if (preg_match('/[#&?]gid=([0-9]+)/', $url, $gidMatches)) {
            $gid = $gidMatches[1];
        }
        return "https://docs.google.com/spreadsheets/d/{$sheetId}/export?format=csv&gid={$gid}";
    }
    return $url;
}

$action = $_GET['action'] ?? 'preview';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'get_saved_url') {
        $stmt = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key = 'google_sheets_url'");
        $stmt->execute();
        $savedUrl = $stmt->fetchColumn() ?: '';
        echo json_encode(["status" => "success", "url" => $savedUrl]);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true);
    $rawInput = trim($input['raw_text'] ?? $input['url'] ?? $_GET['url'] ?? '');

    if (empty($rawInput)) {
        $stmt = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key = 'google_sheets_url'");
        $stmt->execute();
        $rawInput = $stmt->fetchColumn();
    }

    if (empty($rawInput)) {
        throw new Exception("Data atau URL Google Sheets belum diisi.");
    }

    $rows = [];

    // AUTO-DETECT: Is this a URL or pasted table text?
    $isUrl = (strpos($rawInput, 'http://') === 0 || strpos($rawInput, 'https://') === 0) && strpos($rawInput, "\n") === false && strpos($rawInput, "\t") === false;

    if ($isUrl) {
        // Fetch via cURL
        $csvUrl = convertToCsvUrl($rawInput);

        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $csvUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_USERAGENT, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        
        $csvContent = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200 && !empty($csvContent) && strpos($csvContent, '<!DOCTYPE html>') === false) {
            $rows = parseCsvOrTsv($csvContent);
            // Save URL
            $stmtSave = $pdo->prepare("INSERT INTO settings (setting_key, setting_value) VALUES ('google_sheets_url', :url1) ON DUPLICATE KEY UPDATE setting_value = :url2");
            $stmtSave->execute(['url1' => $rawInput, 'url2' => $rawInput]);
        } else {
            throw new Exception("Gagal membaca tautan URL Google Sheets. Silakan gunakan metode 'Salin & Tempel (Copy-Paste)' langsung dari spreadsheet.");
        }
    } else {
        // Direct pasted table data (TSV / CSV)
        $rows = parseCsvOrTsv($rawInput);
    }

    if (count($rows) < 2) {
        throw new Exception("Data tabel tidak memiliki baris data yang cukup.");
    }

    $headerRow1 = $rows[0];
    $headerRow2 = $rows[1] ?? [];

    // Detect if row 2 is a sub-header (e.g. contains 'WAJIB', 'L', 'P' and no valid NIK)
    $row2Nik = preg_replace('/[^0-9]/', '', (string)($headerRow2[1] ?? ''));
    $isMultiHeader = (count($rows) > 2 && strlen($row2Nik) < 6);

    $headerMap = [];
    foreach ($headerRow1 as $idx => $colName) {
        $cleanCol = strtolower(trim($colName));
        if ($cleanCol !== '') {
            $headerMap[$cleanCol] = $idx;
        }
    }

    if ($isMultiHeader) {
        foreach ($headerRow2 as $idx => $colName) {
            $cleanCol = strtolower(trim($colName));
            if ($cleanCol !== '' && !isset($headerMap[$cleanCol])) {
                $headerMap[$cleanCol] = $idx;
            }
        }
    }

    $dataStartIndex = $isMultiHeader ? 2 : 1;
    $dataRows = array_slice($rows, $dataStartIndex);

    // Default year if not specified
    $defaultYear = (int)($input['year'] ?? $_GET['year'] ?? 0);
    if ($defaultYear === 0) {
        // If sheet only has agustus-desember and not januari-juli, likely 2025
        if (isset($headerMap['agustus']) && !isset($headerMap['januari'])) {
            $defaultYear = 2025;
        } else {
            $defaultYear = (int)date('Y');
        }
    }

    if ($action === 'preview' || $action === 'preview_raw') {
        echo json_encode([
            "status" => "success",
            "message" => "Berhasil membaca data (" . count($dataRows) . " baris)",
            "total_rows" => count($dataRows),
            "headers" => $headerRow1,
            "sample" => array_slice($dataRows, 0, 5)
        ]);
        exit;
    }

    if ($action === 'sync' || $action === 'sync_raw') {
        try {
            $pdo->exec("ALTER TABLE savings_mutasi MODIFY COLUMN bulan INT NULL DEFAULT 0");
        } catch (Exception $ignoreAlt) {}

        $pdo->beginTransaction();

        $countMembersUpdated = 0;
        $countMembersAdded = 0;
        $countSavingsAdded = 0;
        $countSavingsSkipped = 0;

        $stmt = $pdo->query("SELECT id, nik, nama, gender, telp, alamat, simpanan_pokok, simpanan_wajib, simpanan_sukarela FROM members");
        $existingMembers = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $memberMap = [];
        $memberNameMap = [];
        foreach ($existingMembers as $em) {
            $cleanNik = preg_replace('/[^0-9]/', '', (string)$em['nik']);
            if ($cleanNik) $memberMap[$cleanNik] = $em;
            $cleanNamaKey = strtolower(preg_replace('/\s+/', ' ', trim((string)$em['nama'])));
            if ($cleanNamaKey && !isset($memberNameMap[$cleanNamaKey])) {
                $memberNameMap[$cleanNamaKey] = $em;
            }
        }

        $stmtSav = $pdo->query("SELECT member_id, jenis, aksi, nominal, bulan, tahun FROM savings_mutasi WHERE aksi = 'setor'");
        $existingSavings = $stmtSav->fetchAll(PDO::FETCH_ASSOC);
        $savingsSet = [];
        $sukarelaSet = [];
        foreach ($existingSavings as $es) {
            if ($es['jenis'] === 'wajib') {
                $key = "{$es['member_id']}_{$es['bulan']}_{$es['tahun']}";
                $savingsSet[$key] = true;
            } elseif ($es['jenis'] === 'sukarela') {
                $sKey = "{$es['member_id']}_" . (float)$es['nominal'] . "_{$es['tahun']}";
                $sukarelaSet[$sKey] = true;
            }
        }

        $getVal = function($row, $keys) use ($headerMap) {
            foreach ($keys as $k) {
                $lk = strtolower(trim($k));
                if (isset($headerMap[$lk]) && isset($row[$headerMap[$lk]])) {
                    return trim($row[$headerMap[$lk]]);
                }
            }
            return null;
        };

        $insertMemberStmt = $pdo->prepare("INSERT INTO members (nik, nama, gender, telp, alamat, tanggal_daftar) VALUES (:nik, :nama, :gender, :telp, :alamat, NOW())");
        $updateMemberStmt = $pdo->prepare("UPDATE members SET nama = :nama, gender = :gender, telp = :telp, alamat = :alamat WHERE id = :id");
        
        $insertMutasiStmt = $pdo->prepare("INSERT INTO savings_mutasi (member_id, aksi, jenis, nominal, bulan, tahun, keterangan, tanggal) VALUES (:member_id, 'setor', :jenis, :nominal, :bulan, :tahun, :keterangan, NOW())");
        $updateMemberSavingsStmt = $pdo->prepare("UPDATE members SET simpanan_pokok = :p, simpanan_wajib = :w, simpanan_sukarela = :s WHERE id = :id");

        $bulanAliases = [
            1 => ["januari", "jan", "bulan 1"],
            2 => ["februari", "feb", "bulan 2"],
            3 => ["maret", "mar", "bulan 3"],
            4 => ["april", "apr", "bulan 4"],
            5 => ["mei", "may", "bulan 5"],
            6 => ["juni", "jun", "bulan 6"],
            7 => ["juli", "jul", "bulan 7"],
            8 => ["agustus", "agu", "agt", "aug", "bulan 8"],
            9 => ["september", "sep", "bulan 9"],
            10 => ["oktober", "okt", "oct", "bulan 10"],
            11 => ["november", "nov", "bulan 11"],
            12 => ["desember", "des", "dec", "bulan 12"]
        ];

        $bulanLong = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

        $parseNum = function($v) {
            if ($v === null || $v === '') return 0;
            $cleaned = preg_replace('/[^0-9]/', '', (string)$v);
            return (float)$cleaned;
        };

        foreach ($dataRows as $row) {
            $hasNikCol = isset($headerMap['nik']) || isset($headerMap['nik (16 digit)']) || isset($headerMap['no anggota']) || isset($headerMap['nomor anggota']) || isset($headerMap['id anggota']);
            $rawNik = $getVal($row, ['nik', 'nik (16 digit)', 'no anggota', 'nomor anggota', 'id anggota']);
            if (!$hasNikCol) {
                if (!$rawNik && isset($row[1]) && strlen(preg_replace('/[^0-9]/', '', (string)$row[1])) >= 12) {
                    $rawNik = $row[1];
                } elseif (!$rawNik && isset($row[0]) && strlen(preg_replace('/[^0-9]/', '', (string)$row[0])) >= 12) {
                    $rawNik = $row[0];
                }
            }
            
            $cleanNik = preg_replace('/[^0-9]/', '', (string)$rawNik);
            $namaRaw = $getVal($row, ['nama', 'nama lengkap', 'nama anggota']);
            $nama = $namaRaw ?: ($row[2] ?? $row[1] ?? '');
            $namaKey = strtolower(preg_replace('/\s+/', ' ', trim((string)$nama)));

            // Jika NIK kurang dari 12 digit (mis. kosong atau salah baca nominal), coba cocokkan dengan nama yang sudah ada
            $matchedMember = null;
            if (strlen($cleanNik) >= 12 && isset($memberMap[$cleanNik])) {
                $matchedMember = $memberMap[$cleanNik];
            } elseif (strlen($cleanNik) < 12) {
                if ($namaKey !== '' && isset($memberNameMap[$namaKey])) {
                    $matchedMember = $memberNameMap[$namaKey];
                    $cleanNik = preg_replace('/[^0-9]/', '', (string)$matchedMember['nik']);
                } else {
                    // Tolak angka pendek (mis. 100000 dari kolom Simpanan Pokok) agar tidak membuat anggota palsu
                    continue;
                }
            }
            if ($nama === '') $nama = 'Anggota ' . $cleanNik;
            
            // Gender detection (pertahankan gender lama jika di sheet tidak diisi)
            $gender = $matchedMember['gender'] ?? 'L';
            $rawGender = $getVal($row, ['gender', 'jenis kelamin', 'l/p', 'jenis kelamin (l/p)']);
            if ($rawGender) {
                $gender = strtoupper(substr(trim($rawGender), 0, 1)) === 'P' ? 'P' : 'L';
            } else {
                if (isset($headerMap['p']) && trim($row[$headerMap['p']] ?? '') !== '') {
                    $gender = 'P';
                } elseif (isset($headerMap['l']) && trim($row[$headerMap['l']] ?? '') !== '') {
                    $gender = 'L';
                }
            }

            $rawTelp = $getVal($row, ['telp', 'no telp', 'no whatsapp', 'no. whatsapp', 'whatsapp', 'telepon', 'hp', 'no hp']);
            $rawAlamat = $getVal($row, ['alamat', 'domisili']);

            $existingTelp = $matchedMember['telp'] ?? ($memberMap[$cleanNik]['telp'] ?? '-');
            $existingAlamat = $matchedMember['alamat'] ?? ($memberMap[$cleanNik]['alamat'] ?? '-');
            $telp = (!empty($rawTelp) && $rawTelp !== '-') ? $rawTelp : (!empty($existingTelp) ? $existingTelp : '-');
            $alamat = (!empty($rawAlamat) && $rawAlamat !== '-') ? $rawAlamat : (!empty($existingAlamat) ? $existingAlamat : '-');

            $memberId = null;
            if ($matchedMember || isset($memberMap[$cleanNik])) {
                $targetM = $matchedMember ?: $memberMap[$cleanNik];
                $memberId = $targetM['id'];
                $updateMemberStmt->execute([
                    'nama' => $nama,
                    'gender' => $gender,
                    'telp' => $telp,
                    'alamat' => $alamat,
                    'id' => $memberId
                ]);
                $memberMap[$cleanNik] = array_merge($targetM, ['nama' => $nama, 'gender' => $gender, 'telp' => $telp, 'alamat' => $alamat]);
                $countMembersUpdated++;
            } else {
                $insertMemberStmt->execute([
                    'nik' => $cleanNik,
                    'nama' => $nama,
                    'gender' => $gender,
                    'telp' => $telp,
                    'alamat' => $alamat
                ]);
                $memberId = $pdo->lastInsertId();
                $memberMap[$cleanNik] = [
                    'id' => $memberId,
                    'nik' => $cleanNik,
                    'nama' => $nama,
                    'gender' => $gender,
                    'telp' => $telp,
                    'alamat' => $alamat,
                    'simpanan_pokok' => 100000,
                    'simpanan_wajib' => 0,
                    'simpanan_sukarela' => 0
                ];
                if ($namaKey !== '') $memberNameMap[$namaKey] = $memberMap[$cleanNik];
                $countMembersAdded++;
            }

            $curDbPokok = isset($memberMap[$cleanNik]) ? (float)($memberMap[$cleanNik]['simpanan_pokok'] ?? 0) : 0;
            $curDbWajib = isset($memberMap[$cleanNik]) ? (float)($memberMap[$cleanNik]['simpanan_wajib'] ?? 0) : 0;
            $curDbSukarela = isset($memberMap[$cleanNik]) ? (float)($memberMap[$cleanNik]['simpanan_sukarela'] ?? 0) : 0;

            $valPokok = $parseNum($getVal($row, ['pokok', 'simpanan pokok']));
            $valSukarela = $parseNum($getVal($row, ['sukarela', 'simpanan sukarela']));
            $itemTahun = (int)($getVal($row, ['tahun']) ?: $defaultYear);

            // Simpanan Pokok Protection:
            $targetPokok = ($valPokok > 0) ? $valPokok : ($curDbPokok > 0 ? $curDbPokok : 100000);

            // Check if member already has a 'pokok' mutation in savings_mutasi
            $stmtCheckPokok = $pdo->prepare("SELECT COUNT(*) FROM savings_mutasi WHERE member_id = :id AND jenis = 'pokok'");
            $stmtCheckPokok->execute(['id' => $memberId]);
            $hasPokokMutasi = ($stmtCheckPokok->fetchColumn() > 0);

            if (!$hasPokokMutasi && $targetPokok > 0) {
                $insertMutasiStmt->execute([
                    'member_id' => $memberId,
                    'jenis' => 'pokok',
                    'nominal' => $targetPokok,
                    'bulan' => 0,
                    'tahun' => $itemTahun,
                    'keterangan' => 'Simpanan Pokok Anggota KKMP'
                ]);
                $countSavingsAdded++;
            }

            if ($valSukarela > 0) {
                $skKey = "{$memberId}_" . (float)$valSukarela . "_{$itemTahun}";
                if (!isset($sukarelaSet[$skKey])) {
                    $insertMutasiStmt->execute([
                        'member_id' => $memberId,
                        'jenis' => 'sukarela',
                        'nominal' => $valSukarela,
                        'bulan' => 0,
                        'tahun' => $itemTahun,
                        'keterangan' => 'Import Google Sheets: Saldo Sukarela'
                    ]);
                    $sukarelaSet[$skKey] = true;
                    $countSavingsAdded++;
                } else {
                    $countSavingsSkipped++;
                }
            }

            foreach ($bulanAliases as $monthNum => $aliases) {
                $valWajib = $parseNum($getVal($row, $aliases));

                if ($valWajib > 0) {
                    $sKey = "{$memberId}_{$monthNum}_{$itemTahun}";
                    if (!isset($savingsSet[$sKey])) {
                        $insertMutasiStmt->execute([
                            'member_id' => $memberId,
                            'jenis' => 'wajib',
                            'nominal' => $valWajib,
                            'bulan' => $monthNum,
                            'tahun' => $itemTahun,
                            'keterangan' => "Setoran Wajib {$bulanLong[$monthNum]} {$itemTahun} (Google Sheets)"
                        ]);
                        $savingsSet[$sKey] = true;
                        $countSavingsAdded++;
                    } else {
                        $countSavingsSkipped++;
                    }
                }
            }

            // Calculate exact sums from mutasi
            $stmtSum = $pdo->prepare("SELECT 
                COALESCE(SUM(CASE WHEN jenis='pokok' AND aksi='setor' THEN nominal WHEN jenis='pokok' AND aksi='tarik' THEN -nominal ELSE 0 END), 0) as p,
                COALESCE(SUM(CASE WHEN jenis='wajib' AND aksi='setor' THEN nominal WHEN jenis='wajib' AND aksi='tarik' THEN -nominal ELSE 0 END), 0) as w,
                COALESCE(SUM(CASE WHEN jenis='sukarela' AND aksi='setor' THEN nominal WHEN jenis='sukarela' AND aksi='tarik' THEN -nominal ELSE 0 END), 0) as s
                FROM savings_mutasi WHERE member_id = :id");
            $stmtSum->execute(['id' => $memberId]);
            $tot = $stmtSum->fetch(PDO::FETCH_ASSOC);

            // STRICT NON-DESTRUCTIVE SAFE MERGE:
            // If existing database balance is higher (e.g. prior historical balance 2025), break it down into detailed monthly records!
            $mutasiW = (float)$tot['w'];
            if ($curDbWajib > $mutasiW) {
                $diffW = $curDbWajib - $mutasiW;
                $wajibMonthly = 50000;
                
                // Typical 2025 sequence was August to December (8, 9, 10, 11, 12), then earlier months if any
                $possibleMonths2025 = [8, 9, 10, 11, 12, 7, 6, 5, 4, 3, 2, 1];
                $allocated = 0;
                
                $stmtTaken = $pdo->prepare("SELECT bulan FROM savings_mutasi WHERE member_id = :id AND jenis = 'wajib' AND tahun = 2025");
                $stmtTaken->execute(['id' => $memberId]);
                $takenMonths = $stmtTaken->fetchAll(PDO::FETCH_COLUMN);
                
                foreach ($possibleMonths2025 as $mNum) {
                    if ($allocated >= $diffW) break;
                    if (!in_array($mNum, $takenMonths)) {
                        $allocAmount = min($wajibMonthly, $diffW - $allocated);
                        if ($allocAmount > 0) {
                            $insertMutasiStmt->execute([
                                'member_id' => $memberId,
                                'jenis' => 'wajib',
                                'nominal' => $allocAmount,
                                'bulan' => $mNum,
                                'tahun' => 2025,
                                'keterangan' => "Setoran Wajib {$bulanLong[$mNum]} 2025"
                            ]);
                            $allocated += $allocAmount;
                        }
                    }
                }
                
                if ($allocated < $diffW) {
                    $remainder = $diffW - $allocated;
                    $insertMutasiStmt->execute([
                        'member_id' => $memberId,
                        'jenis' => 'wajib',
                        'nominal' => $remainder,
                        'bulan' => 12,
                        'tahun' => 2025,
                        'keterangan' => "Setoran Wajib Tambahan 2025"
                    ]);
                }
                $mutasiW = $curDbWajib;
            }

            // Also clean up any legacy lump-sum entries with bulan = 0 for this member
            $stmtLegacyClean = $pdo->prepare("SELECT id, nominal FROM savings_mutasi WHERE member_id = :id AND jenis = 'wajib' AND (bulan = 0 OR bulan IS NULL OR keterangan LIKE '%Periode Sebelumnya%')");
            $stmtLegacyClean->execute(['id' => $memberId]);
            $legRows = $stmtLegacyClean->fetchAll(PDO::FETCH_ASSOC);
            foreach ($legRows as $lr) {
                $delStmt = $pdo->prepare("DELETE FROM savings_mutasi WHERE id = :id");
                $delStmt->execute(['id' => $lr['id']]);
                
                $nom = (float)$lr['nominal'];
                $wajibMonthly = 50000;
                $possibleMonths2025 = [8, 9, 10, 11, 12, 7, 6, 5, 4, 3, 2, 1];
                $allocated = 0;
                
                $stmtTaken = $pdo->prepare("SELECT bulan FROM savings_mutasi WHERE member_id = :id AND jenis = 'wajib' AND tahun = 2025");
                $stmtTaken->execute(['id' => $memberId]);
                $taken = $stmtTaken->fetchAll(PDO::FETCH_COLUMN);
                
                foreach ($possibleMonths2025 as $mNum) {
                    if ($allocated >= $nom) break;
                    if (!in_array($mNum, $taken)) {
                        $allocAmount = min($wajibMonthly, $nom - $allocated);
                        if ($allocAmount > 0) {
                            $insertMutasiStmt->execute([
                                'member_id' => $memberId,
                                'jenis' => 'wajib',
                                'nominal' => $allocAmount,
                                'bulan' => $mNum,
                                'tahun' => 2025,
                                'keterangan' => "Setoran Wajib {$bulanLong[$mNum]} 2025"
                            ]);
                            $allocated += $allocAmount;
                        }
                    }
                }
            }

            $finalPokok = max($targetPokok, (float)$tot['p'], $curDbPokok, 100000);
            $finalWajib = max($mutasiW, $curDbWajib);
            $finalSukarela = max((float)$tot['s'], $curDbSukarela);

            $updateMemberSavingsStmt->execute([
                'p' => $finalPokok,
                'w' => $finalWajib,
                's' => $finalSukarela,
                'id' => $memberId
            ]);
        }

        $pdo->commit();

        echo json_encode([
            "status" => "success",
            "message" => "Sinkronisasi Berhasil!",
            "summary" => [
                "anggota_baru" => $countMembersAdded,
                "anggota_diperbarui" => $countMembersUpdated,
                "mutasi_simpanan_masuk" => $countSavingsAdded,
                "mutasi_simpanan_dilewati" => $countSavingsSkipped
            ]
        ]);
        exit;
    }

} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}