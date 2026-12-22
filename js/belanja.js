// Purchase Order (Stock In) Logic for KKMP
const selectSupplier = document.getElementById('select-supplier');
const selectProduk = document.getElementById('select-produk-belanja');
const purchaseList = document.getElementById('purchase-list');
const purchaseGrandTotal = document.getElementById('purchase-grand-total');
const inputBarcode = document.getElementById('input-barcode-belanja');
const btnSave = document.getElementById('btn-save-belanja');
const inputTanggal = document.getElementById('belanja-tanggal');

let shoppingCart = [];
let totalBelanja = 0;
let productsCache = [];

const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const loadInitialData = async () => {
    // 1. Set Today's Date (waktu lokal browser)
    const today = getLocalTodayStr();
    if(inputTanggal) inputTanggal.value = today;

    // 2. Load Suppliers
    try {
        const supResp = await apiGet('supplier.php');
        if (supResp.status === 'success' && supResp.data) {
            supResp.data.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.id;
                opt.dataset.nama = s.nama;
                opt.innerText = s.nama.toUpperCase();
                if(selectSupplier) selectSupplier.appendChild(opt);
            });
        }
    } catch (e) {
        console.error("Gagal memuat supplier", e);
    }

    // 3. Load Products
    try {
        const prodResp = await apiGet('produk.php');
        if (prodResp.status === 'success' && prodResp.data) {
            productsCache = prodResp.data;
            productsCache.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.id;
                opt.innerText = `${p.nama} (${p.barcode || '-'})`;
                if(selectProduk) selectProduk.appendChild(opt);
            });
            
            // 4. Quick Belanja via URL Parameter
            const params = new URLSearchParams(window.location.search);
            const quickId = params.get('id');
            if (quickId) {
                const p = productsCache.find(item => item.id == quickId);
                if (p) {
                    console.log("Quick Belanja: Menambahkan " + p.nama);
                    addToCart(p);
                }
            }
        }
    } catch (e) {
        console.error("Gagal memuat produk", e);
    }
};

const renderPurchaseList = () => {
    if(!purchaseList) return;
    purchaseList.innerHTML = '';
    totalBelanja = 0;

    if (shoppingCart.length === 0) {
        purchaseList.innerHTML = '<tr><td colspan="5" class="text-center py-5 text-muted">Belum ada barang. Pilih produk di bawah atau scan barcode.</td></tr>';
        if(purchaseGrandTotal) purchaseGrandTotal.innerText = 'Rp 0';
        if(btnSave) btnSave.disabled = true;
        return;
    }

    shoppingCart.forEach((item, index) => {
        const subtotal = item.qty * item.harga_beli;
        totalBelanja += subtotal;

        const tr = document.createElement('tr');
        tr.className = 'animate-fade';
        tr.innerHTML = `
            <td class="ps-4">
                <div class="fw-bold text-dark">${item.nama_produk}</div>
                <div class="x-small text-muted">Barcode: ${item.barcode || '-'}</div>
            </td>
            <td class="text-center" style="width: 120px;">
                <input type="number" class="form-control form-control-sm text-center fw-bold" value="${item.qty}" min="1" onchange="updateItem(${index}, 'qty', this.value)">
            </td>
            <td class="text-end" style="width: 180px;">
                <input type="number" class="form-control form-control-sm text-end fw-bold" value="${item.harga_beli}" min="0" onchange="updateItem(${index}, 'harga_beli', this.value)">
            </td>
            <td class="text-end pe-4 fw-bold text-danger">
                ${window.formatRupiah ? window.formatRupiah(subtotal) : subtotal}
            </td>
            <td class="text-center">
                <button class="btn btn-sm text-muted" onclick="removeItem(${index})"><i class="fas fa-times"></i></button>
            </td>
        `;
        purchaseList.appendChild(tr);
    });

    if(purchaseGrandTotal) purchaseGrandTotal.innerText = window.formatRupiah ? window.formatRupiah(totalBelanja) : totalBelanja;
    if(btnSave) btnSave.disabled = false;
};

window.updateItem = (index, field, value) => {
    shoppingCart[index][field] = parseInt(value) || 0;
    renderPurchaseList();
};

window.removeItem = (index) => {
    shoppingCart.splice(index, 1);
    renderPurchaseList();
};

