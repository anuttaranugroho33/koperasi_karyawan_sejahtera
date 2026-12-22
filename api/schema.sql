-- ============================================================
-- KKMP KASIR - SKEMA DATABASE MySQL (v2.0 - Full Migration)
-- Database: cililitankopkel_database
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Pengguna & RBAC
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `username` VARCHAR(50) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `role` ENUM('admin', 'kasir', 'pengurus', 'pengawas') NOT NULL DEFAULT 'kasir',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Pengaturan & Branding Koperasi
DROP TABLE IF EXISTS `settings`;
CREATE TABLE `settings` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `setting_key` VARCHAR(100) NOT NULL UNIQUE,
    `setting_value` LONGTEXT,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Kategori Produk
DROP TABLE IF EXISTS `kategori`;
CREATE TABLE `kategori` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `nama` VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Master Produk
DROP TABLE IF EXISTS `produk`;
CREATE TABLE `produk` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `barcode` VARCHAR(100) DEFAULT NULL,
    `nama` VARCHAR(200) NOT NULL,
    `kategori` VARCHAR(100) DEFAULT NULL,
    `harga_beli` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `harga_jual` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `stok` INT NOT NULL DEFAULT 0,
    `expired_date` DATE DEFAULT NULL,
    `dana_operasional` DECIMAL(15,2) DEFAULT 0,
    `reprint_label` TINYINT(1) DEFAULT 0,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Master Anggota Koperasi (Karyawan)
DROP TABLE IF EXISTS `members`;
CREATE TABLE `members` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `nik` VARCHAR(20) NOT NULL UNIQUE,
    `nip` VARCHAR(30) DEFAULT NULL,
    `nama` VARCHAR(150) NOT NULL,
    `departemen` VARCHAR(100) DEFAULT NULL,
    `jabatan` VARCHAR(100) DEFAULT NULL,
    `status_karyawan` ENUM('aktif', 'resign', 'cuti') DEFAULT 'aktif',
    `plafon_kredit` DECIMAL(15,2) DEFAULT 1000000,
    `gender` ENUM('L', 'P') DEFAULT 'L',
    `telp` VARCHAR(50) DEFAULT NULL,
    `alamat` TEXT,
    `poin` INT DEFAULT 0,
    `simpanan_pokok` DECIMAL(15,2) DEFAULT 0,
    `simpanan_wajib` DECIMAL(15,2) DEFAULT 0,
    `simpanan_sukarela` DECIMAL(15,2) DEFAULT 0,
    `tanggal_daftar` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Mutasi Simpanan Anggota
DROP TABLE IF EXISTS `savings_mutasi`;
CREATE TABLE `savings_mutasi` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `member_id` INT NOT NULL,
    `aksi` ENUM('setor', 'tarik') NOT NULL,
    `jenis` ENUM('pokok', 'wajib', 'sukarela') NOT NULL,
    `nominal` DECIMAL(15,2) NOT NULL,
    `bulan` TINYINT DEFAULT NULL,
    `tahun` INT DEFAULT NULL,
    `keterangan` TEXT,
    `tanggal` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Master Supplier
