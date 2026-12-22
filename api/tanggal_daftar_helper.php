<?php
/**
 * Helper: menentukan tanggal_daftar anggota berdasarkan setoran Simpanan Pokok pertama.
 *
 * Aturan:
 *  - Ambil mutasi pokok (aksi = 'setor') dengan periode valid (bulan 1-12) yang paling awal
 *    berdasarkan tahun, bulan, lalu id.
 *  - Jika bulan/tahun periode sama dengan bulan/tahun waktu input (kolom `tanggal`),
 *    gunakan waktu input tersebut (lebih presisi).
 *  - Jika berbeda (mis. data import saldo awal), gunakan tanggal 1 pada periode tersebut.
 *  - Jika tidak ada mutasi pokok dengan periode valid (bulan = 0), kembalikan null (tidak diubah).
 */
function hitungTanggalDaftarDariPokok($pdo, $member_id) {
    $stmt = $pdo->prepare("SELECT bulan, tahun, tanggal FROM savings_mutasi
        WHERE member_id = :id AND jenis = 'pokok' AND aksi = 'setor'
          AND bulan BETWEEN 1 AND 12 AND tahun >= 2000
        ORDER BY tahun ASC, bulan ASC, id ASC LIMIT 1");
    $stmt->execute(['id' => $member_id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) return null;

    $bulan = (int)$row['bulan'];
    $tahun = (int)$row['tahun'];
    $ts = !empty($row['tanggal']) ? strtotime($row['tanggal']) : false;

    if ($ts && (int)date('n', $ts) === $bulan && (int)date('Y', $ts) === $tahun) {
        return date('Y-m-d H:i:s', $ts);
    }
    return sprintf('%04d-%02d-01 00:00:00', $tahun, $bulan);
}

/**
 * Perbarui tanggal_daftar satu anggota. Mengembalikan tanggal baru, atau null jika tidak diubah.
 */
function syncTanggalDaftarAnggota($pdo, $member_id) {
    $baru = hitungTanggalDaftarDariPokok($pdo, $member_id);
    if ($baru === null) return null;
    $pdo->prepare("UPDATE members SET tanggal_daftar = :tgl WHERE id = :id")
        ->execute(['tgl' => $baru, 'id' => $member_id]);
    return $baru;
}
