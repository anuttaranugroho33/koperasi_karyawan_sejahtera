// POS (Point of Sale) Logic for KKMP (REST API)

const selectProduk = document.getElementById('select-produk');
const productDetails = document.getElementById('product-details');
const cartList = document.getElementById('cart-list');
const cartEmpty = document.getElementById('cart-empty');
const inputQty = document.getElementById('input-qty');
const displayTotal = document.getElementById('display-total');
const inputBayar = document.getElementById('input-bayar');
const displayKembalian = document.getElementById('display-kembalian');
const btnSaveTransaction = document.getElementById('btn-save-transaction');

const btnAddCart = document.getElementById('btn-add-cart');
const selectMember = document.getElementById('select-member');
const filterKategori = document.getElementById('filter-kategori');
const memberPointInfo = document.getElementById('member-point-info');
const potentialPoints = document.getElementById('potential-points');
const inputBarcode = document.getElementById('input-barcode');
const barcodeStatus = document.getElementById('barcode-status');

let cart = [];
let grandTotal = 0;
let currentSelectedProduct = null;
let currentMemberId = null;

let allProducts = [];
let allMembers = [];
let cachedSettings = { point_rate_trans: 1, point_rate_nominal: 10000 };

window.openCustomerDisplay = () => {
    console.log("Mencoba membuka Layar Pelanggan...");
    const win = window.open('display.html', 'KKMP_Display', 'width=1024,height=768');
    if (!win || win.closed || typeof win.closed == 'undefined') {
        alert("⚠️ LAYAR DIBLOKIR BROWSER!\n\nMohon klik ikon 'Pop-up Blocked' di pojok kanan atas browser Anda (dekat alamat web) dan pilih 'Always Allow' agar layar pelanggan bisa terbuka.");
    } else {
        win.focus();
    }
};

const getCurrentMemberName = () => {
    if (!currentMemberId) return "Bukan Anggota";
    const m = allMembers.find(item => item.id == currentMemberId);
    return m ? (m.nama_member || m.nama).toUpperCase() : "Bukan Anggota";
};

const syncToDisplay = () => {
    if (window.syncToDisplay) {
        const memberName = getCurrentMemberName();
        window.syncToDisplay(cart, grandTotal, memberName);
    }
};