DROP TABLE IF EXISTS `suppliers`;
CREATE TABLE `suppliers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `nama` VARCHAR(150) NOT NULL,
    `telp` VARCHAR(50) DEFAULT NULL,
    `alamat` TEXT,
    `kategori` VARCHAR(100) DEFAULT 'Umum',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. Header Pembelian Stok (Purchases)
DROP TABLE IF EXISTS `purchases`;
CREATE TABLE `purchases` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `nota` VARCHAR(100) DEFAULT NULL,
    `supplier_id` INT DEFAULT NULL,
    `supplier_nama` VARCHAR(150) DEFAULT NULL,
    `tanggal` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `total` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `status` ENUM('Lunas', 'Hutang') DEFAULT 'Lunas',
    `keterangan` TEXT,
    FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. Detail Item Pembelian
DROP TABLE IF EXISTS `purchase_items`;
CREATE TABLE `purchase_items` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `purchase_id` INT NOT NULL,
    `produk_id` INT NOT NULL,
    `nama_produk` VARCHAR(200) NOT NULL,
    `qty` INT NOT NULL DEFAULT 1,
    `harga_beli` DECIMAL(15,2) NOT NULL,
    FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`produk_id`) REFERENCES `produk`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. Header Transaksi Penjualan Kasir (POS)
DROP TABLE IF EXISTS `transaksi`;
CREATE TABLE `transaksi` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `tanggal` DATETIME NOT NULL,
    `total` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `bayar` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `kembalian` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `member_id` INT DEFAULT NULL,
    `member_nama` VARCHAR(150) DEFAULT NULL,
    `kasir_username` VARCHAR(50) NOT NULL,
    `metode` VARCHAR(50) DEFAULT 'Tunai',
    `payroll_settled` TINYINT(1) DEFAULT 0,
    FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. Detail Item Transaksi Penjualan
DROP TABLE IF EXISTS `transaksi_items`;
CREATE TABLE `transaksi_items` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `transaksi_id` BIGINT NOT NULL,
    `produk_id` INT NOT NULL,
    `nama_produk` VARCHAR(200) NOT NULL,
    `harga_beli` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `harga_jual` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `qty` INT NOT NULL DEFAULT 1,
    `subtotal` DECIMAL(15,2) NOT NULL DEFAULT 0,
    FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. Pengeluaran / Beban Operasional
DROP TABLE IF EXISTS `pengeluaran`;
CREATE TABLE `pengeluaran` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `tanggal` DATE NOT NULL,
    `kategori` VARCHAR(100) NOT NULL,
    `nama` VARCHAR(200) NOT NULL,
    `nominal` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `purchase_id` INT DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. Tutup Buku Shift Kasir (Daily Closing)
DROP TABLE IF EXISTS `closing_history`;
CREATE TABLE `closing_history` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `tanggal` DATETIME NOT NULL,
    `kasir` VARCHAR(50) NOT NULL,
    `transaksi_count` INT NOT NULL DEFAULT 0,
    `total_penjualan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_tunai` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_non_tunai` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `saldo_fisik` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `selisih` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `catatan` TEXT,
    `status` ENUM('SESUAI', 'LEBIH', 'KURANG') NOT NULL DEFAULT 'SESUAI'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 14. Stok Opname Log
DROP TABLE IF EXISTS `stok_opname_log`;
CREATE TABLE `stok_opname_log` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `tanggal` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `produk_id` INT NOT NULL,
    `nama_produk` VARCHAR(200) NOT NULL,
    `stok_sistem` INT NOT NULL,
    `stok_fisik` INT NOT NULL,
    `selisih` INT NOT NULL,
    `alasan` TEXT,
    FOREIGN KEY (`produk_id`) REFERENCES `produk`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 15. Arsip Riwayat SHU
DROP TABLE IF EXISTS `shu_history`;
CREATE TABLE `shu_history` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `tanggal` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `periode` INT NOT NULL,
    `laba_bersih` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_dibagikan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `details_json` LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16. Void Log (Arsip Pembatalan Transaksi)
