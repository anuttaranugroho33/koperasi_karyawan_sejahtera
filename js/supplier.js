// Supplier Management Logic for KKMP
const modalSupplier = new bootstrap.Modal(document.getElementById('modalSupplier'));
const formSupplier = document.getElementById('form-supplier');
const supplierList = document.getElementById('supplier-list');

const renderSuppliers = async () => {
    if (!supplierList) return;
    supplierList.innerHTML = '<tr><td colspan="4" class="text-center py-5 text-muted">Memuat data...</td></tr>';
    
    try {
        const resp = await apiGet('supplier.php');
        if (resp.status === 'success') {
            const suppliers = resp.data || [];
            supplierList.innerHTML = '';

            if (suppliers.length === 0) {
                supplierList.innerHTML = '<tr><td colspan="4" class="text-center py-5 text-muted">Belum ada data supplier. Klik tombol di atas untuk menambah.</td></tr>';
                return;
            }

            suppliers.forEach((s) => {
                const tr = document.createElement('tr');
                tr.className = 'animate-fade';
                tr.innerHTML = `
                    <td class="ps-4">
                        <div class="fw-bold text-dark text-uppercase">${s.nama}</div>
                        <div class="small text-muted">${s.alamat || '-'}</div>
                    </td>
                    <td>
                        <div class="small fw-bold text-dark">${s.telp}</div>
                    </td>
                    <td>
                        <span class="badge bg-light text-dark border px-3">${s.kategori || 'Umum'}</span>
                    </td>
                    <td class="text-end pe-4">
                        <div class="d-flex justify-content-end gap-2">
                            <button class="btn btn-sm btn-outline-primary border-0" onclick="editSupplier('${s.id}')">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-danger border-0" onclick="deleteSupplier('${s.id}')">
                                <i class="fas fa-trash-alt"></i>
                            </button>
                        </div>
                    </td>
                `;
                supplierList.appendChild(tr);
            });
        }
    } catch (e) {
        console.error("Gagal memuat supplier", e);
    }
};

window.resetForm = () => {
    formSupplier.reset();
    document.getElementById('supplier-id').value = '';
    document.getElementById('modalTitle').innerText = 'Tambah Supplier Baru';
};

window.editSupplier = async (id) => {
    try {
        const resp = await apiGet('supplier.php');
        if (resp.status === 'success' && resp.data) {
            const s = resp.data.find(item => item.id == id);
            if (!s) return;

            document.getElementById('supplier-id').value = s.id;
            document.getElementById('supplier-nama').value = s.nama;
            document.getElementById('supplier-telp').value = s.telp;
            document.getElementById('supplier-alamat').value = s.alamat;
            document.getElementById('supplier-kategori').value = s.kategori;
            
            document.getElementById('modalTitle').innerText = 'Edit Supplier: ' + s.nama;
            modalSupplier.show();
        }
    } catch (e) {
        console.error("Error fetching supplier data for edit", e);
    }
};

window.deleteSupplier = async (id) => {
    if (confirm(`Hapus data supplier ini?`)) {
        try {
            const resp = await apiDelete(`supplier.php?id=${id}`);
            if (resp.status === 'success') {
                if (window.writeLog) window.writeLog('HAPUS_SUPPLIER', `Menghapus supplier ID: ${id}`);
                await renderSuppliers();
            } else {
                alert(resp.message || "Gagal menghapus supplier");
            }
        } catch (e) {
            console.error("Gagal menghapus supplier", e);
        }
    }
};

