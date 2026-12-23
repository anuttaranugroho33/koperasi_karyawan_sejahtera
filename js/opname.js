// Stok Opname (Stock Audit) Logic for KKMP (REST API)

const initOpname = () => {
    const searchInput = document.getElementById('opname-search');
    const resultsContainer = document.getElementById('search-results');
    const fisikInput = document.getElementById('stok-fisik');
    const btnSubmit = document.getElementById('btn-submit-opname');

    let currentProduct = null;

    searchInput.addEventListener('input', async (e) => {
        const query = e.target.value.toLowerCase();
        if (query.length < 1) {
            resultsContainer.classList.add('d-none');
            return;
        }

        try {
            const res = await window.apiGet(`opname.php?action=search&q=${encodeURIComponent(query)}`);
            if (res.status === 'success') {
                const filtered = res.data || [];
                if (filtered.length > 0) {
                    resultsContainer.innerHTML = filtered.map(p => `
                        <div class="search-item" onclick='selectProductForOpname(${JSON.stringify(p)})'>
                            <div class="fw-bold">${p.nama_produk}</div>
                            <div class="x-small text-muted">ID: #${p.produk_id} | Barcode: ${p.barcode || '-'} | Stok: ${p.stok}</div>
                        </div>
                    `).join('');
                    resultsContainer.classList.remove('d-none');
                } else {
                    resultsContainer.innerHTML = '<div class="p-3 text-center small text-muted">Produk tidak ditemukan</div>';
                    resultsContainer.classList.remove('d-none');
                }
            }
        } catch (err) {
            console.error(err);
        }
    });

    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !resultsContainer.contains(e.target)) {
            resultsContainer.classList.add('d-none');
        }
    });

    window.selectProductForOpname = (prod) => {
        currentProduct = prod;
        
        document.getElementById('target-nama').innerText = currentProduct.nama_produk;
        document.getElementById('target-info').innerText = `ID: #${currentProduct.produk_id} | Kategori: ${currentProduct.kategori}`;
        document.getElementById('stok-sistem').value = currentProduct.stok;
        document.getElementById('stok-fisik').value = currentProduct.stok;
        
        document.getElementById('opname-placeholder').classList.add('d-none');
        document.getElementById('opname-form-container').classList.remove('d-none');
        resultsContainer.classList.add('d-none');
        searchInput.value = '';
        
        calculateDiff();
        fisikInput.focus();
    };

    window.calculateDiff = () => {
        const sistem = parseInt(document.getElementById('stok-sistem').value) || 0;
        const fisik = parseInt(document.getElementById('stok-fisik').value) || 0;
        const selisih = fisik - sistem;

        const diffEl = document.getElementById('stok-selisih');
        const statusEl = document.getElementById('diff-status');
        const container = document.getElementById('diff-container');

        diffEl.innerText = (selisih > 0 ? "+" : "") + selisih;
        
        if (selisih === 0) {
            diffEl.className = "fw-bold fs-3 text-dark";
            statusEl.innerText = "SESUAI";
            statusEl.className = "small fw-bold mt-1 text-muted";
            container.style.backgroundColor = "#f8f9fa";
        } else if (selisih > 0) {
            diffEl.className = "fw-bold fs-3 text-success";
            statusEl.innerText = "SURPLUS (STOK LEBIH)";
            statusEl.className = "small fw-bold mt-1 text-success";
            container.style.backgroundColor = "#f0fdf4";
        } else {
            diffEl.className = "fw-bold fs-3 text-danger";
            statusEl.innerText = "LOSS (STOK KURANG)";
            statusEl.className = "small fw-bold mt-1 text-danger";
            container.style.backgroundColor = "#fef2f2";
        }
    };

    fisikInput.addEventListener('input', calculateDiff);

    btnSubmit.addEventListener('click', async () => {
        if (!currentProduct) return;

        const fisik = parseInt(document.getElementById('stok-fisik').value);
        const sistem = currentProduct.stok;
        const selisih = fisik - sistem;
        const alasan = document.getElementById('opname-alasan').value;

        if (isNaN(fisik)) return alert("Masukkan jumlah stok fisik!");
        if (selisih === 0) {
            if (!confirm("Stok sudah sesuai. Tetap simpan catatan audit?")) return;
        } else {
            if (!confirm(`Konfirmasi perubahan stok: ${sistem} -> ${fisik}?`)) return;
        }

        try {
            const payload = {
                produk_id: currentProduct.produk_id,
                stok_sistem: sistem,
                stok_fisik: fisik,
                selisih: selisih,
                alasan: alasan
            };
            
            const res = await window.apiPost('opname.php', payload);
            if (res.status === 'success') {
                alert("Stok berhasil disesuaikan!");
                resetOpnameForm();
                renderOpnameHistory();
            } else {
                alert(res.message || "Gagal menyimpan opname");
            }
        } catch (err) {
            console.error(err);
            alert("Terjadi kesalahan saat menyimpan data.");
        }
    });

    window.resetOpnameForm = () => {
        currentProduct = null;
        document.getElementById('opname-form-container').classList.add('d-none');
        document.getElementById('opname-placeholder').classList.remove('d-none');
        document.getElementById('opname-search').value = '';
    };

    window.renderOpnameHistory = async () => {
        const list = document.getElementById('opname-history-list');
        const noHistory = document.getElementById('no-history');

        if (!list) return;

        try {
            const res = await window.apiGet('opname.php?action=history');
            if (res.status === 'success') {
                const history = res.data || [];
                
                if (history.length === 0) {
                    list.innerHTML = '';
                    noHistory.classList.remove('d-none');
                    return;
                }

                noHistory.classList.add('d-none');
                list.innerHTML = history.map(h => {
                    const diffClass = h.selisih > 0 ? 'text-success' : (h.selisih < 0 ? 'text-danger' : 'text-muted');
                    return `
                        <tr>
                            <td class="ps-4">
                                <div class="fw-bold">${new Date(h.tanggal).toLocaleDateString('id-ID')}</div>
                                <div class="x-small text-muted">${new Date(h.tanggal).toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'})}</div>
                            </td>
                            <td>
                                <div class="fw-bold">${h.nama_produk}</div>
                                <div class="x-small text-muted">ID: #${h.produk_id}</div>
                            </td>
                            <td class="text-center">${h.stok_sistem}</td>
                            <td class="text-center fw-bold">${h.stok_fisik}</td>
                            <td class="text-center fw-bold ${diffClass}">${h.selisih > 0 ? '+' : ''}${h.selisih}</td>
                            <td><span class="badge bg-light text-dark border">${h.alasan}</span></td>
                        </tr>
                    `;
                }).join('');
            }
        } catch (err) {
            console.error(err);
        }
    };

    window.clearOpnameHistory = async () => {
        if (!confirm("Hapus seluruh riwayat audit stok?")) return;
        try {
            const res = await window.apiDelete('opname.php?action=clear_history');
            if (res.status === 'success') {
                renderOpnameHistory();
            }
        } catch(err) {
            console.error(err);
        }
    };

    renderOpnameHistory();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOpname);
} else {
    initOpname();
}
