// Product Management for KKMP (v2.0 Client-Server)

let produkTableBody = null;
let formProduk = null;
let modalProduk = null;
let currentProducts = [];

const getElements = () => {
    if (!produkTableBody) produkTableBody = document.getElementById('produk-table-body');
    if (!formProduk) formProduk = document.getElementById('form-produk');
    if (!modalProduk) {
        const modalEl = document.getElementById('modalProduk');
        if (modalEl && typeof bootstrap !== 'undefined') {
            modalProduk = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        }
    }
};

const renderProduk = async (dataOverride = null) => {
    getElements();
    const role = (sessionStorage.getItem('kkmp_role') || 'kasir').toLowerCase();
    
    if (!produkTableBody) {
        console.warn("produkTableBody element not found!");
        return;
    }

    if (!dataOverride) {
        produkTableBody.innerHTML = '<tr><td colspan="10" class="text-center p-5 text-muted"><div class="spinner-border spinner-border-sm text-danger me-2"></div>Memuat data produk...</td></tr>';
    }
    
    await loadKategoriOptions();

    let products = dataOverride;
    if (!products) {
        try {
            const resp = await window.apiGet('produk.php');
            if (resp && resp.status === 'success' && Array.isArray(resp.data)) {
                products = resp.data;
                currentProducts = products;
            } else {
                products = [];
            }
        } catch (e) {
            console.error("Gagal memuat produk:", e);
            products = [];
        }
    }

    produkTableBody.innerHTML = '';

    // Role-based UI adjustments
    if (role !== 'admin') {
        const adminElements = document.querySelectorAll('.admin-only');
        adminElements.forEach(el => el.classList.add('d-none'));
        
        const hargaBeliHeader = document.querySelector('th:nth-child(6)');
        if (hargaBeliHeader && hargaBeliHeader.innerText.includes('BELI')) {
            hargaBeliHeader.style.display = 'none';
        }
        const aksiHeader = document.querySelector('th:nth-child(10)');
        if (aksiHeader && (aksiHeader.innerText === 'AKSI' || aksiHeader.innerText.includes('ACTION'))) {
            aksiHeader.style.display = 'none';
        }
    }

    if (!products || products.length === 0) {
        produkTableBody.innerHTML = '<tr><td colspan="10" class="text-center p-5 text-muted"><i class="fas fa-box-open fa-2x mb-2 d-block text-secondary"></i>Belum ada data produk di database.</td></tr>';
        return;
    }

    products.forEach((p) => {
        const tr = document.createElement('tr');
        const needsReprint = p.reprint_label == 1 || p.reprint_label === true || p.reprint_label === '1';
        const hargaBeli = parseFloat(p.harga_beli) || 0;
        const hargaJual = parseFloat(p.harga_jual) || 0;
        const stok = parseInt(p.stok) || 0;
        
        tr.innerHTML = `
            <td class="ps-3 text-center"><input type="checkbox" class="product-checkbox" data-id="${p.id}"></td>
            <td class="text-center font-monospace small" style="color: #64748b;">#${p.id}</td>
            <td class="font-monospace fw-bold" style="font-size: 0.85rem; color: #475569;">${p.barcode || '-'}</td>
            <td>
                <div class="fw-bold text-dark" style="font-size: 0.92rem;">${window.capitalizeText ? window.capitalizeText(p.nama) : (p.nama || '-')}</div>
                ${needsReprint ? '<span class="badge bg-warning text-dark mt-1" style="font-size: 0.65rem; letter-spacing: 0.5px; font-weight: 800;">PERLU CETAK ULANG</span>' : ''}
            </td>
            <td><span class="badge bg-light text-dark border fw-semibold px-2 py-1">${p.kategori || 'Umum'}</span></td>
            <td class="text-end font-monospace" style="${role !== 'admin' ? 'display:none' : ''}">${window.formatRupiah ? window.formatRupiah(hargaBeli) : 'Rp ' + hargaBeli.toLocaleString('id-ID')}</td>
            <td class="text-end font-monospace fw-bold text-danger">${window.formatRupiah ? window.formatRupiah(hargaJual) : 'Rp ' + hargaJual.toLocaleString('id-ID')}</td>
            <td class="text-center">
                <span class="badge rounded-pill ${stok <= 0 ? 'bg-danger' : (stok < 10 ? 'bg-warning text-dark' : 'bg-primary')} px-3" style="min-width: 45px; font-size: 0.82rem;">${stok}</span>
            </td>
            <td class="text-center">
                ${(() => {
                    if (!p.expired_date) return '<span class="text-muted small">-</span>';
                    const exp = new Date(p.expired_date);
                    const today = new Date();
                    const diffTime = exp - today;
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    
                    if (diffDays < 0) return '<span class="badge bg-danger rounded-pill px-2" style="font-size: 0.7rem;">EXPIRED</span>';
                    if (diffDays < 90) return `<span class="badge bg-warning text-dark rounded-pill px-2" style="font-size: 0.7rem;">${diffDays} Hari</span>`;
                    return '<span class="badge bg-success rounded-pill px-2" style="font-size: 0.7rem;">AMAN</span>';
                })()}
            </td>
            <td class="text-center" style="${role !== 'admin' ? 'display:none' : ''}">
                <div class="action-container justify-content-center d-flex gap-1">
                    <button class="btn btn-sm btn-outline-warning" onclick="quickBelanja('${p.id}')" title="Belanja Stok">
                        <i class="fas fa-cart-plus"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-primary" onclick="editProduk('${p.id}')" title="Edit Produk">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="deleteProduk('${p.id}')" title="Hapus">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        produkTableBody.appendChild(tr);
    });
};

const loadKategoriOptions = async () => {
    try {
        const resp = await window.apiGet('kategori.php');
        if (resp && resp.status === 'success' && Array.isArray(resp.data)) {
            const categories = resp.data;
            const datalist = document.getElementById('kategori-list');
            if (datalist) {
                datalist.innerHTML = '';
                categories.forEach(k => {
                    const catName = typeof k === 'object' ? (k.nama || k.nama_kategori || '') : k;
                    if (catName) {
                        const option = document.createElement('option');
                        option.value = catName;
                        datalist.appendChild(option);
                    }
                });
            }

            const filterDropdown = document.getElementById('filter-kategori-table');
            if (filterDropdown) {
                filterDropdown.innerHTML = '<option value="">Semua Kategori</option>';
                categories.forEach(k => {
                    const catName = typeof k === 'object' ? (k.nama || k.nama_kategori || '') : k;
                    if (catName) {
                        const option = document.createElement('option');
                        option.value = catName;
                        option.innerText = catName;
                        filterDropdown.appendChild(option);
                    }
                });
            }
        }
    } catch (e) {
        console.error("Error loading kategori:", e);
    }
};

window.filterProdukTable = () => {
    const searchVal = (document.getElementById('search-produk-table')?.value || '').toLowerCase().trim();
    const catVal = (document.getElementById('filter-kategori-table')?.value || '').toLowerCase().trim();
    const stokVal = document.getElementById('filter-stok-table')?.value || '';

    let filtered = currentProducts.filter(p => {
        const matchSearch = !searchVal || 
            (p.nama && p.nama.toLowerCase().includes(searchVal)) || 
            (p.barcode && p.barcode.toLowerCase().includes(searchVal)) ||
            (p.id && p.id.toString().includes(searchVal));

        const matchCat = !catVal || (p.kategori && p.kategori.toLowerCase() === catVal);

        let matchStok = true;
        const stok = parseInt(p.stok) || 0;
        if (stokVal === 'low') matchStok = stok > 0 && stok < 10;
        else if (stokVal === 'empty') matchStok = stok <= 0;
        else if (stokVal === 'reprint') matchStok = (p.reprint_label == 1 || p.reprint_label === true || p.reprint_label === '1');

        return matchSearch && matchCat && matchStok;
    });

    renderProduk(filtered);
};

const resetProdukForm = () => {
    getElements();
    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) modalTitle.innerText = 'Tambah Produk';
    const idEl = document.getElementById('produk-id'); if (idEl) idEl.value = '';
    const bcEl = document.getElementById('produk-barcode'); if (bcEl) bcEl.value = '';
    const expEl = document.getElementById('produk-expired'); if (expEl) expEl.value = '';
    const danaEl = document.getElementById('produk-dana-operasional'); if (danaEl) danaEl.value = '';
    if (formProduk) formProduk.reset();
    const stokEl = document.getElementById('produk-stok'); if (stokEl) stokEl.value = 0;
};

const editProduk = (id) => {
    getElements();
    const p = currentProducts.find(item => item.id == id);
    if (p) {
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) modalTitle.innerText = 'Edit Produk';
        document.getElementById('produk-id').value = p.id;
        document.getElementById('produk-barcode').value = p.barcode || '';
        document.getElementById('produk-nama').value = p.nama || '';
        document.getElementById('produk-kategori').value = p.kategori || '';
        document.getElementById('produk-harga-beli').value = p.harga_beli || 0;
        document.getElementById('produk-harga').value = p.harga_jual || 0;
        document.getElementById('produk-stok').value = p.stok || 0;
        document.getElementById('produk-expired').value = p.expired_date || '';
        document.getElementById('produk-dana-operasional').value = p.dana_operasional || 0;
        
        if (modalProduk) modalProduk.show();
    }
};

const deleteProduk = async (id) => {
    if (confirm('Apakah Anda yakin ingin menghapus produk ini?')) {
        try {
            const resp = await window.apiDelete(`produk.php?id=${id}`);
            if (resp && resp.status === 'success') {
                if (window.writeLog) window.writeLog('HAPUS_PRODUK', `Menghapus produk ID: ${id}`);
                await renderProduk();
            } else {
                alert((resp && resp.message) || "Gagal menghapus produk");
            }
        } catch (e) {
            console.error("Gagal menghapus produk:", e);
        }
    }
};

// --- Category Management Logic ---
window.renderKategoriList = async () => {
    const container = document.getElementById('category-list-container');
    if (!container) return;
    container.innerHTML = '<div class="p-3 text-center text-muted"><div class="spinner-border spinner-border-sm me-2"></div>Memuat kategori...</div>';

    try {
        const resp = await window.apiGet('kategori.php');
        if (resp && resp.status === 'success' && Array.isArray(resp.data)) {
            const categories = resp.data;
            container.innerHTML = '';
            
            if (categories.length === 0) {
                container.innerHTML = '<div class="list-group-item text-center p-4 text-muted small">Belum ada kategori kustom.</div>';
                return;
            }

            categories.forEach((cat) => {
                const div = document.createElement('div');
                div.className = 'list-group-item d-flex justify-content-between align-items-center py-3';
                div.innerHTML = `
                    <span class="fw-bold text-dark">${cat.nama}</span>
                    <button class="btn btn-sm btn-outline-danger border-0" onclick="deleteKategori(${cat.id}, '${cat.nama}')">
                        <i class="fas fa-trash"></i>
                    </button>
                `;
                container.appendChild(div);
            });
        }
    } catch (e) {
        container.innerHTML = '<div class="p-3 text-center text-danger">Gagal memuat kategori</div>';
    }
};

window.addKategori = async () => {
    const input = document.getElementById('new-kategori-name');
    if (!input) return;
    const nama = input.value.trim();
    if (!nama) return;
    
    try {
        const resp = await window.apiPost('kategori.php', { nama });
        if (resp && resp.status === 'success') {
            if (window.writeLog) window.writeLog('TAMBAH_KATEGORI', `Menambah kategori baru: ${nama}`);
            input.value = '';
            await window.renderKategoriList();
            await loadKategoriOptions();
        } else {
            alert((resp && resp.message) || "Gagal menambah kategori");
        }
    } catch (e) {
        console.error("Gagal tambah kategori:", e);
    }
};

window.deleteKategori = async (id, nama) => {
    if (confirm(`Hapus kategori ${nama}?`)) {
        try {
            const resp = await window.apiDelete(`kategori.php?id=${id}`);
            if (resp && resp.status === 'success') {
                if (window.writeLog) window.writeLog('HAPUS_KATEGORI', `Menghapus kategori: ${nama}`);
                await window.renderKategoriList();
                await loadKategoriOptions();
            } else {
                alert((resp && resp.message) || "Gagal menghapus kategori");
            }
        } catch (e) {
            console.error("Gagal hapus kategori:", e);
        }
    }
};

window.toggleAllLabels = (master) => {
    const boxes = document.querySelectorAll('.product-checkbox');
    boxes.forEach(b => b.checked = master.checked);
};

window.filterReprintNeeded = () => {
    const filtered = currentProducts.filter(p => p.reprint_label == 1 || p.reprint_label === true || p.reprint_label === '1');
    
    if (filtered.length === 0) {
        alert("Sempurna! Semua label rak sudah sesuai dengan harga di sistem.");
        renderProduk();
        return;
    }
    
    renderProduk(filtered);
    alert(`Ditemukan ${filtered.length} produk dengan perubahan harga yang belum dicetak.`);
};

window.printLabels = async () => {
    const checkedBoxes = document.querySelectorAll('.product-checkbox:checked');
    if (checkedBoxes.length === 0) return alert("Silakan pilih produk yang ingin dicetak labelnya!");

    const ids = Array.from(checkedBoxes).map(cb => cb.dataset.id);
    const selected = currentProducts.filter(p => ids.includes(p.id.toString()));
    const settings = { name: 'KKMP' };

    let printContainer = document.getElementById('label-print-container');
    if (!printContainer) {
        printContainer = document.createElement('div');
        printContainer.id = 'label-print-container';
        document.body.appendChild(printContainer);
    }

    const labelStyles = `
        <style>
            @media print {
                @page { margin: 0.5cm; size: A4; }
                body { margin: 0; padding: 0; background: #fff; }
                body > *:not(#label-print-container) { display: none !important; }
                #label-print-container {
                    display: flex !important;
                    flex-direction: row !important;
                    flex-wrap: wrap !important;
                    width: 19cm !important;
                    margin: 0 !important;
                    gap: 5px !important;
                    padding: 0 !important;
                    background: #fff !important;
                    visibility: visible !important;
                }
                #label-print-container * { visibility: visible !important; }
                .price-label-box {
                    border: 1px solid #000; padding: 5px 8px; width: 6cm !important; height: 4cm !important;
                    display: flex; flex-direction: column; justify-content: space-between; background: #fff; 
                    page-break-inside: avoid; box-sizing: border-box; margin-bottom: 5px;
                }
                .label-coop-name { font-size: 7pt; font-weight: 800; border-bottom: 1px dashed #ccc; margin-bottom: 2px; color: #1e3a8a; white-space: nowrap; overflow: hidden; }
                .label-prod-name { font-size: 9pt; font-weight: 700; height: 2.4em; overflow: hidden; line-height: 1.1; color: #000 !important; margin-bottom: 2px; }
                .label-price-box { text-align: right; margin: 0; line-height: 1; }
                .label-price-val { font-size: 18pt; font-weight: 800; color: #000 !important; }
                .label-barcode-container { text-align: center; margin-top: auto; }
                .barcode-img { width: 100%; height: 0.8cm; }
            }
        </style>
    `;

    let labelsHtml = labelStyles;
    selected.forEach(p => {
        const hj = parseFloat(p.harga_jual) || 0;
        labelsHtml += `
            <div class="price-label-box">
                <div class="label-coop-name text-uppercase">${settings.name}</div>
                <div class="label-prod-name">${p.nama}</div>
                <div class="label-price-box">
                    <span style="font-size: 9pt">Rp</span> <span class="label-price-val">${hj.toLocaleString('id-ID')}</span>
                </div>
                <div class="label-barcode-container">
                    <svg class="barcode-img" id="bc-${p.id}"></svg>
                </div>
            </div>
        `;
    });
    printContainer.innerHTML = labelsHtml;

    setTimeout(async () => {
        selected.forEach(p => {
            if (p.barcode && typeof JsBarcode !== 'undefined') {
                try {
                    JsBarcode(`#bc-${p.id}`, p.barcode, {
                        format: "CODE128", width: 2, height: 30, displayValue: false, margin: 0
                    });
                } catch(e) { console.warn("Barcode error for", p.nama, e); }
            }
        });

        window.print();

        try {
            await window.apiPut('produk.php?action=clear_reprint', { ids });
            await renderProduk();
        } catch (e) {
            console.error("Gagal clear reprint:", e);
        }
    }, 500);
};