DROP TABLE IF EXISTS `void_log`;
CREATE TABLE `void_log` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `transaksi_id` BIGINT NOT NULL,
    `tanggal_transaksi` DATETIME NOT NULL,
    `voided_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `voided_by` VARCHAR(50) NOT NULL,
    `metode` VARCHAR(50) DEFAULT NULL,
    `total` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `member_nama` VARCHAR(150) DEFAULT NULL,
    `details_json` LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 17. Audit Trail Log
DROP TABLE IF EXISTS `audit_log`;
CREATE TABLE `audit_log` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `timestamp` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `user` VARCHAR(50) NOT NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 18. Pinjaman Anggota (Simpan Pinjam)
DROP TABLE IF EXISTS `pinjaman`;
CREATE TABLE `pinjaman` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `kode_pinjaman` VARCHAR(30) NOT NULL UNIQUE,
    `member_id` INT NOT NULL,
    `nominal` DECIMAL(15,2) NOT NULL,
    `tenor_bulan` INT NOT NULL DEFAULT 1,
    `bunga_persen` DECIMAL(5,2) NOT NULL DEFAULT 1.50,
    `jenis_bunga` ENUM('flat', 'menurun') DEFAULT 'flat',
    `biaya_admin` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_bunga` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_bayar` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `angsuran_per_bulan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `sisa_pokok` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `sisa_tagihan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `keperluan` TEXT,
    `status` ENUM('pending', 'approved', 'rejected', 'active', 'paid_off') DEFAULT 'pending',
    `tanggal_pengajuan` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `tanggal_disetujui` DATETIME DEFAULT NULL,
    `tanggal_cair` DATETIME DEFAULT NULL,
    `disetujui_oleh` VARCHAR(50) DEFAULT NULL,
    `catatan` TEXT,
    FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 19. Jadwal & Pembayaran Angsuran Pinjaman
DROP TABLE IF EXISTS `angsuran_pinjaman`;
CREATE TABLE `angsuran_pinjaman` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `pinjaman_id` BIGINT NOT NULL,
    `member_id` INT NOT NULL,
    `angsuran_ke` INT NOT NULL,
    `jatuh_tempo` DATE NOT NULL,
    `pokok` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `bunga` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_angsuran` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `status` ENUM('belum', 'lunas') DEFAULT 'belum',
    `tanggal_bayar` DATETIME DEFAULT NULL,
    `metode_bayar` ENUM('Tunai', 'Transfer', 'Potong Gaji') DEFAULT 'Potong Gaji',
    `keterangan` TEXT,
    FOREIGN KEY (`pinjaman_id`) REFERENCES `pinjaman`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 20. Batch Potong Gaji (Payroll Deduction)
DROP TABLE IF EXISTS `payroll_batches`;
CREATE TABLE `payroll_batches` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `bulan` TINYINT NOT NULL,
    `tahun` INT NOT NULL,
    `total_simpanan_wajib` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_angsuran_pinjaman` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_kredit_toko` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_potongan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `status` ENUM('draft', 'confirmed') DEFAULT 'draft',
    `created_by` VARCHAR(50) DEFAULT NULL,
    `confirmed_at` DATETIME DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uniq_periode` (`bulan`, `tahun`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 21. Rincian Potong Gaji per Anggota
DROP TABLE IF EXISTS `payroll_items`;
CREATE TABLE `payroll_items` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `batch_id` INT NOT NULL,
    `member_id` INT NOT NULL,
    `simpanan_wajib` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `angsuran_pinjaman` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `kredit_toko` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `total_potongan` DECIMAL(15,2) NOT NULL DEFAULT 0,
    `status` ENUM('pending', 'paid') DEFAULT 'pending',
    FOREIGN KEY (`batch_id`) REFERENCES `payroll_batches`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- DATA AWAL (Default Admin Account)
-- Password default 'password' (bcrypt) - segera ganti di menu Pengaturan!
-- ============================================================
INSERT INTO `users` (`username`, `password`, `role`) VALUES
('admin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');

-- Default Settings
INSERT INTO `settings` (`setting_key`, `setting_value`) VALUES
('nama_koperasi', 'Koperasi Konsumen Karyawan APP Abadi'),
('alamat', ''),
('telepon', ''),
('logo', ''),
('qris_image', ''),
('modal_awal', '0'),
('pokok_default', '100000'),
('wajib_default', '50000'),
('bunga_pinjaman_default', '1.5'),
('biaya_admin_pinjaman', '0'),
('plafon_kredit_default', '1000000'),
('point_rate_trans', '1'),
('point_rate_nominal', '1000'),
('bank_name', ''),
('bank_account', ''),
('bank_holder', '');