formSupplier.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('supplier-id').value;
    const nama = document.getElementById('supplier-nama').value;
    const telp = document.getElementById('supplier-telp').value;
    const alamat = document.getElementById('supplier-alamat').value;
    const kategori = document.getElementById('supplier-kategori').value;

    const data = { nama, telp, alamat, kategori };

    try {
        let resp;
        if (id) {
            resp = await apiPut(`supplier.php?id=${id}`, data);
        } else {
            resp = await apiPost('supplier.php', data);
        }

        if (resp.status === 'success') {
            if (window.writeLog) window.writeLog(id ? 'EDIT_SUPPLIER' : 'TAMBAH_SUPPLIER', `${id ? 'Mengubah' : 'Menambah'} supplier: ${nama}`);
            modalSupplier.hide();
            await renderSuppliers();
        } else {
            alert(resp.message || "Gagal menyimpan supplier");
        }
    } catch (e) {
        console.error("Gagal simpan supplier", e);
    }
});

const renderHutangList = async () => {
    const hutangList = document.getElementById('hutang-list');
    const noHutangMsg = document.getElementById('no-hutang-msg');
    
    if (!hutangList) return;
    hutangList.innerHTML = '';

    try {
        const resp = await apiGet('laporan.php?type=purchases&search=');
        if (resp.status === 'success' && resp.data) {
            const listHutang = resp.data.filter(p => p.status === 'Hutang');

            if (listHutang.length === 0) {
                if(noHutangMsg) noHutangMsg.classList.remove('d-none');
                return;
            }

            if(noHutangMsg) noHutangMsg.classList.add('d-none');
            listHutang.forEach((p) => {
                const tr = document.createElement('tr');
                tr.className = 'animate-fade';
                tr.innerHTML = `
                    <td class="ps-4">
                        <div class="fw-bold text-dark">${window.formatTanggal ? window.formatTanggal(p.tanggal) : p.tanggal}</div>
                    </td>
                    <td>
                        <div class="fw-bold text-dark">${(p.supplier_nama || p.supplierNama || '').toUpperCase()}</div>
                        <div class="small text-muted">Nota: ${p.nota || '-'}</div>
                    </td>
                    <td class="text-end fw-bold text-danger">
                        ${window.formatRupiah ? window.formatRupiah(p.total) : p.total}
                    </td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-success btn-pill px-4 fw-bold shadow-sm" onclick="lunasiHutang('${p.id}')">
                            <i class="fas fa-check-circle me-1"></i>LUNASI
                        </button>
                    </td>
                `;
                hutangList.appendChild(tr);
            });
        }
    } catch (e) {
        console.error("Gagal memuat daftar hutang", e);
    }
};

window.lunasiHutang = async (id) => {
    if (!confirm(`Konfirmasi pelunasan hutang ini?`)) return;

    try {
        const resp = await apiPost(`belanja.php?action=pay_debt&id=${id}`, {});
        if (resp.status === 'success') {
            // Cegah double-counting HPP di Laba Rugi: hapus jika pelunasan hutang masuk sebagai Belanja Barang di pengeluaran
            try {
                const expRes = await apiGet('pengeluaran.php');
                const expList = Array.isArray(expRes?.data) ? expRes.data : (expRes?.data?.data || []);
                const autoExp = expList.filter(b => b.kategori === 'Belanja Barang' || (b.nama && (b.nama.startsWith('Pembelian Nota') || b.nama.startsWith('Pelunasan Hutang'))));
                for (const item of autoExp) {
                    try { await apiDelete(`pengeluaran.php?id=${item.id}`); } catch (_) {}
                }
            } catch (_) {}

            if (window.writeLog) window.writeLog('PELUNASAN_HUTANG', `Melunasi hutang ID: ${id}`);
            
            await renderHutangList();
            if (window.showToast) window.showToast("<i class='fas fa-check-circle me-2'></i>Hutang Berhasil Dilunasi!");
            else alert("Hutang Berhasil Dilunasi!");
        } else {
            alert(resp.message || "Gagal melunasi hutang");
        }
    } catch (e) {
        console.error("Error melunasi hutang", e);
    }
};

const initSupplier = () => {
    renderSuppliers();
    renderHutangList();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSupplier);
} else {
    initSupplier();
}