window.quickBelanja = (id) => {
    window.location.href = `belanja.html?id=${id}`;
};

// Form Submit Handler
let isSavingProduk = false;
const initFormHandler = () => {
    getElements();
    if (!formProduk) return;

    // Cegah tombol Enter dari scanner barcode langsung men-submit form sebelum field lain diisi
    const bcInput = document.getElementById('produk-barcode');
    if (bcInput) {
        bcInput.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const namaEl = document.getElementById('produk-nama');
                if (namaEl) namaEl.focus();
            }
        };
    }
    
    // Remove old listener if any
    formProduk.onsubmit = async (e) => {
        e.preventDefault();
        if (isSavingProduk) return;
        
        const id = document.getElementById('produk-id').value;
        const barcode = document.getElementById('produk-barcode').value.trim();
        const nama = document.getElementById('produk-nama').value.trim();
        let kategori = document.getElementById('produk-kategori').value.trim();
        const harga_beli = parseFloat(document.getElementById('produk-harga-beli').value) || 0;
        const harga_jual = parseFloat(document.getElementById('produk-harga').value) || 0;
        const stok = id ? (parseInt(document.getElementById('produk-stok').value) || 0) : 0;
        const expired_date = document.getElementById('produk-expired').value || null;
        const dana_operasional = parseFloat(document.getElementById('produk-dana-operasional').value) || 0;
        
        const data = { barcode, nama, kategori, harga_beli, harga_jual, stok, expired_date, dana_operasional };

        const submitBtn = formProduk.querySelector('button[type="submit"]');
        const origBtnText = submitBtn ? submitBtn.innerHTML : '';
        isSavingProduk = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Menyimpan...';
        }

        try {
            let resp;
            if (id) {
                resp = await window.apiPut(`produk.php?id=${id}`, data);
            } else {
                resp = await window.apiPost('produk.php', data);
            }

            if (resp && resp.status === 'success') {
                if (window.writeLog) window.writeLog(id ? 'EDIT_PRODUK' : 'TAMBAH_PRODUK', `${id ? 'Mengubah' : 'Menambah'} Produk: ${nama} (${kategori})`);
                if (modalProduk) modalProduk.hide();
                await renderProduk();
            } else {
                alert((resp && resp.message) || "Gagal menyimpan produk");
            }
        } catch (err) {
            console.error("Gagal menyimpan produk:", err);
            alert("Gagal menyimpan produk: " + (err.message || "Terjadi kesalahan."));
        } finally {
            isSavingProduk = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = origBtnText;
            }
        }
    };
};

// Robust Initialization
const initProdukPage = () => {
    getElements();
    initFormHandler();
    renderProduk();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProdukPage);
} else {
    initProdukPage();
}

window.renderProduk = renderProduk;
window.editProduk = editProduk;
window.deleteProduk = deleteProduk;
window.resetProdukForm = resetProdukForm;