const localFormatRibuan = (stringNum) => {
    if (!stringNum) return '';
    return stringNum.toString().replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

// ==========================================
// ADMIN TRANSACTION DATE (INPUT SUSULAN)
// ==========================================
const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const formatShortDateId = (yyyyMmDd) => {
    if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd || '-';
    const [y, m, d] = yyyyMmDd.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
};

const isAdminUser = () => {
    return (sessionStorage.getItem('kkmp_role') || '').toLowerCase() === 'admin';
};

const getSelectedTransactionDate = () => {
    if (!isAdminUser()) return '';
    const el = document.getElementById('input-transaksi-tanggal');
    const val = (el && el.value ? el.value.trim() : '');
    return val || getLocalTodayStr();
};

const isBackdateSelected = () => {
    const sel = getSelectedTransactionDate();
    return isAdminUser() && Boolean(sel) && sel < getLocalTodayStr();
};

const updateTransactionDateUI = () => {
    const inputEl = document.getElementById('input-transaksi-tanggal');
    const wrapperEl = document.getElementById('admin-tx-date-wrapper');
    const resetBtn = document.getElementById('btn-reset-tx-date');
    const bannerEl = document.getElementById('backdate-alert-banner');
    const bannerText = document.getElementById('backdate-alert-text');
    const todayStr = getLocalTodayStr();

    if (!inputEl) return;
    inputEl.max = todayStr;

    let val = (inputEl.value || '').trim();
    if (!val) {
        val = todayStr;
        inputEl.value = todayStr;
    }
    if (val > todayStr) {
        alert('Tanggal transaksi tidak boleh melebihi hari ini.');
        val = todayStr;
        inputEl.value = todayStr;
    }

    const backdated = isAdminUser() && val < todayStr;
    if (wrapperEl) {
        if (backdated) {
            wrapperEl.classList.remove('bg-light', 'border');
            wrapperEl.classList.add('bg-warning', 'bg-opacity-25', 'border', 'border-warning');
        } else {
            wrapperEl.classList.remove('bg-warning', 'bg-opacity-25', 'border-warning');
            wrapperEl.classList.add('bg-light', 'border');
        }
    }
    if (resetBtn) resetBtn.classList.toggle('d-none', !backdated);
    if (bannerEl) bannerEl.classList.toggle('d-none', !backdated);
    if (bannerText && backdated) {
        bannerText.innerText = `Input Susulan: ${formatShortDateId(val)}`;
    }
};

window.resetTransactionDate = () => {
    const inputEl = document.getElementById('input-transaksi-tanggal');
    if (inputEl) {
        inputEl.value = getLocalTodayStr();
    }
    updateTransactionDateUI();
};

const initTransactionDatePicker = () => {
    const wrapperEl = document.getElementById('admin-tx-date-wrapper');
    const inputEl = document.getElementById('input-transaksi-tanggal');
    if (!wrapperEl || !inputEl) return;

    if (!isAdminUser()) {
        wrapperEl.classList.add('d-none');
        wrapperEl.classList.remove('d-flex');
        return;
    }

    wrapperEl.classList.remove('d-none');
    wrapperEl.classList.add('d-flex');
    const todayStr = getLocalTodayStr();
    inputEl.max = todayStr;
    if (!inputEl.value) {
        inputEl.value = todayStr;
    }
    if (!inputEl.dataset.bound) {
        inputEl.addEventListener('change', updateTransactionDateUI);
        inputEl.dataset.bound = '1';
    }
    updateTransactionDateUI();
};

const resetKasirForm = (keepDate = false) => {
    cart = [];
    currentMemberId = null;
    currentSelectedProduct = null;

    if (selectMember) selectMember.value = '';
    if (memberPointInfo) memberPointInfo.classList.add('d-none');
    if (selectProduk) selectProduk.value = '';
    if (productDetails) productDetails.classList.add('d-none');
    if (inputBarcode) inputBarcode.value = '';
    if (barcodeStatus) barcodeStatus.innerText = '';
    if (inputBayar) inputBayar.value = '';

    const metodeEl = document.getElementById('pembayaran-metode');
    if (metodeEl) metodeEl.value = 'Tunai';
    document.getElementById('payment-info-card')?.classList.add('d-none');
    document.getElementById('qris-display')?.classList.add('d-none');
    document.getElementById('bank-display')?.classList.add('d-none');

    renderCart();
    syncToDisplay();

    if (!keepDate) {
        window.resetTransactionDate();
    } else {
        updateTransactionDateUI();
    }
    if (inputBarcode) setTimeout(() => inputBarcode.focus(), 200);
};

const loadSettings = async () => {
    try {
        const res = await window.apiGet('settings.php');
        if (res && res.status === 'success' && res.data) {
            cachedSettings = {
                ...cachedSettings,
                ...res.data,
                point_rate_trans: parseFloat(res.data.point_rate_trans || res.data.pointRateTrans || 1),
                point_rate_nominal: parseFloat(res.data.point_rate_nominal || res.data.pointRateNominal || 10000)
            };
        }
    } catch(e) {}
};

const loadAppLists = async () => {
    const cashierName = sessionStorage.getItem('kkmp_user') || 'Kasir';
    document.getElementById('display-cashier-name').innerText = cashierName;

    initTransactionDatePicker();
    await loadSettings();
    await loadKategoriList();
    await loadProdukList();
    await loadAnggotaList();
    await checkShiftOnLoad();
};

const loadKategoriList = async () => {
    if (!filterKategori) return;
    try {
        const res = await window.apiGet('kategori.php');
        if (res && res.status === 'success' && Array.isArray(res.data)) {
            filterKategori.innerHTML = '<option value="">Semua Kategori</option>';
            res.data.forEach(k => {
                const catName = typeof k === 'object' ? (k.nama || k.nama_kategori || '') : k;
                if (catName) {
                    const option = document.createElement('option');
                    option.value = catName;
                    option.innerText = catName;
                    filterKategori.appendChild(option);
                }
            });
        }
    } catch(e) {}
};

const loadProdukList = async (catFilter = "") => {
    if (!selectProduk) return;
    try {
        const res = await window.apiGet('produk.php');
        if (res.status === 'success') {
            allProducts = res.data;
            let products = allProducts;
            if (catFilter) {
                products = products.filter(p => p.kategori === catFilter);
            }
            selectProduk.innerHTML = '<option value="">Pilih Produk...</option>';
            products.forEach(p => {
                const option = document.createElement('option');
                option.value = p.produk_id || p.id;
                option.innerText = `${window.capitalizeText(p.nama_produk || p.nama)} (${window.formatRupiah(p.harga_jual || p.harga)})`;
                selectProduk.appendChild(option);
            });
        }
    } catch(e) {}
};

const loadAnggotaList = async () => {
    if (!selectMember) return;
    try {
        const res = await window.apiGet('member.php');
        if (res.status === 'success') {
            allMembers = res.data;
            selectMember.innerHTML = '<option value="">Bukan Anggota</option>';
            allMembers.forEach(m => {
                const option = document.createElement('option');
                option.value = m.id;
                option.innerText = `${m.nama_member || m.nama} (${m.telp || '-'})`;
                selectMember.appendChild(option);
            });
        }
    } catch(e) {}
};

selectMember.addEventListener('change', () => {
    currentMemberId = selectMember.value ? parseInt(selectMember.value) : null;
    if (currentMemberId) {
        memberPointInfo.classList.remove('d-none');
        updateCalculations();
    } else {
        memberPointInfo.classList.add('d-none');
    }
    syncToDisplay();
});

filterKategori.addEventListener('change', () => {
    loadProdukList(filterKategori.value);
    productDetails.classList.add('d-none');
    currentSelectedProduct = null;
});

let barcodeBuffer = '';
let barcodeTimer = null;

document.addEventListener('keydown', (e) => {
    const isEditingInput = (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    const isOurBarcodeField = (e.target.id === 'input-barcode');

    if (isEditingInput && !isOurBarcodeField) return;

    if (e.key === 'Enter') {
        const code = isOurBarcodeField ? inputBarcode.value.trim() : barcodeBuffer.trim();
        if (code) {
            processBarcode(code);
        }
        barcodeBuffer = '';
        if (inputBarcode) inputBarcode.value = '';
    } else {
        if (e.key.length === 1) {
            barcodeBuffer += e.key;
            clearTimeout(barcodeTimer);
            barcodeTimer = setTimeout(() => {
                barcodeBuffer = '';
            }, 100);
        }
    }
});

const processBarcode = (code) => {
    const p = allProducts.find(item => item.barcode === code || item.produk_id == code || item.id == code);
    if (p) {
        if (p.expired_date || p.expiredDate) {
            const expDate = new Date(p.expired_date || p.expiredDate);
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            if (expDate < today) {
                flashBarcodeStatus(`⚠️ BARANG KADALUARSA (${p.nama_produk || p.nama})!`, 'text-danger fw-bold');
                alert(`⚠️ PERINGATAN KEAMANAN!\n\nProduk "${p.nama_produk || p.nama}" sudah KADALUARSA.\nMohon amankan barang ini dari rak penjualan!`);
                return;
            }
        }

        if (p.stok <= 0) {
            flashBarcodeStatus(`Stok ${p.nama_produk || p.nama} habis!`, 'text-danger');
            return;
        }
        addToCartManual(p, 1);
        flashBarcodeStatus(`Ditambahkan: ${p.nama_produk || p.nama}`, 'text-success');
        return;
    }

    const m = allMembers.find(item => item.nik === code || item.id == code);
    if (m) {
        selectMember.value = m.id;
        const event = new Event('change');
        selectMember.dispatchEvent(event);
        flashBarcodeStatus(`Member Terpilih: ${m.nama_member || m.nama}`, 'text-primary');
        return;
    }

    flashBarcodeStatus('Data tidak ditemukan!', 'text-danger');
};

const flashBarcodeStatus = (msg, colorClass) => {
    barcodeStatus.innerText = msg;
    barcodeStatus.className = `small mt-1 animate-fade ${colorClass}`;
    setTimeout(() => {
        barcodeStatus.innerText = '';
    }, 3000);
};

const addToCartManual = (product, qty) => {
    const pId = product.produk_id || product.id;
    const existingIndex = cart.findIndex(item => item.produk_id === pId);
    const hjual = product.harga_jual || product.harga;
    const hbeli = product.harga_beli || product.hargaBeli;
    
    if (existingIndex > -1) {
        cart[existingIndex].qty += qty;
        cart[existingIndex].subtotal = cart[existingIndex].qty * hjual;
    } else {
        cart.push({
            produk_id: pId,
            nama_produk: product.nama_produk || product.nama,
            harga_beli: hbeli,
            harga_jual: hjual,
            qty: qty,
            subtotal: hjual * qty
        });
    }
    renderCart();
};

selectProduk.addEventListener('change', () => {
    const id = selectProduk.value;
    if (!id) {
        productDetails.classList.add('d-none');
        currentSelectedProduct = null;
        return;
    }

    const p = allProducts.find(item => item.produk_id == id || item.id == id);
    if (p) {
        currentSelectedProduct = p;
        document.getElementById('detail-nama').innerText = window.capitalizeText(p.nama_produk || p.nama);
        document.getElementById('detail-harga').innerText = window.formatRupiah(p.harga_jual || p.harga);
        document.getElementById('detail-stok').innerText = p.stok;
        productDetails.classList.remove('d-none');
        inputQty.value = 1;
    }
});

window.adjustQty = (delta) => {
    let val = parseInt(inputQty.value) + delta;
    if (val < 1) val = 1;
    inputQty.value = val;
};

btnAddCart.addEventListener('click', () => {
    if (!currentSelectedProduct) return;

    const qty = parseInt(inputQty.value);
    
    if (currentSelectedProduct.expired_date || currentSelectedProduct.expiredDate) {
        const expDate = new Date(currentSelectedProduct.expired_date || currentSelectedProduct.expiredDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (expDate < today) {
            alert(`⚠️ PRODUK KADALUARSA!\n\n"${currentSelectedProduct.nama_produk || currentSelectedProduct.nama}" sudah melewati tanggal kadaluarsa.\nTidak diperbolehkan untuk dijual!`);
            return;
        }
    }

    if (qty > currentSelectedProduct.stok) {
        alert('Stok tidak mencukupi!');
        return;
    }

    addToCartManual(currentSelectedProduct, qty);
    selectProduk.value = '';
    productDetails.classList.add('d-none');
    currentSelectedProduct = null;
});

const renderCart = () => {
    cartList.innerHTML = '';
    grandTotal = 0;

    if (cart.length === 0) {
        cartEmpty.classList.remove('d-none');
        updateCalculations();
        return;
    }

    cartEmpty.classList.add('d-none');
    cart.forEach((item, index) => {
        grandTotal += item.subtotal;
        const tr = document.createElement('tr');
        tr.className = 'animate-fade';
        tr.innerHTML = `
            <td class="ps-4">
                <div class="fw-bold text-dark">${window.capitalizeText(item.nama_produk)}</div>
                <div class="small text-muted">${window.formatRupiah(item.harga_jual)}</div>
            </td>
            <td class="text-center align-middle">
                <div class="d-flex align-items-center justify-content-center">
                    <button class="btn btn-sm btn-outline-secondary py-0 px-2" onclick="updateCartQty(${index}, -1)">-</button>
                    <span class="badge bg-light text-dark px-3 py-2 border mx-2 shadow-sm">${item.qty}</span>
                    <button class="btn btn-sm btn-outline-secondary py-0 px-2" onclick="updateCartQty(${index}, 1)">+</button>
                </div>
            </td>
            <td class="text-end align-middle fw-bold">
                ${window.formatRupiah(item.subtotal)}
            </td>
            <td class="text-center pe-4 align-middle">
                <button class="btn btn-sm btn-outline-danger border-0" onclick="removeFromCart(${index})">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </td>
        `;
        cartList.appendChild(tr);
    });

    updateCalculations();
    syncToDisplay();
};

const updateCalculations = () => {
    displayTotal.innerText = window.formatRupiah(grandTotal);

    const displayTotalMobile = document.getElementById('display-total-mobile');
    if (displayTotalMobile) displayTotalMobile.innerText = window.formatRupiah(grandTotal);

    if (currentMemberId && grandTotal > 0) {
        const pTrans = parseFloat(cachedSettings.point_rate_trans || 1);
        const pNominal = parseFloat(cachedSettings.point_rate_nominal || 10000);
        const pts = pTrans + (pNominal > 0 ? Math.floor(grandTotal / pNominal) : 0);
        if (potentialPoints) potentialPoints.innerText = pts.toLocaleString('id-ID');
    } else {
        if (potentialPoints) potentialPoints.innerText = '0';
    }

    calculateChange();
};

const calculateChange = () => {
    const val = inputBayar.value || '';
    const rawStr = val.replace(/\D/g, '');
    const bayar = parseInt(rawStr) || 0;

    if (rawStr) {
        inputBayar.value = localFormatRibuan(rawStr);
    } else {
        inputBayar.value = '';
    }

    if (grandTotal > 0) {
        if (bayar < grandTotal) {
            const kurang = grandTotal - bayar;
            displayKembalian.innerHTML = `<span class="text-danger" style="font-size:1.1rem; font-weight:bold;">Kurang: ${window.formatRupiah(kurang)}</span>`;
            btnSaveTransaction.setAttribute('disabled', 'true');
        } else {
            const kembali = bayar - grandTotal;
            displayKembalian.innerHTML = `<span class="text-success" style="font-size:1.2rem; font-weight:bold;">${window.formatRupiah(kembali)}</span>`;
            btnSaveTransaction.removeAttribute('disabled');
        }
    } else {
        displayKembalian.innerHTML = 'Rp 0';
        btnSaveTransaction.setAttribute('disabled', 'true');
    }
};

window.setQuickCash = (amount) => {
    if (grandTotal <= 0) return;
    let target = 0;
    if (amount === 'pas') {
        target = grandTotal;
    } else {
        target = parseInt(amount) || 0;
    }
    inputBayar.value = localFormatRibuan(target.toString());
    calculateChange();
};

inputBayar.addEventListener('input', calculateChange);

window.clearCart = () => {
    if (confirm('Bersihkan keranjang?')) {
        cart = [];
        renderCart();
    }
};

window.removeFromCart = (index) => {
    cart.splice(index, 1);
    renderCart();
};

window.updateCartQty = (index, delta) => {
    const item = cart[index];
    const newQty = item.qty + delta;

    if (newQty < 1) return;

    const p = allProducts.find(prod => prod.produk_id === item.produk_id || prod.id === item.produk_id);
    if (p && newQty > p.stok) {
        alert('Stok tidak mencukupi!');
        return;
    }

    item.qty = newQty;
    item.subtotal = item.qty * item.harga_jual;
    renderCart();
};

const pembayaranMetode = document.getElementById('pembayaran-metode');

pembayaranMetode.addEventListener('change', async () => {
    const method = pembayaranMetode.value;
    const infoCard = document.getElementById('payment-info-card');
    const qrisDisplay = document.getElementById('qris-display');
    const bankDisplay = document.getElementById('bank-display');

    infoCard.classList.add('d-none');
    qrisDisplay.classList.add('d-none');
    bankDisplay.classList.add('d-none');

    if (method !== 'Tunai' && grandTotal > 0) {
        inputBayar.value = localFormatRibuan(grandTotal.toString());
        calculateChange();

        if (method === 'Potong Gaji') {
            if (!currentMemberId) {
                alert('Transaksi Potong Gaji wajib memilih Anggota Karyawan terlebih dahulu.');
            }
            return;
        }

        try {
            const res = await window.apiGet('settings.php');
            if (res.status === 'success') {
                const settings = res.data;
                infoCard.classList.remove('d-none');

                if (method === 'QRIS') {
                    qrisDisplay.classList.remove('d-none');
                    const qrisImg = document.getElementById('qris-img');
                    const qrisPlaceholder = document.getElementById('qris-placeholder');

                    const qrisSrc = settings.qris_image || settings.qris || settings.qrisImage;
                    if (qrisSrc) {
                        qrisImg.src = qrisSrc;
                        qrisImg.classList.remove('d-none');
                        qrisPlaceholder.classList.add('d-none');
                    } else {
                        qrisImg.classList.add('d-none');
                        qrisPlaceholder.classList.remove('d-none');
                    }
                } else if (method === 'Transfer') {
                    bankDisplay.classList.remove('d-none');
                    document.getElementById('display-bank-name').innerText = settings.bank_name || settings.bankName || '-';
                    document.getElementById('display-bank-acc').innerText = settings.bank_account || settings.bankAccount || '-';
                    document.getElementById('display-bank-holder').innerText = settings.bank_holder || settings.bankHolder || '-';
                }
            }
        } catch(e) {}
    }
});

btnSaveTransaction.addEventListener('click', async () => {
    const selectedDate = getSelectedTransactionDate();
    const backdateMode = isBackdateSelected();

    if (!isShiftOpen && !backdateMode) {
        alert("Shift kasir belum dibuka. Silakan buka shift & isi kas awal laci terlebih dahulu.");
        window.openShiftModal(true);
        return;
    }

    if (pembayaranMetode.value === 'Potong Gaji' && !currentMemberId) {
        alert("Transaksi Potong Gaji wajib memilih Anggota Karyawan terlebih dahulu.");
        return;
    }

    let rawStr = inputBayar.value.replace(/\D/g, '');
    const bayar = parseInt(rawStr) || 0;
    const kembalian = bayar - grandTotal;
    
    const kasirUsername = sessionStorage.getItem('kkmp_user') || 'Kasir';
    const memberName = getCurrentMemberName();
    
    const payload = {
        member_id: currentMemberId,
        member_nama: memberName,
        kasir_username: kasirUsername,
        total: grandTotal,
        bayar: bayar,
        kembalian: kembalian,
        metode: pembayaranMetode.value,
        items: cart
    };
    if (isAdminUser() && selectedDate) {
        payload.tanggal = selectedDate;
    }

    try {
        const res = await window.apiPost('transaksi.php', payload);
        if (res.status === 'success') {
            const logSuffix = backdateMode ? ` [Input Susulan Tgl: ${selectedDate}]` : '';
            if (window.writeLog) window.writeLog('TRANSAKSI_KASIR', `Penjualan baru senilai ${window.formatRupiah(grandTotal)} [${pembayaranMetode.value}]${logSuffix}`);
            
            if (window.customerChannel) {
                window.customerChannel.postMessage({
                    type: 'FINISH_TRANSACTION',
                    data: { kembalian: kembalian }
                });
            }

            const btnPrint = document.getElementById('btn-print-receipt');
            const btnWA = document.getElementById('btn-wa-receipt');
            const newId = res.transaksi_id || res.data?.transaksi_id || res.data?.id;
            const savedTanggal = res.tanggal || res.data?.tanggal || new Date().toISOString();
            const isSavedBackdate = Boolean(res.is_backdated ?? res.data?.is_backdated ?? backdateMode);

            const txData = {
                id: newId,
                tanggal: typeof savedTanggal === 'string' ? savedTanggal.replace(' ', 'T') : savedTanggal,
                member_id: currentMemberId,
                member_nama: memberName,
                kasir_username: kasirUsername,
                total: grandTotal,
                bayar: bayar,
                kembalian: kembalian,
                metode: pembayaranMetode.value,
                items: cart.map(i => ({
                    nama_produk: i.nama_produk || i.nama,
                    harga_jual: i.harga_jual || i.harga,
                    qty: i.qty,
                    subtotal: i.subtotal
                }))
            };

            if (btnPrint) {
                btnPrint.onclick = () => {
                    if (window.printStruk) window.printStruk(newId, txData);
                };
            }

            if (btnWA) {
                btnWA.onclick = () => {
                    if (window.shareToWhatsApp) window.shareToWhatsApp(newId, txData);
                };
            }

            const dateInfoEl = document.getElementById('modal-tx-date-info');
            const btnNextBackdate = document.getElementById('btn-next-backdate');
            if (dateInfoEl) {
                if (isSavedBackdate) {
                    const dispDate = formatShortDateId(selectedDate || (typeof savedTanggal === 'string' ? savedTanggal.slice(0, 10) : ''));
                    dateInfoEl.innerHTML = `<i class="fas fa-calendar-check me-1"></i>Tercatat pada Tanggal: <b>${dispDate}</b>`;
                    dateInfoEl.classList.remove('d-none');
                } else {
                    dateInfoEl.classList.add('d-none');
                    dateInfoEl.innerHTML = '';
                }
            }
            if (btnNextBackdate) {
                if (isSavedBackdate) {
                    btnNextBackdate.classList.remove('d-none');
                    btnNextBackdate.onclick = () => resetKasirForm(true);
                } else {
                    btnNextBackdate.classList.add('d-none');
                    btnNextBackdate.onclick = null;
                }
            }

            document.getElementById('modal-kembalian').innerText = window.formatRupiah(kembalian);
            const modalSuccess = new bootstrap.Modal(document.getElementById('modalSuccess'));
            modalSuccess.show();
            
            await loadProdukList();
            cart = [];
            renderCart();
            
        } else {
            alert(res.message || "Gagal menyimpan transaksi");
        }
    } catch(err) {
        console.error(err);
        alert("Terjadi kesalahan sistem saat menyimpan transaksi");
    }
});

// ==========================================
// DAILY OPENING & CLOSING LOGIC (BUKA & TUTUP BUKU)
// ==========================================
let currentClosingData = null;
let activeShiftSaldoAwal = 0;
let lastKnownSaldoAwal = 0;
let isShiftOpen = false;
let isClosedTodayFlag = false;

const updateKasAwalBadge = (nominal, isOpen = true, isClosedToday = false) => {
    activeShiftSaldoAwal = parseFloat(nominal) || 0;
    isShiftOpen = !!isOpen;
    isClosedTodayFlag = !!isClosedToday;

    const badgeBtn = document.getElementById('btn-kas-awal-badge');
    const badgeIcon = document.getElementById('kas-awal-badge-icon');
    const badgeEl = document.getElementById('kas-awal-badge-text');
    const tutupBtn = document.getElementById('btn-tutup-buku');

    if (isOpen) {
        if (badgeBtn) {
            badgeBtn.className = 'btn btn-outline-secondary rounded-pill px-3 fw-bold bg-white btn-sm btn-md-base d-flex align-items-center';
        }
        if (badgeIcon) badgeIcon.className = 'fas fa-cash-register text-success me-1 me-md-2';
        if (badgeEl) badgeEl.innerText = `Kas Awal: ${window.formatRupiah(activeShiftSaldoAwal)}`;
        if (tutupBtn) {
            tutupBtn.classList.remove('d-none');
            tutupBtn.classList.add('d-flex');
        }
    } else {
        if (badgeBtn) {
            badgeBtn.className = 'btn btn-success rounded-pill px-3 fw-bold shadow-sm btn-sm btn-md-base d-flex align-items-center border-0';
        }
        if (badgeIcon) badgeIcon.className = 'fas fa-door-open me-1 me-md-2';
        if (badgeEl) badgeEl.innerText = isClosedToday ? 'Toko Tutup • Buka Shift' : 'BUKA SHIFT';
        if (tutupBtn) {
            tutupBtn.classList.add('d-none');
            tutupBtn.classList.remove('d-flex');
        }
    }
};

window.handleShiftBadgeClick = () => {
    window.openShiftModal(isShiftOpen || isClosedTodayFlag);
};

const checkShiftOnLoad = async () => {
    try {
        const res = await window.apiGet('closing.php?action=shift_status');
        if (res && res.status === 'success' && res.data) {
            lastKnownSaldoAwal = parseFloat(res.data.last_saldo_awal) || 0;
            if (res.data.is_open && res.data.active_shift) {
                updateKasAwalBadge(res.data.active_shift.saldo_awal || 0, true, false);
            } else if (res.data.closed_today) {
                // Jangan paksa buka shift baru jika hari ini sudah tutup buku
                updateKasAwalBadge(0, false, true);
            } else {
                updateKasAwalBadge(0, false, false);
                window.openShiftModal(false);
            }
        }
    } catch (err) {
        console.warn("Gagal memeriksa status buka toko:", err);
    }
};

window.openShiftModal = (isManualEdit = false) => {
    const modalEl = document.getElementById('modalOpenStore');
    if (!modalEl) return;

    const closeBtn = document.getElementById('btn-close-open-store');
    const skipBtn = document.getElementById('btn-skip-open-shift');
    if (closeBtn) closeBtn.classList.toggle('d-none', !isManualEdit);
    if (skipBtn) skipBtn.classList.toggle('d-none', isShiftOpen);

    const initialVal = isShiftOpen ? activeShiftSaldoAwal : lastKnownSaldoAwal;
    const inputEl = document.getElementById('open-shift-cash');
    if (inputEl) {
        inputEl.value = initialVal > 0 ? localFormatRibuan(Math.round(initialVal)) : '0';
    }
    const noteEl = document.getElementById('open-shift-note');
    if (noteEl) noteEl.value = '';

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
    setTimeout(() => {
        if (inputEl) {
            inputEl.focus();
            inputEl.select();
        }
    }, 300);
};

window.formatShiftCashInput = () => {
    const input = document.getElementById('open-shift-cash');
    if (!input) return;
    const raw = input.value.replace(/\D/g, '');
    if (raw === '') {
        input.value = '';
        return;
    }
    const num = parseInt(raw, 10) || 0;
    input.value = num.toLocaleString('id-ID');
};

window.setQuickShiftCash = (amount) => {
    const input = document.getElementById('open-shift-cash');
    if (!input) return;
    input.value = amount > 0 ? parseInt(amount, 10).toLocaleString('id-ID') : '0';
    input.focus();
};

window.submitOpenShift = async (forceZero = false) => {
    const inputEl = document.getElementById('open-shift-cash');
    const noteEl = document.getElementById('open-shift-note');
    const btn = document.getElementById('btn-submit-open-shift');

    let saldoAwal = 0;
    if (!forceZero && inputEl) {
        const raw = inputEl.value.replace(/\D/g, '');
        saldoAwal = raw === '' ? 0 : (parseInt(raw, 10) || 0);
    }

    const catatan = (noteEl ? noteEl.value.trim() : '') || (saldoAwal === 0 ? 'Buka Toko (Kas Awal Rp 0)' : 'Buka Toko / Kas Awal Laci');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Menyimpan...';
    }

    try {
        const res = await window.apiPost('closing.php?action=open_shift', {
            saldo_awal: saldoAwal,
            catatan
        });
        if (res && res.status === 'success') {
            updateKasAwalBadge(saldoAwal, true, false);
            if (window.writeLog) window.writeLog('BUKA_TOKO', `Buka kasir dengan kas awal ${window.formatRupiah(saldoAwal)}`);
            const modalEl = document.getElementById('modalOpenStore');
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
            if (inputBarcode) setTimeout(() => inputBarcode.focus(), 200);
        } else {
            alert((res && res.message) || 'Gagal menyimpan kas awal buka toko.');
        }
    } catch (err) {
        console.error(err);
        alert('Terjadi kesalahan saat menyimpan kas awal.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
};

window.openClosingModal = async () => {
    console.log("Membuka Modal Tutup Buku...");
    try {
        const res = await window.apiGet('closing.php?action=summary');
        if (res.status === 'success') {
            const data = res.data;
            const awal = parseFloat(data.awal ?? data.saldo_awal ?? 0) || 0;
            const tunai = parseFloat(data.tunai ?? data.total_tunai ?? 0) || 0;
            const nonTunai = parseFloat(data.nonTunai ?? data.total_non_tunai ?? 0) || 0;
            
            currentClosingData = {
                tanggal: data.tanggal || new Date().toISOString().split('T')[0],
                count: data.count ?? data.transaksi_count ?? 0,
                awal,
                tunai,
                nonTunai,
                expectedCash: awal + tunai
            };

            updateKasAwalBadge(awal);
            document.getElementById('closing-count').innerText = currentClosingData.count;
            const elAwal = document.getElementById('closing-awal');
            if (elAwal) elAwal.innerText = window.formatRupiah(currentClosingData.awal);
            document.getElementById('closing-cash').innerText = window.formatRupiah(currentClosingData.tunai);
            const elExp = document.getElementById('closing-expected-cash');
            if (elExp) elExp.innerText = window.formatRupiah(currentClosingData.expectedCash);
            document.getElementById('closing-non-cash').innerText = window.formatRupiah(currentClosingData.nonTunai);
            document.getElementById('closing-actual-cash').value = '';
            document.getElementById('closing-diff').innerText = 'Rp 0';
            document.getElementById('closing-status-msg').innerText = 'Menunggu input uang fisik...';
            document.getElementById('closing-status-msg').className = 'small mt-2 fw-bold text-center text-muted';

            const modalEl = document.getElementById('modalClosing');
            const modal = new bootstrap.Modal(modalEl);
            modal.show();
        } else {
            alert("Gagal memuat ringkasan penutupan: " + res.message);
        }
    } catch (err) {
        console.error("Gagal membuka modal tutup buku:", err);
        alert("Terjadi kesalahan jaringan.");
    }
};

window.calculateClosingDiff = () => {
    const input = document.getElementById('closing-actual-cash');
    let valStr = input.value.replace(/\D/g, '');
    const actualCash = parseInt(valStr) || 0;

    input.value = actualCash.toLocaleString('id-ID');

    const expectedCash = (currentClosingData.awal || 0) + (currentClosingData.tunai || 0);
    const diff = actualCash - expectedCash;

    const diffEl = document.getElementById('closing-diff');
    const msgEl = document.getElementById('closing-status-msg');
    const boxEl = document.getElementById('closing-diff-box');

    diffEl.innerText = window.formatRupiah(diff);

    if (diff === 0) {
        msgEl.innerText = 'SEMUA SESUAI (BALANCE)';
        msgEl.className = 'fw-bold px-3 py-1 rounded-pill bg-success text-white small';
        boxEl.style.backgroundColor = '#e8f5e9';
    } else if (diff > 0) {
        msgEl.innerText = 'KELEBIHAN UANG';
        msgEl.className = 'fw-bold px-3 py-1 rounded-pill bg-primary text-white small';
        boxEl.style.backgroundColor = '#e3f2fd';
    } else {
        msgEl.innerText = 'KURANG / DEFISIT';
        msgEl.className = 'fw-bold px-3 py-1 rounded-pill bg-danger text-white small';
        boxEl.style.backgroundColor = '#ffebee';
    }
};

window.saveClosingReport = async () => {
    const actualCashStr = document.getElementById('closing-actual-cash').value.replace(/\D/g, '');
    const actualCash = parseInt(actualCashStr) || 0;
    const expectedCash = (currentClosingData.awal || 0) + (currentClosingData.tunai || 0);
    const diff = actualCash - expectedCash;

    if (actualCashStr === '') {
        alert("Silakan masukkan nominal uang fisik terlebih dahulu!");
        return;
    }

    const note = document.getElementById('closing-note').value.trim() || '-';

    const payload = {
        saldo_awal: currentClosingData.awal || 0,
        saldo_fisik: actualCash,
        catatan: note
    };

    try {
        const res = await window.apiPost('closing.php', payload);
        if (res.status === 'success') {
            const report = res.data;
            if (window.writeLog) window.writeLog('TUTUP_BUKU', `Penutupan buku dengan selisih ${window.formatRupiah(diff)}.`);
            
            window.printClosingReport(report);

            const modalEl = document.getElementById('modalClosing');
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();

            alert("Laporan Penutupan Berhasil Disimpan & Dicetak.");
            location.reload();
        } else {
            alert(res.message || "Gagal menyimpan laporan penutupan");
        }
    } catch(err) {
        console.error(err);
        alert("Terjadi kesalahan jaringan.");
    }
};

window.printClosingReport = async (data) => {
    let settings = {};
    try {
        const res = await window.apiGet('settings.php');
        if (res && res.status === 'success' && res.data) settings = res.data;
    } catch(e) {}
    const coopName = (settings.nama_koperasi || settings.name || (window.KKMP_BRANDING && window.KKMP_BRANDING.nama_koperasi) || (window.getDefaultCoopName ? window.getDefaultCoopName() : 'KKMP')).toUpperCase();
    
    const printWindow = window.open('', '_blank', 'width=400,height=600');

    const html = `
        <html>
        <head>
            <style>
                body { font-family: 'Courier New', monospace; font-size: 12px; line-height: 1.4; padding: 10px; }
                .text-center { text-align: center; }
                .line { border-bottom: 1px dashed #000; margin: 10px 0; }
                .flex { display: flex; justify-content: space-between; }
                .fw-bold { font-weight: bold; }
                .header-title { font-size: 16px; margin-bottom: 2px; }
            </style>
        </head>
        <body>
            <div class="text-center">
                <div class="header-title fw-bold">${coopName}</div>
                <div>LAPORAN PENUTUPAN KASIR</div>
                <div class="line"></div>
            </div>
            
            <div class="flex"><span>No. Laporan</span> <span>${data.id || '-'}</span></div>
            <div class="flex"><span>Waktu</span> <span>${new Date(data.tanggal || Date.now()).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Kasir</span> <span>${(data.kasir || data.kasir_username || '').toUpperCase()}</span></div>
            <div class="line"></div>

            <div class="fw-bold">RINGKASAN PENJUALAN</div>
            <div class="flex"><span>Saldo Awal</span> <span>${window.formatRupiah(data.saldoAwal || data.saldo_awal || 0)}</span></div>
            <div class="flex"><span>Total Trx</span> <span>${data.transaksiCount || data.transaksi_count || 0}</span></div>
            <div class="flex"><span>Penjualan Tunai</span> <span>${window.formatRupiah(data.saldoSistem || data.saldo_sistem || 0)}</span></div>
            <div class="flex fw-bold"><span>Total Laci Seharusnya</span> <span>${window.formatRupiah(data.expected_cash ?? ((parseFloat(data.saldoAwal || data.saldo_awal || 0) || 0) + (parseFloat(data.saldoSistem || data.saldo_sistem || 0) || 0)))}</span></div>
            <div class="flex"><span>Non-Tunai</span> <span>${window.formatRupiah(data.saldoNonTunai || data.saldo_non_tunai || 0)}</span></div>
            <div class="line"></div>

            <div class="fw-bold">REKONSILIASI KAS</div>
            <div class="flex"><span>Uang Tunai Fisik</span> <span>${window.formatRupiah(data.saldoFisik || data.saldo_fisik || 0)}</span></div>
            <div class="flex"><span>Selisih</span> <span>${window.formatRupiah(data.selisih || 0)}</span></div>
            <div class="flex"><span>Status</span> <span class="fw-bold">${data.status || '-'}</span></div>
            <div class="line"></div>

            <div class="fw-bold">CATATAN / KETERANGAN:</div>
            <div style="margin-top: 5px; font-style: italic;">${data.catatan || '-'}</div>
            <div class="line"></div>

            <div class="text-center">
                <br><br>
                ( ................. )<br>
                TTD KASIR
            </div>
            
            <script>
                window.onload = function() { window.print(); window.close(); };
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadAppLists);
} else {
    loadAppLists();
}