const addToCart = (product) => {
    const existingIndex = shoppingCart.findIndex(item => item.produk_id === product.id);
    if (existingIndex > -1) {
        shoppingCart[existingIndex].qty += 1;
    } else {
        shoppingCart.push({
            produk_id: product.id,
            nama_produk: product.nama,
            barcode: product.barcode,
            harga_beli: product.harga_beli || 0,
            qty: 1
        });
    }
    renderPurchaseList();
};

// Listeners
if(selectProduk) {
    selectProduk.addEventListener('change', () => {
        const id = selectProduk.value;
        if (!id) return;
        const p = productsCache.find(item => item.id == id);
        if (p) addToCart(p);
        selectProduk.value = '';
    });
}

if(inputBarcode) {
    inputBarcode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const code = inputBarcode.value.trim();
            if (!code) return;
            const p = productsCache.find(item => item.barcode === code || item.id == code);
            if (p) {
                addToCart(p);
                inputBarcode.value = '';
            } else {
                alert('Produk tidak ditemukan!');
                inputBarcode.value = '';
            }
        }
    });
}

if(btnSave) {
    btnSave.addEventListener('click', async () => {
        const supplierId = selectSupplier.value;
        if (!supplierId) return alert('Pilih Supplier terlebih dahulu!');

        const tanggalNota = (inputTanggal && inputTanggal.value) ? inputTanggal.value.trim() : '';
        if (!tanggalNota) return alert('Isi Tanggal Nota terlebih dahulu!');

        const tglLabel = (() => {
            const parts = tanggalNota.split('-');
            return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : tanggalNota;
        })();

        const supplierOpt = selectSupplier.options[selectSupplier.selectedIndex];
        const supplierNama = supplierOpt.dataset.nama;
        const status = document.querySelector('input[name="status-belanja"]:checked').value;
        const nota = document.getElementById('belanja-nota').value || '-';
        const keterangan = document.getElementById('belanja-keterangan').value || '';
        
        if (!confirm(`Simpan Nota Belanja senilai ${window.formatRupiah ? window.formatRupiah(totalBelanja) : totalBelanja}?\nTanggal Nota: ${tglLabel}\n(Stok akan diupdate otomatis)`)) return;

        const purchaseData = {
            tanggal: tanggalNota,
            nota: nota,
            supplier_id: supplierId,
            supplier_nama: supplierNama,
            total: totalBelanja,
            status: status,
            keterangan: keterangan,
            items: shoppingCart
        };

        try {
            const resp = await apiPost('belanja.php', purchaseData);
            if (resp.status === 'success') {
                // Cegah double-counting HPP: hapus otomatis jika backend mencatat Belanja Barang ke tabel pengeluaran
                try {
                    const expRes = await apiGet('pengeluaran.php');
                    const expList = Array.isArray(expRes?.data) ? expRes.data : (expRes?.data?.data || []);
                    const autoExp = expList.filter(b => b.kategori === 'Belanja Barang' || (b.nama && b.nama.startsWith('Pembelian Nota')));
                    for (const item of autoExp) {
                        try { await apiDelete(`pengeluaran.php?id=${item.id}`); } catch (_) {}
                    }
                } catch (_) {}

                if(window.writeLog) window.writeLog('BELANJA_STOK', `Belanja baru senilai ${window.formatRupiah ? window.formatRupiah(totalBelanja) : totalBelanja} dari ${supplierNama} [${status}] (Tanggal Nota: ${tglLabel})`);
                
                // Show Success
                const modalEl = document.getElementById('modalSuccess');
                const modalDesc = modalEl ? modalEl.querySelector('p.text-muted.small.mb-4') : null;
                if (modalDesc) {
                    modalDesc.innerText = `Nota belanja tanggal ${tglLabel} disimpan & stok telah diperbarui.`;
                }
                const modalSuccess = new bootstrap.Modal(modalEl);
                modalSuccess.show();
                shoppingCart = [];
                renderPurchaseList();
            } else {
                alert(resp.message || "Gagal menyimpan transaksi belanja.");
            }
        } catch (e) {
            console.error("Gagal menyimpan belanja", e);
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadInitialData);
} else {
    loadInitialData();
}
