// Reports & SHU Logic for KKMP (v2.0 Client-Server)

window.shuResultData = null;
window.lastFilteredTransaksi = null;
window.lastFilteredRekap = [];
window.lastFilteredSHU = [];

const cleanNum = (val) => {
    if (val === undefined || val === null) return 0;
    const cleaned = val.toString().replace(/\./g, "").replace(/,/g, ".");
    return parseFloat(cleaned) || 0;
};

const formatRp = (n) => window.formatRupiah ? window.formatRupiah(n) : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n || 0);
const formatTgl = (s) => window.formatTanggal ? window.formatTanggal(s) : (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-');

// ============================================================
// 1. TAB SWITCHING SYSTEM (Sistem Tab Custom)
// ============================================================
window.scrollTabsSlider = (offset) => {
    const slider = document.getElementById('laporanTabs');
    if (slider) {
        slider.scrollBy({ left: offset, behavior: 'smooth' });
    }
};

window.switchLaporanTab = (targetSelector, activeBtn) => {
    // 1. Update Luxury Top Tabs
    document.querySelectorAll('.laporan-luxury-tab').forEach(btn => {
        btn.classList.remove('active');
    });

    let currentBtn = activeBtn;
    if (!currentBtn) {
        currentBtn = document.querySelector(`.laporan-luxury-tab[data-target="${targetSelector}"]`);
    }

    if (currentBtn) {
        currentBtn.classList.add('active');
        // Auto scroll active tab into view smoothly
        try {
            currentBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } catch (e) {}
    }

    // 2. Update Sidebar Submenu links
    document.querySelectorAll('.sidebar-submenu .sub-link').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('data-sub-target') === targetSelector) {
            link.classList.add('active');
        }
    });

    // 3. Show Target Pane (bulletproof: select all .tab-pane elements regardless of DOM nesting)
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('show', 'active');
        pane.style.setProperty('display', 'none', 'important');
    });

    const targetPane = document.querySelector(targetSelector);
    if (targetPane) {
        targetPane.classList.add('show', 'active');
        targetPane.style.setProperty('display', 'block', 'important');
    }

    // 4. Update URL Hash without harsh scrolling
    if (window.history && window.history.replaceState) {
        window.history.replaceState(null, null, targetSelector);
    } else {
        window.location.hash = targetSelector;
    }

    // 5. Trigger data loading for the selected tab
    if (targetSelector === '#tab-rekap') {
        window.renderTransaksi();
    } else if (targetSelector === '#tab-closing') {
        window.renderClosingHistory();
    } else if (targetSelector === '#tab-labarugi') {
        window.renderLabaRugi();
    } else if (targetSelector === '#tab-aruskas') {
        window.renderArusKas();
    } else if (targetSelector === '#tab-shu') {
        window.loadBebanForSHU();
        window.renderSHUHistory();
    } else if (targetSelector === '#tab-rekap-simpanan') {
        window.renderRekapSimpanan();
    } else if (targetSelector === '#tab-void') {
        window.renderVoidLogs();
    } else if (targetSelector === '#tab-dana-operasional') {
        window.renderDanaOperasional();
    } else if (targetSelector === '#tab-belanja') {
        window.renderBelanja();
    }
};

const setupTabListeners = () => {
    // Top Luxury Tabs
    document.querySelectorAll('.laporan-luxury-tab').forEach(btn => {
        btn.onclick = function(e) {
            e.preventDefault();
            const target = this.getAttribute('data-target');
            if (target) {
                window.switchLaporanTab(target, this);
            }
        };
    });

    // Sidebar Submenu Links
    document.querySelectorAll('.sidebar-submenu .sub-link').forEach(link => {
        link.onclick = function(e) {
            e.preventDefault();
            const target = this.getAttribute('data-sub-target');
            if (target) {
                window.switchLaporanTab(target);
                // Auto close mobile sidebar
                document.getElementById('sidebarMenu')?.classList.remove('show-mobile');
                document.querySelector('.sidebar-overlay')?.classList.remove('show');
            }
        };
    });
};

// ============================================================
// 2. REKAP TRANSAKSI
// ============================================================
window.renderTransaksi = async (dataToRender = null) => {
    const list = document.getElementById('transaction-list');
    if (!list) return;

    let allData = [];
    try {
        const res = await window.apiGet('laporan.php?type=transaksi');
        if (res && res.status === 'success' && Array.isArray(res.data)) {
            allData = res.data;
        }
    } catch (e) {
        console.error("Gagal memuat transaksi:", e);
    }

    const data = dataToRender !== null ? dataToRender : allData;
    window.lastFilteredTransaksi = data;

    list.innerHTML = '';
    let omzet = 0;
    let labaK = 0;

    if (!data || data.length === 0) {
        document.getElementById('no-transaction')?.classList.remove('d-none');
    } else {
        document.getElementById('no-transaction')?.classList.add('d-none');
        [...data].sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal)).forEach(t => {
            omzet += (parseFloat(t.total) || 0);
            const items = t.items || [];
            const lk = items.reduce((acc, it) => acc + (((parseFloat(it.harga_jual) || 0) - (parseFloat(it.harga_beli) || 0)) * (parseInt(it.qty) || 0)), 0);
            labaK += lk;

            const tr = document.createElement('tr');
            tr.className = "animate-fade";
            tr.innerHTML = `
                <td class="ps-4"><span class="badge bg-light text-dark border">#TRS-${t.id}</span></td>
                <td>${formatTgl(t.tanggal)}</td>
                <td><span class="fw-bold">${t.member_nama || (t.member_id ? "ID:" + t.member_id : "-")}</span></td>
                <td class="text-center">${items.reduce((a, b) => a + (parseInt(b.qty) || 0), 0)} Pcs</td>
                <td class="text-center">
                    <span class="badge ${t.metode === 'Tunai' ? 'bg-success' : 'bg-primary'} bg-opacity-10 ${t.metode === 'Tunai' ? 'text-success' : 'text-primary'} border border-opacity-10">${(t.metode||'TUNAI').toUpperCase()}</span>
                </td>
                <td class="text-end fw-bold text-success px-4">${formatRp(t.total)}</td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-primary border-0 rounded-circle" onclick="window.showDetail('${t.id}')">
                        <i class="fas fa-eye"></i>
                    </button>
                </td>
            `;
            list.appendChild(tr);
        });
    }

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    setVal('total-pendapatan', formatRp(omzet));
    setVal('total-transaksi-count', data ? data.length : 0);
    setVal('total-items-terjual', (data || []).reduce((acc, t) => acc + (t.items || []).reduce((a, b) => a + (parseInt(b.qty) || 0), 0), 0));

    // Catatan: Laba Kotor untuk Kalkulator SHU kini diambil dari laporan laba rugi
    // satu tahun penuh (lihat loadBebanForSHU), bukan dari daftar transaksi yang sedang difilter.

    // Render Revenue Trend Chart (7 Hari Terakhir)
    if (allData && allData.length > 0) {
        window.renderRevenueChart(allData);
    }

    // Render Top 5 Products Summary Card
    const topProdList = document.getElementById('top-products-list');
    if (topProdList && allData.length > 0) {
        const prodCount = {};
        allData.forEach(t => {
            (t.items || []).forEach(it => {
                const name = it.nama_produk || 'Barang';
                prodCount[name] = (prodCount[name] || 0) + (parseInt(it.qty) || 0);
            });
        });
        const sortedProds = Object.entries(prodCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
        topProdList.innerHTML = sortedProds.map(([name, qty], idx) => `
            <div class="list-group-item d-flex justify-content-between align-items-center py-2 px-3 border-0">
                <span class="small fw-bold text-dark text-truncate me-2">${idx + 1}. ${name}</span>
                <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill">${qty} terjual</span>
            </div>
        `).join('') || '<div class="text-center p-3 text-muted small">Belum ada data</div>';
    }
};

window.renderRevenueChart = (data) => {
    const ctx = document.getElementById('revenueTrendChart');
    if (!ctx || typeof Chart === 'undefined') return;

    const labels = [];
    const values = [];

    // Last 7 days
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const ds = `${y}-${m}-${day}`;
        
        labels.push(d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }));
        const dayTotal = (data || []).filter(t => t.tanggal && t.tanggal.startsWith(ds)).reduce((a, b) => a + (parseFloat(b.total) || 0), 0);
        values.push(dayTotal);
    }

    if (window.myRevenueTrendChart && typeof window.myRevenueTrendChart.destroy === 'function') {
        window.myRevenueTrendChart.destroy();
    }

    window.myRevenueTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Omzet',
                data: values,
                borderColor: '#dc3545',
                backgroundColor: 'rgba(220, 53, 69, 0.08)',
                borderWidth: 3,
                tension: 0.35,
                fill: true,
                pointBackgroundColor: '#dc3545',
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 5,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#1e293b',
                    padding: 10,
                    titleFont: { size: 12, weight: 'bold' },
                    bodyFont: { size: 12 },
                    callbacks: {
                        label: function(context) {
                            return ' Omzet: ' + formatRp(context.raw);
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(0,0,0,0.05)' },
                    ticks: {
                        callback: function(val) {
                            if (val >= 1000000) return (val / 1000000).toFixed(1) + 'M';
                            if (val >= 1000) return (val / 1000).toFixed(0) + 'k';
                            return val;
                        }
                    }
                }
            }
        }
    });
};

window.filterTransaksi = async () => {
    const search = document.getElementById('filter-search')?.value.toLowerCase() || "";
    const start = document.getElementById('filter-start-date')?.value || "";
    const end = document.getElementById('filter-end-date')?.value || "";
    const method = document.getElementById('filter-payment')?.value || "";

    let filtered = [];
    try {
        const res = await window.apiGet(`laporan.php?type=transaksi&start_date=${start}&end_date=${end}&search=${encodeURIComponent(search)}&payment=${encodeURIComponent(method)}`);
        if (res && res.status === 'success') filtered = res.data;
    } catch (e) {
        console.error(e);
    }

    window.renderTransaksi(filtered);
};

window.resetFilter = () => {
    const ids = ['filter-search', 'filter-start-date', 'filter-end-date', 'filter-payment'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    window.renderTransaksi();
};

window.showDetail = async (id) => {
    let t = null;
    try {
        const res = await window.apiGet(`laporan.php?type=detail_transaksi&id=${id}`);
        if (res && res.status === 'success') t = res.data;
    } catch (e) {
        console.error(e);
    }

    if (!t) return alert("Transaksi tidak ditemukan!");

    const setTxt = (elId, val) => { document.getElementById(elId) && (document.getElementById(elId).innerText = val); };
    setTxt('detail-id', `#TRS-${t.id}`);
    setTxt('detail-tanggal', formatTgl(t.tanggal));
    setTxt('detail-metode', t.metode || "-");
    setTxt('detail-total', formatRp(t.total || 0));
    setTxt('detail-bayar', formatRp(t.bayar || 0));
    setTxt('detail-kembalian', formatRp(t.kembalian || 0));

    const list = document.getElementById('detail-items-list');
    if (list) {
        list.innerHTML = (t.items || []).map(it => `
            <div class="d-flex justify-content-between mb-1 border-bottom pb-1 small">
                <span>${window.capitalizeText ? window.capitalizeText(it.nama_produk) : it.nama_produk} (x${it.qty || 0})</span>
                <span>${formatRp(it.subtotal || 0)}</span>
            </div>
        `).join('');
    }

    const modalEl = document.getElementById('modalDetail');
    if (modalEl) {
        const btnReprint = document.getElementById('btn-reprint');
        if (btnReprint) btnReprint.onclick = () => window.printStruk && window.printStruk(t.id);

        const btnWA = document.getElementById('btn-wa-reprint');
        if (btnWA) btnWA.onclick = () => window.shareToWhatsApp && window.shareToWhatsApp(t.id);

        const btnVoid = document.getElementById('btn-void-transaction');
        if (btnVoid) {
            btnVoid.onclick = () => window.voidTransaksi(t.id);
            const role = (sessionStorage.getItem('kkmp_role') || '').toLowerCase();
            btnVoid.style.display = (role === 'admin') ? 'block' : 'none';
        }

        const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        modal.show();
    }
};

window.updateBersih = () => {
    const lk = parseFloat(document.getElementById('display-laba-kotor')?.dataset.value) || 0;
    const tb = parseFloat(document.getElementById('display-total-beban')?.dataset.value) || 0;
    const bersih = Math.max(0, lk - tb);

    document.querySelectorAll('#shu-laba-bersih, #global-laba-bersih').forEach(el => {
        el.value = Math.round(bersih).toLocaleString('id-ID');
    });
};

// ============================================================
// 3. REKAP SIMPANAN
// ============================================================
window.allRekapData = [];

window.loadRekapSimpananByYear = async () => {
    const yr = document.getElementById('filter-rekap-simpanan-tahun')?.value || 'all';
    const searchInput = document.getElementById('search-rekap-simpanan');
    if (searchInput) searchInput.value = '';
    await window.renderRekapSimpanan(null, yr);
};

window.renderRekapSimpanan = async (customData = null, yearParam = null) => {
    const list = document.getElementById('rekap-simpanan-list');
    if (!list) return;

    const yr = yearParam !== null ? yearParam : (document.getElementById('filter-rekap-simpanan-tahun')?.value || 'all');

    let rekapData = [];
    try {
        if (customData !== null) {
            rekapData = customData;
        } else {
            const res = await window.apiGet(`laporan.php?type=rekap_simpanan&year=${yr}`);
            if (res && res.status === 'success' && Array.isArray(res.data)) {
                rekapData = res.data;
                window.allRekapData = rekapData;
            }
        }
    } catch (e) {
        console.error("Gagal memuat rekap simpanan:", e);
    }

    window.lastFilteredRekap = rekapData;
    list.innerHTML = '';
    let tP = 0, tW = 0, tS = 0;

    const sortedData = [...rekapData].sort((a, b) => (a.nama || "").localeCompare(b.nama || ""));

    if (sortedData.length === 0) {
        list.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">Tidak ada data simpanan ditemukan.</td></tr>';
    } else {
        sortedData.forEach(r => {
            const valP = parseFloat(r.simpanan_pokok) || 0;
            const valW = parseFloat(r.simpanan_wajib) || 0;
            const valS = parseFloat(r.simpanan_sukarela) || 0;
            const sub = valP + valW + valS;

            tP += valP; tW += valW; tS += valS;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="ps-4">
                    <div class="fw-bold text-dark">${(r.nama||'').toUpperCase()}</div>
                    <div class="small text-muted">ID: #${r.id} | NIK: ${r.nik || '-'}</div>
                </td>
                <td class="text-end text-muted">${formatRp(valP)}</td>
                <td class="text-end text-muted">${formatRp(valW)}</td>
                <td class="text-end text-muted">${formatRp(valS)}</td>
                <td class="text-end fw-bold text-primary px-4 bg-primary bg-opacity-10">${formatRp(sub)}</td>
            `;
            list.appendChild(tr);
        });
    }

    const setF = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = formatRp(val); };
    setF('total-pokok-koperasi', tP);
    setF('total-wajib-koperasi', tW);
    setF('total-sukarela-koperasi', tS);
    setF('total-modal-koperasi', tP + tW + tS);
};

window.filterRekapSimpanan = () => {
    const query = (document.getElementById('search-rekap-simpanan')?.value || "").toLowerCase().trim();
    const source = window.allRekapData && window.allRekapData.length > 0 ? window.allRekapData : (window.lastFilteredRekap || []);
    const filtered = source.filter(m => (m.nama || "").toLowerCase().includes(query) || (m.nik || "").toLowerCase().includes(query));
    window.renderRekapSimpanan(filtered);
};

window.exportRekapSimpanan = async () => {
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");

    const activeYear = document.getElementById('filter-rekap-simpanan-tahun')?.value || 'all';
    let defaultYear = activeYear !== 'all' ? activeYear : new Date().getFullYear();

    let inputTahun = prompt("Masukkan Tahun Simpanan yang ingin diekspor ke Excel (Contoh: 2025 atau 2026):", defaultYear);
    if (!inputTahun) return; // Dibatalkan

    const currentYear = parseInt(inputTahun);
    if (isNaN(currentYear)) return alert("Tahun tidak valid!");

    try {
        const res = await window.apiGet(`laporan.php?type=rekap_simpanan_tahunan&year=${currentYear}`);
        if (!res || res.status !== 'success' || !Array.isArray(res.data) || res.data.length === 0) {
            return alert("Gagal mengambil data simpanan untuk tahun " + currentYear);
        }

        const members = res.data;
        const excelData = members.map(m => {
            const b = m.bulan || {};
            return {
                "NIK": m.nik || `#${m.id}`,
                "NAMA": (m.nama || '').toUpperCase(),
                "POKOK": parseFloat(m.simpanan_pokok) || 0,
                "SUKARELA": parseFloat(m.simpanan_sukarela) || 0,
                "TAHUN": currentYear,
                "JANUARI": b[1] || "",
                "FEBRUARI": b[2] || "",
                "MARET": b[3] || "",
                "APRIL": b[4] || "",
                "MEI": b[5] || "",
                "JUNI": b[6] || "",
                "JULI": b[7] || "",
                "AGUSTUS": b[8] || "",
                "SEPTEMBER": b[9] || "",
                "OKTOBER": b[10] || "",
                "NOVEMBER": b[11] || "",
                "DESEMBER": b[12] || ""
            };
        });

        const ws = XLSX.utils.json_to_sheet(excelData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Simpanan");
        XLSX.writeFile(wb, `Rekap_Simpanan_${currentYear}.xlsx`);
    } catch (e) {
        console.error("Gagal ekspor rekap simpanan:", e);
        alert("Terjadi kesalahan saat mengekspor data simpanan.");
    }
};

window.exportRekapSimpananPDF = () => {
    const data = window.lastFilteredRekap || window.allRekapData || [];
    if (!data || data.length === 0) return alert("Belum ada data simpanan untuk dicetak!");
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");

    const activeYear = document.getElementById('filter-rekap-simpanan-tahun')?.value || 'all';
    const yearText = activeYear === 'all' ? 'SEMUA TAHUN (TOTAL SALDO)' : `TAHUN ${activeYear}`;

    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.setFont(undefined, 'bold');
    doc.text(`REKAP SALDO SIMPANAN ANGGOTA - ${yearText}`, 14, 15);
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(`Dicetak pada: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, 14, 22);

    let totP = 0, totW = 0, totS = 0, totAll = 0;
    const bodyData = data.map(m => {
        const p = parseFloat(m.simpanan_pokok) || 0;
        const w = parseFloat(m.simpanan_wajib) || 0;
        const s = parseFloat(m.simpanan_sukarela) || 0;
        const sub = p + w + s;
        totP += p; totW += w; totS += s; totAll += sub;
        return [
            m.nik || `#${m.id}`,
            (m.nama || '').toUpperCase(),
            formatRp(p),
            formatRp(w),
            formatRp(s),
            formatRp(sub)
        ];
    });

    doc.autoTable({
        head: [['NIK/ID', 'Nama Anggota', 'Pokok', 'Wajib', 'Sukarela', 'Total Saldo']],
        body: bodyData,
        startY: 28,
        theme: 'striped',
        headStyles: { fillColor: [33, 115, 70] },
        columnStyles: {
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right' },
            5: { halign: 'right', fontStyle: 'bold' }
        },
        foot: [['TOTAL KESELURUHAN', '', formatRp(totP), formatRp(totW), formatRp(totS), formatRp(totAll)]],
        footStyles: { fillColor: [248, 249, 250], textColor: [33, 115, 70], fontStyle: 'bold' },
        showFoot: 'lastPage',
        styles: { fontSize: 8 }
    });

    doc.save(`Rekap_Simpanan_KKMP_${new Date().toISOString().split('T')[0]}.pdf`);
};


// ============================================================
// 4. KALKULATOR SHU
// ============================================================
window.loadBebanForSHU = async () => {
    const container = document.getElementById('list-beban-container');
    const displayTotal = document.getElementById('display-total-beban');
    const displayLabaKotor = document.getElementById('display-laba-kotor');
    const currentYear = new Date().getFullYear();

    // Laba kotor satu tahun penuh (Omzet - HPP) dari server
    try {
        const lr = await window.apiGet(`laporan.php?type=laba_rugi&month=ALL&year=${currentYear}`);
        if (lr && lr.status === 'success' && lr.data && displayLabaKotor) {
            const lk = parseFloat(lr.data.laba_kotor) || 0;
            displayLabaKotor.innerText = formatRp(lk);
            displayLabaKotor.dataset.value = lk;
            window.updateBersih();
        }
    } catch (e) {
        console.error("Gagal load laba kotor untuk SHU:", e);
    }

    try {
        const res = await window.apiGet(`pengeluaran.php?year=${currentYear}`);
        if (res && res.status === 'success') {
            const rawExpenses = Array.isArray(res.data) ? res.data : (res.data?.data || []);
            // Kecualikan 'Belanja Barang' (kulakan stok) karena sudah dihitung dalam HPP
            const expenses = rawExpenses.filter(b => b.kategori !== 'Belanja Barang');
            let totalBeban = 0;
            
            if (container) {
                if (expenses.length === 0) {
                    container.innerHTML = '<div class="p-3 text-center text-muted small">Belum ada catatan pengeluaran.</div>';
                } else {
                    container.innerHTML = expenses.map(b => {
                        const nom = parseFloat(b.nominal) || 0;
                        totalBeban += nom;
                        return `
                            <div class="list-group-item d-flex justify-content-between align-items-center py-2 px-2 border-0 border-bottom">
                                <div class="text-truncate me-2">
                                    <span class="fw-bold text-dark d-block text-truncate" style="font-size: 0.75rem;">${b.nama}</span>
                                    <span class="badge bg-light text-muted border" style="font-size: 0.65rem;">${b.kategori}</span>
                                </div>
                                <span class="fw-bold text-danger small">${formatRp(nom)}</span>
                            </div>
                        `;
                    }).join('');
                }
            }

            if (displayTotal) {
                displayTotal.innerText = formatRp(totalBeban);
                displayTotal.dataset.value = totalBeban;
            }

            window.updateBersih();
        }
    } catch(e) {
        console.error("Gagal load beban untuk SHU:", e);
        if (container) container.innerHTML = '<div class="p-3 text-center text-danger small">Gagal memuat data pengeluaran</div>';
    }
};

window.runSHUCalculation = async (e) => {
    if (e) e.preventDefault();
    try {
        const labaInput = document.querySelector('#shu-laba-bersih');
        const laba = cleanNum(labaInput?.value || 0);
        const pMod = cleanNum(document.getElementById('shu-porsi-modal')?.value || 0);
        const pUsa = cleanNum(document.getElementById('shu-porsi-usaha')?.value || 0);
        const pCad = cleanNum(document.getElementById('shu-porsi-cadangan')?.value || 0);
        const pPen = cleanNum(document.getElementById('shu-porsi-pengurus')?.value || 0);
        const pSos = cleanNum(document.getElementById('shu-porsi-sosial')?.value || 0);

        if (Math.round(pMod + pUsa + pCad + pPen + pSos) !== 100) {
            return alert("Porsi alokasi harus total tepat 100% (Saat ini: " + (pMod+pUsa+pCad+pPen+pSos) + "%)");
        }

        const payload = {
            periode: new Date().getFullYear(),
            laba: laba,
            alokasi: {
                jasa_modal: pMod,
                jasa_usaha: pUsa,
                cadangan: pCad,
                pengurus: pPen,
                sosial: pSos
            }
        };

        const res = await window.apiPost('shu.php?action=calculate', payload);
        if (res && res.status === 'success') {
            const results = res.data;
            window.shuResultData = results;
            const members = results.members || [];
            window.renderSHUAllocation(members);

            const setSum = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = formatRp(val); };
            setSum('summary-cadangan', laba * (pCad / 100));
            setSum('summary-pengurus', laba * (pPen / 100));
            setSum('summary-sosial', laba * (pSos / 100));
            document.getElementById('shu-summary-panel')?.classList.remove('d-none');

            ['btn-save-shu', 'btn-export-shu', 'btn-export-shu-pdf'].forEach(id => {
                const el = document.getElementById(id); if (el) el.disabled = false;
            });
            alert("Perhitungan SHU Selesai! Data dibagikan kepada " + members.length + " Anggota.");
        } else {
            alert((res && res.message) || "Gagal menghitung SHU");
        }
    } catch (err) {
        console.error(err);
    }
};

window.renderSHUAllocation = (data = null) => {
    const list = document.getElementById('shu-result-list');
    const footer = document.getElementById('shu-result-footer');
    if (!list) return;

    const toRender = Array.isArray(data) ? data : (window.shuResultData?.members || []);
    window.lastFilteredSHU = toRender;

    list.innerHTML = '';
    let totJM = 0, totJU = 0, totSum = 0;

    if (!toRender || toRender.length === 0) {
        list.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-muted">Belum ada data kalkulasi. Tekan tombol "Hitung Pembagian".</td></tr>`;
        footer?.classList.add('d-none');
    } else {
        toRender.forEach(r => {
            const jm = parseFloat(r.jasa_modal) || 0;
            const ju = parseFloat(r.jasa_usaha) || 0;
            const tot = parseFloat(r.total) || 0;

            totJM += jm;
            totJU += ju;
            totSum += tot;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="ps-4">
                    <div class="fw-bold text-dark">${r.member_nama}</div>
                    <div class="small text-muted">NIK: ${r.nik || '-'}</div>
                </td>
                <td class="text-end small">${formatRp(jm)}</td>
                <td class="text-end small">${formatRp(ju)}</td>
                <td class="text-end fw-bold text-success px-4 bg-success bg-opacity-10">${formatRp(tot)}</td>
            `;
            list.appendChild(tr);
        });

        footer?.classList.remove('d-none');
        const setF = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = formatRp(val); };
        setF('shu-total-jasa-modal', totJM);
        setF('shu-total-jasa-usaha', totJU);
        setF('shu-total-dibagikan', totSum);
    }
};

window.filterSHUResult = () => {
    const query = document.getElementById('search-shu-result')?.value.toLowerCase() || "";
    const allMembers = window.shuResultData?.members || window.lastFilteredSHU || [];
    const filtered = allMembers.filter(m => (m.member_nama || "").toLowerCase().includes(query) || (m.nik || "").includes(query));
    window.renderSHUAllocation(filtered);
};

window.saveArsipSHU = async () => {
    const members = window.shuResultData?.members || [];
    if (members.length === 0) return alert("Lakukan kalkulasi SHU terlebih dahulu!");
    if (!confirm("Simpan riwayat SHU final ini ke arsip database?")) return;
    
    try {
        const payload = { 
            periode: new Date().getFullYear(),
            data: window.shuResultData 
        };
        const res = await window.apiPost('shu.php?action=save', payload);
        if (res && res.status === 'success') {
            await window.renderSHUHistory();
            alert("Arsip SHU Berhasil Disimpan!");
        } else {
            alert((res && res.message) || "Gagal menyimpan arsip SHU");
        }
    } catch(e) {
        console.error(e);
    }
};

window.renderSHUHistory = async () => {
    const list = document.getElementById('shu-history-list');
    if (!list) return;
    
    let history = [];
    try {
        const res = await window.apiGet('shu.php?action=history');
        if (res && res.status === 'success' && Array.isArray(res.data)) history = res.data;
    } catch(e) {
        console.error(e);
    }

    list.innerHTML = (!history || history.length === 0) ? '<tr><td colspan="5" class="text-center py-4 text-muted">Belum ada arsip riwayat SHU.</td></tr>' :
        history.map(h => `
            <tr>
                <td class="ps-4 small">${formatTgl(h.tanggal || h.created_at)}</td>
                <td class="fw-bold">${h.periode}</td>
                <td class="text-end small">${formatRp(h.laba_bersih || h.laba)}</td>
                <td class="text-end text-success fw-bold">${formatRp(h.total_dibagikan || h.totalDibagikan)}</td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-danger border-0" onclick="window.hapusArsipSHU(${h.id})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `).join('');
};

window.hapusArsipSHU = async (id) => {
    if (!confirm("Hapus riwayat SHU ini?")) return;
    try {
        const res = await window.apiDelete(`shu.php?id=${id}`);
        if (res && res.status === 'success') {
            await window.renderSHUHistory();
        } else {
            alert((res && res.message) || "Gagal menghapus");
        }
    } catch(e) {
        console.error(e);
    }
};

window.exportSHU = () => {
    const members = window.shuResultData?.members || window.lastFilteredSHU || [];
    if (!members || members.length === 0) return alert("Belum ada data SHU untuk diekspor.");
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");
    const ws = XLSX.utils.json_to_sheet(members.map(m => ({
        "NIK": m.nik || '-',
        "Nama Anggota": m.member_nama,
        "Total Simpanan (Rp)": m.simpanan || 0,
        "Poin Transaksi": m.poin || 0,
        "Jasa Modal (Rp)": m.jasa_modal,
        "Jasa Usaha (Rp)": m.jasa_usaha,
        "Total SHU Diterima (Rp)": m.total
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SHU");
    XLSX.writeFile(wb, `Alokasi_SHU_KKMP_${new Date().getFullYear()}.xlsx`);
};

window.exportSHUPDF = () => {
    const members = window.shuResultData?.members || window.lastFilteredSHU || [];
    if (!members || members.length === 0) return alert("Belum ada data SHU untuk dicetak.");
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("DAFTAR PEMBAGIAN SISA HASIL USAHA (SHU)", 14, 15);
    doc.setFontSize(10);
    doc.text(`Tahun Buku: ${new Date().getFullYear()} | Dicetak: ${new Date().toLocaleDateString('id-ID')}`, 14, 22);

    const rows = members.map(m => [
        m.nik || '-',
        m.member_nama,
        formatRp(m.jasa_modal),
        formatRp(m.jasa_usaha),
        formatRp(m.total)
    ]);

    doc.autoTable({
        head: [['NIK', 'Nama Anggota', 'Jasa Modal', 'Jasa Usaha', 'Total Diterima']],
        body: rows,
        startY: 28,
        theme: 'striped',
        styles: { fontSize: 8 }
    });
    doc.save(`Alokasi_SHU_KKMP_${new Date().getFullYear()}.pdf`);
};

// ============================================================
// 5. EXPORTS (EXCEL & PDF TRANSAKSI)
// ============================================================
window.exportToExcel = () => {
    const data = window.lastFilteredTransaksi || [];
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");
    const ws = XLSX.utils.json_to_sheet(data.map(t => ({
        "No. Struk": `#TRS-${t.id}`,
        "Tanggal": formatTgl(t.tanggal),
        "Pelanggan": t.member_nama || 'Umum',
        "Metode": t.metode || 'Tunai',
        "Total (Rp)": t.total
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Transaksi");
    XLSX.writeFile(wb, `Rekap_Transaksi_KKMP_${new Date().toISOString().split('T')[0]}.xlsx`);
};

window.exportPDF = () => {
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("REKAP TRANSAKSI PENJUALAN KKMP", 14, 15);
    doc.setFontSize(10);
    doc.text(`Dicetak pada: ${new Date().toLocaleDateString('id-ID')}`, 14, 22);

    const rows = (window.lastFilteredTransaksi || []).map(t => [
        `#TRS-${t.id}`,
        formatTgl(t.tanggal),
        t.member_nama || 'Umum',
        t.metode || 'Tunai',
        formatRp(t.total)
    ]);

    doc.autoTable({
        head: [['No. Struk', 'Tanggal', 'Pelanggan', 'Metode', 'Total']],
        body: rows,
        startY: 28,
        theme: 'striped',
        styles: { fontSize: 8 }
    });
    doc.save(`Rekap_Transaksi_KKMP_${new Date().toISOString().split('T')[0]}.pdf`);
};

// ============================================================
// 6. DANA OPERASIONAL
// ============================================================
window.lastDanaOperasionalData = [];

window.renderDanaOperasional = async () => {
    const month = document.getElementById('dana-op-month')?.value || "ALL";
    const year = document.getElementById('dana-op-year')?.value || new Date().getFullYear();
    const list = document.getElementById('dana-op-table-body');
    const totalDisplay = document.getElementById('dana-op-total-display');
    if (!list) return;

    let data = [];
    try {
        const res = await window.apiGet(`laporan.php?type=dana_operasional&month=${month}&year=${year}`);
        if (res && res.status === 'success' && Array.isArray(res.data)) data = res.data;
    } catch(e) {
        console.error(e);
    }

    window.lastDanaOperasionalData = data;
    let totalFund = 0;
    list.innerHTML = '';
    
    if (!data || data.length === 0) {
        list.innerHTML = '<tr><td colspan="4" class="text-center py-5 text-muted">Tidak ada dana operasional tercatat pada periode ini.</td></tr>';
    } else {
        data.forEach(s => {
            const sub = parseFloat(s.subtotal || (s.qty * s.dana_operasional) || 0);
            totalFund += sub;
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="ps-3 fw-bold text-dark">${s.nama_produk || s.nama}</td>
                <td class="text-center">${s.qty} Pcs</td>
                <td class="text-end text-muted">${formatRp(s.dana_operasional || s.rate || 0)}</td>
                <td class="text-end fw-bold text-warning pe-3">${formatRp(sub)}</td>
            `;
            list.appendChild(tr);
        });
    }
    if (totalDisplay) totalDisplay.innerText = formatRp(totalFund);
};

window.exportDanaOperasionalExcel = () => {
    const data = window.lastDanaOperasionalData || [];
    if (!data.length) return alert("Tidak ada data dana operasional untuk diekspor.");
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");
    const month = document.getElementById('dana-op-month')?.value || "ALL";
    const year = document.getElementById('dana-op-year')?.value || new Date().getFullYear();
    const ws = XLSX.utils.json_to_sheet(data.map(s => ({
        "Nama Produk": s.nama_produk || s.nama,
        "Qty Terjual": parseInt(s.qty) || 0,
        "Dana per Pcs (Rp)": parseFloat(s.dana_operasional || s.rate || 0),
        "Subtotal Dana (Rp)": parseFloat(s.subtotal || (s.qty * s.dana_operasional) || 0)
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dana Operasional");
    XLSX.writeFile(wb, `Dana_Operasional_${month}_${year}.xlsx`);
};

window.exportDanaOperasionalPDF = () => {
    const data = window.lastDanaOperasionalData || [];
    if (!data.length) return alert("Tidak ada data dana operasional untuk dicetak.");
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");
    const month = document.getElementById('dana-op-month')?.value || "ALL";
    const year = document.getElementById('dana-op-year')?.value || new Date().getFullYear();
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`LAPORAN DANA OPERASIONAL (${month === 'ALL' ? 'Tahun ' + year : month + '/' + year})`, 14, 15);
    let total = 0;
    const rows = data.map(s => {
        const sub = parseFloat(s.subtotal || (s.qty * s.dana_operasional) || 0);
        total += sub;
        return [
            s.nama_produk || s.nama,
            `${s.qty} Pcs`,
            formatRp(s.dana_operasional || s.rate || 0),
            formatRp(sub)
        ];
    });
    doc.autoTable({
        head: [['Nama Produk', 'Qty Terjual', 'Dana per Pcs', 'Subtotal Dana']],
        body: rows,
        foot: [['TOTAL DANA OPERASIONAL', '', '', formatRp(total)]],
        startY: 22,
        theme: 'striped',
        styles: { fontSize: 9 }
    });
    doc.save(`Dana_Operasional_${month}_${year}.pdf`);
};

// ============================================================
// 7. RIWAYAT VOID
// ============================================================
window.renderVoidLogs = async () => {
    const list = document.getElementById('void-list');
    if (!list) return;

    let logs = [];
    try {
        const res = await window.apiGet('laporan.php?type=void_log');
        if (res && res.status === 'success' && Array.isArray(res.data)) logs = res.data;
    } catch(e) {
        console.error(e);
    }

    list.innerHTML = (!logs || logs.length === 0) ? '<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada riwayat pembatalan transaksi (Void).</td></tr>' :
        logs.map(v => `
            <tr>
                <td class="ps-4 fw-bold">#TRS-${v.transaksi_id || v.id}</td>
                <td>${formatTgl(v.tanggal_transaksi || v.tanggal)}</td>
                <td class="text-danger small">${formatTgl(v.voided_at || v.voidedAt || v.tanggal)}</td>
                <td><span class="badge bg-secondary">${v.voided_by || v.voidedBy || 'Admin'}</span></td>
                <td>${v.metode || 'Tunai'}</td>
                <td class="text-end fw-bold text-danger px-4">${formatRp(v.total)}</td>
            </tr>
        `).join('');
};

window.voidTransaksi = async (id) => {
    if (!confirm("ÃƒÂ¢Ã…Â¡Ã‚Â ÃƒÂ¯Ã‚Â¸Ã‚Â PERINGATAN: Batalkan transaksi ini secara permanen?\nStok produk dan poin anggota akan dikembalikan otomatis.")) return;
    try {
        const res = await window.apiPost(`transaksi.php?action=void&id=${id}`, {});
        if (res && res.status === 'success') {
            const modalEl = document.getElementById('modalDetail');
            if (modalEl) {
                const modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();
            }
            await window.renderTransaksi();
            await window.renderVoidLogs();
            alert("ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Transaksi #" + id + " telah dibatalkan (VOID) dan stok telah dikembalikan.");
        } else {
            alert((res && res.message) || "Gagal void transaksi");
        }
    } catch(e) {
        console.error(e);
    }
};

// ============================================================
// 8. RIWAYAT BELANJA (PURCHASES)
// ============================================================
window.allPurchasesData = [];

window.renderBelanja = async (dataToRender = null) => {
    const list = document.getElementById('purchase-history-list');
    const badge = document.getElementById('purchase-count-badge');
    if (!list) return;

    let filtered = dataToRender;
    if (!dataToRender) {
        try {
            const res = await window.apiGet('laporan.php?type=purchases');
            if (res && res.status === 'success' && Array.isArray(res.data)) {
                filtered = res.data;
                window.allPurchasesData = res.data;
            } else {
                filtered = [];
                window.allPurchasesData = [];
            }
        } catch(e) {
            console.error(e);
            filtered = [];
            window.allPurchasesData = [];
        }
    }

    list.innerHTML = '';
    if (badge) badge.innerText = `${filtered.length} Nota`;

    if (filtered.length > 0) {
        [...filtered].sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal)).forEach(p => {
            const tr = document.createElement('tr');
            tr.className = "animate-fade";
            const statusBadge = p.status === 'Lunas' ?
                '<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-10">LUNAS CASH</span>' :
                '<span class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-10">HUTANG</span>';

            const itemsCount = (p.items && Array.isArray(p.items)) ? p.items.length : 0;
            const itemsSnippet = itemsCount > 0 
                ? `<div class="small text-muted" style="font-size:0.75rem;"><i class="fas fa-box-open text-warning me-1"></i>${itemsCount} Macam Produk</div>` 
                : `<div class="small text-muted" style="font-size:0.75rem;">-</div>`;

            tr.innerHTML = `
                <td class="ps-4">
                    <div class="fw-bold" style="font-size: 0.85rem;">${formatTgl(p.tanggal)}</div>
                </td>
                <td>
                    <div class="fw-bold text-dark text-uppercase" style="cursor: pointer;" onclick="window.showBelanjaDetail('${p.id}')" title="Klik untuk lihat rincian produk">
                        ${p.supplier_nama || p.supplierNama || 'Supplier'}
                    </div>
                    ${itemsSnippet}
                </td>
                <td>
                    <span class="badge bg-light text-dark border px-2 py-1" style="cursor: pointer; font-size: 0.8rem;" onclick="window.showBelanjaDetail('${p.id}')" title="Klik untuk lihat rincian produk">
                        ${p.nota || '-'}
                    </span>
                </td>
                <td class="text-center">${statusBadge}</td>
                <td class="text-end fw-bold text-dark px-4">${formatRp(p.total)}</td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 me-1 shadow-sm" onclick="window.showBelanjaDetail('${p.id}')" title="Lihat Rincian Produk">
                        <i class="fas fa-eye me-1"></i>Rincian
                    </button>
                    <button class="btn btn-sm btn-outline-danger border-0 rounded-circle" onclick="window.voidBelanja('${p.id}')" title="Batalkan (Void)">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </td>
            `;
            list.appendChild(tr);
        });
    } else {
        list.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada riwayat nota pembelian.</td></tr>';
    }
};

window.filterBelanja = () => {
    const q = (document.getElementById('search-belanja')?.value || '').toLowerCase().trim();
    if (!window.allPurchasesData) return;
    if (!q) {
        window.renderBelanja(window.allPurchasesData);
        return;
    }
    const filtered = window.allPurchasesData.filter(p => {
        const sup = (p.supplier_nama || p.supplierNama || '').toLowerCase();
        const nota = (p.nota || '').toLowerCase();
        const hasItem = (p.items || []).some(it => (it.nama_produk || it.nama || '').toLowerCase().includes(q));
        return sup.includes(q) || nota.includes(q) || hasItem;
    });
    window.renderBelanja(filtered);
};

window.showBelanjaDetail = async (id) => {
    let p = (window.allPurchasesData || []).find(x => String(x.id) === String(id));
    if (!p || !p.items || p.items.length === 0) {
        try {
            const res = await window.apiGet(`laporan.php?type=detail_belanja&id=${id}`);
            if (res && res.status === 'success' && res.data) {
                p = res.data;
            }
        } catch(e) {
            console.error(e);
        }
    }

    if (!p) return alert("Data riwayat belanja tidak ditemukan!");

    const setTxt = (elId, val) => { const el = document.getElementById(elId); if (el) el.innerText = val; };
    const setHtml = (elId, val) => { const el = document.getElementById(elId); if (el) el.innerHTML = val; };

    setTxt('belanja-detail-supplier', (p.supplier_nama || p.supplierNama || 'Supplier').toUpperCase());
    setTxt('belanja-detail-nota', `No. Nota: ${p.nota || '-'}`);
    setTxt('belanja-detail-tanggal', formatTgl(p.tanggal));

    const statusBadge = p.status === 'Lunas' ?
        '<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-10 px-3 py-1">LUNAS CASH</span>' :
        '<span class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-10 px-3 py-1">HUTANG</span>';
    setHtml('belanja-detail-status', statusBadge);
    setTxt('belanja-detail-total', formatRp(p.total || 0));

    const itemsList = document.getElementById('belanja-items-list');
    if (itemsList) {
        const items = p.items || [];
        if (items.length > 0) {
            let totalHitung = 0;
            itemsList.innerHTML = items.map((it, idx) => {
                const nama = it.nama_produk || it.nama || 'Produk';
                const qty = parseInt(it.qty) || 1;
                const hb = parseFloat(it.harga_beli || it.hargaBeli || 0);
                const sub = parseFloat(it.subtotal || (hb * qty));
                totalHitung += sub;
                return `
                    <tr>
                        <td class="ps-4 py-3">
                            <div class="fw-bold text-dark">${idx + 1}. ${nama}</div>
                            ${it.barcode ? `<div class="small text-muted font-monospace"><i class="fas fa-barcode me-1"></i>${it.barcode}</div>` : ''}
                        </td>
                        <td class="text-center py-3">
                            <span class="badge bg-light text-dark border px-2 py-1 fw-bold fs-6">${qty}</span>
                        </td>
                        <td class="text-end py-3 text-muted">${formatRp(hb)}</td>
                        <td class="text-end pe-4 py-3 fw-bold text-dark">${formatRp(sub)}</td>
                    </tr>
                `;
            }).join('');
            if (p.total === 0 || !p.total) {
                setTxt('belanja-detail-total', formatRp(totalHitung));
            }
        } else {
            itemsList.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-muted">Tidak ada rincian produk tercatat untuk nota ini.</td></tr>`;
        }
    }

    const modalEl = document.getElementById('modalBelanjaDetail');
    if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        modal.show();
    }
};

window.printNotaBelanja = () => {
    const sup = document.getElementById('belanja-detail-supplier')?.innerText || 'Supplier';
    const nota = document.getElementById('belanja-detail-nota')?.innerText || '';
    const tgl = document.getElementById('belanja-detail-tanggal')?.innerText || '';
    const status = document.getElementById('belanja-detail-status')?.innerText || '';
    const total = document.getElementById('belanja-detail-total')?.innerText || 'Rp 0';
    const items = document.getElementById('belanja-items-list')?.innerHTML || '';

    const printWin = window.open('', '', 'width=800,height=600');
    if (!printWin) return alert("Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak.");
    printWin.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Nota Belanja - ${nota}</title>
            <style>
                body { font-family: system-ui, -apple-system, sans-serif; padding: 30px; color: #222; }
                h3 { margin: 0 0 5px 0; color: #111; }
                .meta { margin-bottom: 20px; font-size: 14px; color: #555; }
                table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 13px; }
                th, td { border: 1px solid #ddd; padding: 10px 12px; }
                th { background: #f4f4f4; text-align: left; }
                .text-end { text-align: right; }
                .text-center { text-align: center; }
                .total-row { font-weight: bold; background: #fff5f5; font-size: 14px; }
                .footer { margin-top: 40px; display: flex; justify-content: space-between; font-size: 13px; }
                .sign-box { text-align: center; width: 200px; }
            </style>
        </head>
        <body>
            <h3>RINCIAN PENGADAAN / BELANJA STOK</h3>
            <div class="meta">
                <div><strong>Supplier:</strong> ${sup}</div>
                <div><strong>${nota}</strong> | <strong>Tanggal:</strong> ${tgl} | <strong>Status:</strong> ${status}</div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Nama Produk</th>
                        <th class="text-center" style="width: 80px;">Qty</th>
                        <th class="text-end" style="width: 140px;">Harga Beli</th>
                        <th class="text-end" style="width: 160px;">Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${items}
                </tbody>
                <tfoot>
                    <tr class="total-row">
                        <td colspan="3" class="text-end">Total Pengadaan:</td>
                        <td class="text-end">${total}</td>
                    </tr>
                </tfoot>
            </table>
            <div class="footer">
                <div class="sign-box">
                    <p>Diterima Oleh,</p>
                    <br/><br/><br/>
                    <p>( ................................ )</p>
                </div>
                <div class="sign-box">
                    <p>Pengurus / Kasir,</p>
                    <br/><br/><br/>
                    <p>( ................................ )</p>
                </div>
            </div>
            <script>
                window.onload = function() { window.print(); }
            <\/script>
        </body>
        </html>
    `);
    printWin.document.close();
};

window.voidBelanja = async (id) => {
    const role = (sessionStorage.getItem('kkmp_role') || '').toLowerCase();
    if (role !== 'admin') return alert("ÃƒÂ°Ã…Â¸Ã¢â‚¬ÂÃ¢â‚¬â„¢ Akses Ditolak: Hanya Admin yang dapat melakukan Void Belanja.");

    if (confirm("Lanjutkan pembatalan permanen nota belanja ini?\nStok produk akan dikurangi kembali.")) {
        try {
            const res = await window.apiPost(`belanja.php?action=void&id=${id}`, {});
            if (res && res.status === 'success') {
                await window.renderBelanja();
                alert("Nota Belanja Berhasil Dibatalkan!");
            } else {
                alert((res && res.message) || "Gagal void belanja");
            }
        } catch(e) {
            console.error(e);
        }
    }
};

// ============================================================
// 9. LABA RUGI
// ============================================================
const NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
window.lastLabaRugiData = null;

window.renderLabaRugi = async () => {
    const month = document.getElementById('pnl-month')?.value || "ALL";
    const year = document.getElementById('pnl-year')?.value || new Date().getFullYear();
    const isFullYear = (month === 'ALL' || month === '');

    const periodEl = document.getElementById('pnl-header-period');
    if (periodEl) periodEl.innerText = 'Periode: ' + (isFullYear ? `1 Januari - 31 Desember ${year} (Satu Tahun Penuh)` : `${NAMA_BULAN[parseInt(month, 10) - 1]} ${year}`);

    try {
        const res = await window.apiGet(`laporan.php?type=laba_rugi&month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`);
        if (!(res && res.status === 'success' && res.data)) {
            if (res && res.message) alert('Gagal memuat Laba Rugi: ' + res.message);
            return;
        }
        const data = res.data;
        window.lastLabaRugiData = { ...data, monthLabel: isFullYear ? `Tahun ${year}` : `${NAMA_BULAN[parseInt(month, 10) - 1]} ${year}` };

        const rev = parseFloat(data.omzet || 0);
        const hpp = parseFloat(data.hpp || 0);
        const gross = parseFloat(data.laba_kotor ?? (rev - hpp));
        const exp = parseFloat(data.total_beban || 0);
        const net = parseFloat(data.laba_bersih ?? (gross - exp));

        const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = formatRp(val); };
        setEl('pnl-revenue', rev);
        setEl('pnl-total-revenue', rev);
        setEl('pnl-hpp', hpp);
        setEl('pnl-gross-profit', gross);
        setEl('pnl-total-expenses', exp);

        // Rincian beban per kategori
        const expList = document.getElementById('pnl-expenses-list');
        if (expList) {
            const det = Array.isArray(data.beban_detail) ? data.beban_detail : [];
            expList.innerHTML = det.length === 0
                ? '<div class="text-muted small fst-italic">Tidak ada beban tercatat</div>'
                : det.map(b => `
                    <div class="d-flex justify-content-between mb-2">
                        <span>${b.kategori || 'Lainnya'}</span>
                        <span class="text-danger">${formatRp(b.total)}</span>
                    </div>`).join('');
        }

        const netProfitEl = document.getElementById('pnl-net-profit');
        if (netProfitEl) {
            netProfitEl.innerText = formatRp(net);
            netProfitEl.className = net >= 0 ? "fw-bold mb-0 text-white" : "fw-bold mb-0 text-warning";
        }
        const netCard = netProfitEl?.closest('.card');
        if (netCard) {
            netCard.classList.toggle('bg-primary', net >= 0);
            netCard.classList.toggle('bg-danger', net < 0);
        }

        // Rincian per bulan (tampilan satu tahun penuh)
        const breakdown = document.getElementById('pnl-monthly-breakdown');
        if (breakdown) {
            const monthly = Array.isArray(data.monthly) ? data.monthly : [];
            if (isFullYear && monthly.length) {
                breakdown.classList.remove('d-none');
                breakdown.innerHTML = `
                    <div class="mt-5">
                        <h6 class="fw-bold text-dark mb-3 small text-uppercase" style="letter-spacing:1px;">
                            <i class="fas fa-calendar-alt text-primary me-2"></i>Rincian Per Bulan - ${year}
                        </h6>
                        <div class="table-responsive">
                            <table class="table table-sm table-hover align-middle small border mb-0">
                                <thead class="bg-light">
                                    <tr>
                                        <th class="ps-3">Bulan</th>
                                        <th class="text-end">Omzet</th>
                                        <th class="text-end">HPP</th>
                                        <th class="text-end">Laba Kotor</th>
                                        <th class="text-end">Beban</th>
                                        <th class="text-end pe-3">Laba Bersih</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${monthly.map(m => `
                                        <tr>
                                            <td class="ps-3 fw-bold">${NAMA_BULAN[m.bulan - 1]}</td>
                                            <td class="text-end">${formatRp(m.omzet)}</td>
                                            <td class="text-end text-muted">${formatRp(m.hpp)}</td>
                                            <td class="text-end text-primary">${formatRp(m.laba_kotor)}</td>
                                            <td class="text-end text-danger">${formatRp(m.beban)}</td>
                                            <td class="text-end fw-bold pe-3 ${m.laba_bersih < 0 ? 'text-danger' : 'text-success'}">${formatRp(m.laba_bersih)}</td>
                                        </tr>`).join('')}
                                </tbody>
                                <tfoot class="bg-light fw-bold">
                                    <tr>
                                        <td class="ps-3">TOTAL</td>
                                        <td class="text-end">${formatRp(rev)}</td>
                                        <td class="text-end">${formatRp(hpp)}</td>
                                        <td class="text-end text-primary">${formatRp(gross)}</td>
                                        <td class="text-end text-danger">${formatRp(exp)}</td>
                                        <td class="text-end pe-3 ${net < 0 ? 'text-danger' : 'text-success'}">${formatRp(net)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>`;
            } else {
                breakdown.classList.add('d-none');
                breakdown.innerHTML = '';
            }
        }

        // Top Margin Products
        const topProdBody = document.getElementById('pnl-top-products-body');
        if (topProdBody) {
            const top = Array.isArray(data.top10_margin) ? data.top10_margin : [];
            topProdBody.innerHTML = top.length === 0
                ? '<tr><td colspan="5" class="text-center py-3 text-muted">Belum ada data penjualan pada periode ini.</td></tr>'
                : top.map(p => `
                    <tr>
                        <td class="ps-3 fw-bold">${p.nama_produk || p.nama || '-'}</td>
                        <td class="text-end text-muted">${formatRp(p.harga_beli)}</td>
                        <td class="text-end">${formatRp(p.harga_jual)}</td>
                        <td class="text-center">${parseInt(p.qty) || 0}</td>
                        <td class="text-end fw-bold text-success pe-3">${formatRp(p.margin)}</td>
                    </tr>`).join('');
        }
    } catch(e) {
        console.error(e);
    }
};



window.exportLabaRugiPDF = async () => {
    const d = window.lastLabaRugiData;
    if (!d) return alert("Tampilkan laporan terlebih dahulu.");
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");

    let settings = {};
    try {
        const s = await window.apiGet('settings.php');
        if (s && s.status === 'success' && s.data) settings = s.data;
    } catch (e) {}

    const doc = new jsPDF();
    const pw = doc.internal.pageSize.getWidth();
    doc.setFontSize(15); doc.setFont(undefined, 'bold');
    doc.text((settings.nama_koperasi || settings.name || 'KKMP CILILITAN').toUpperCase(), pw / 2, 15, { align: 'center' });
    doc.setFontSize(12);
    doc.text('LAPORAN LABA RUGI', pw / 2, 22, { align: 'center' });
    doc.setFontSize(10); doc.setFont(undefined, 'normal');
    doc.text(`Periode: ${d.monthLabel}`, pw / 2, 28, { align: 'center' });

    const body = [
        [{ content: 'A. PENDAPATAN', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } }],
        ['Penjualan Bersih (Omzet)', formatRp(d.omzet)],
        [{ content: 'B. HARGA POKOK PENJUALAN', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } }],
        ['Beban Pokok Penjualan', formatRp(d.hpp)],
        [{ content: 'LABA KOTOR', styles: { fontStyle: 'bold' } }, { content: formatRp(d.laba_kotor), styles: { fontStyle: 'bold' } }],
        [{ content: 'C. BEBAN OPERASIONAL', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } }],
        ...((d.beban_detail || []).map(b => [b.kategori || 'Lainnya', formatRp(b.total)])),
        [{ content: 'TOTAL BEBAN', styles: { fontStyle: 'bold' } }, { content: formatRp(d.total_beban), styles: { fontStyle: 'bold' } }],
        [{ content: 'LABA / RUGI BERSIH', styles: { fontStyle: 'bold', fillColor: [220, 235, 255] } }, { content: formatRp(d.laba_bersih), styles: { fontStyle: 'bold', fillColor: [220, 235, 255] } }]
    ];
    doc.autoTable({ body, startY: 34, theme: 'grid', columnStyles: { 1: { halign: 'right' } }, styles: { fontSize: 9 } });

    if (Array.isArray(d.monthly) && d.monthly.length) {
        doc.autoTable({
            head: [['Bulan', 'Omzet', 'HPP', 'Laba Kotor', 'Beban', 'Laba Bersih']],
            body: d.monthly.map(m => [NAMA_BULAN[m.bulan - 1], formatRp(m.omzet), formatRp(m.hpp), formatRp(m.laba_kotor), formatRp(m.beban), formatRp(m.laba_bersih)]),
            startY: doc.lastAutoTable.finalY + 8,
            theme: 'striped',
            headStyles: { fillColor: [13, 110, 253] },
            columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
            styles: { fontSize: 8 }
        });
    }

    doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, doc.lastAutoTable.finalY + 10);
    doc.save(`Laba_Rugi_${d.monthLabel.replace(/\s+/g, '_')}.pdf`);
};

window.exportLabaRugiExcel = () => {
    const d = window.lastLabaRugiData;
    if (!d) return alert("Tampilkan laporan Laba Rugi terlebih dahulu.");
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");

    const rows = [
        { "Kategori / Pos": "A. PENDAPATAN", "Nominal (Rp)": "" },
        { "Kategori / Pos": "Penjualan Bersih (Omzet)", "Nominal (Rp)": parseFloat(d.omzet || 0) },
        { "Kategori / Pos": "B. HARGA POKOK PENJUALAN (HPP)", "Nominal (Rp)": "" },
        { "Kategori / Pos": "Beban Pokok Penjualan (Modal Barang)", "Nominal (Rp)": parseFloat(d.hpp || 0) },
        { "Kategori / Pos": "LABA KOTOR (GROSS PROFIT)", "Nominal (Rp)": parseFloat(d.laba_kotor || 0) },
        { "Kategori / Pos": "C. BEBAN OPERASIONAL", "Nominal (Rp)": "" },
        ...((d.beban_detail || []).map(b => ({ "Kategori / Pos": ` - ${b.kategori || 'Lainnya'}`, "Nominal (Rp)": parseFloat(b.total || 0) }))),
        { "Kategori / Pos": "TOTAL BEBAN OPERASIONAL", "Nominal (Rp)": parseFloat(d.total_beban || 0) },
        { "Kategori / Pos": "LABA / RUGI BERSIH (NET PROFIT)", "Nominal (Rp)": parseFloat(d.laba_bersih || 0) }
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Laba Rugi");

    if (Array.isArray(d.monthly) && d.monthly.length) {
        const wsMonth = XLSX.utils.json_to_sheet(d.monthly.map(m => ({
            "Bulan": NAMA_BULAN[m.bulan - 1],
            "Omzet (Rp)": parseFloat(m.omzet || 0),
            "HPP (Rp)": parseFloat(m.hpp || 0),
            "Laba Kotor (Rp)": parseFloat(m.laba_kotor || 0),
            "Beban (Rp)": parseFloat(m.beban || 0),
            "Laba Bersih (Rp)": parseFloat(m.laba_bersih || 0)
        })));
        XLSX.utils.book_append_sheet(wb, wsMonth, "Rincian Bulanan");
    }

    XLSX.writeFile(wb, `Laba_Rugi_${d.monthLabel.replace(/\s+/g, '_')}.xlsx`);
};

// ============================================================
// 9B. LAPORAN ARUS KAS KOPERASI (CASH FLOW STATEMENT)
// ============================================================
window.lastArusKasData = null;

window.renderArusKas = async () => {
    const month = document.getElementById('cf-month')?.value || 'ALL';
    const year = String(document.getElementById('cf-year')?.value || new Date().getFullYear());
    const isFullYear = (month === 'ALL');
    const isCumulative = (month === 'CUMULATIVE');

    const periodLabel = isCumulative
        ? `Semua Tahun s/d ${year} (Kumulatif)`
        : (isFullYear ? `1 Januari - 31 Desember ${year} (Satu Tahun Penuh)` : `${NAMA_BULAN[parseInt(month, 10) - 1]} ${year}`);

    const periodEl = document.getElementById('cf-header-period');
    if (periodEl) periodEl.innerText = `Periode: ${periodLabel}`;

    const matchDate = (dtStr) => {
        if (!dtStr) return false;
        const s = String(dtStr).trim();
        if (isCumulative) {
            const y = parseInt(s.substring(0, 4), 10);
            return !isNaN(y) && y <= parseInt(year, 10);
        }
        if (isFullYear) return s.startsWith(`${year}-`);
        return s.startsWith(`${year}-${month}`);
    };

    try {
        const savYearParam = isCumulative ? 'all' : year;
        const [trxRes, purRes, expRes, savRes, savMonthRes, neracaRes, settingsRes] = await Promise.all([
            window.apiGet('laporan.php?type=transaksi').catch(() => null),
            window.apiGet('laporan.php?type=purchases').catch(() => null),
            window.apiGet(isCumulative ? 'pengeluaran.php' : `pengeluaran.php?year=${year}`).catch(() => null),
            window.apiGet(`laporan.php?type=rekap_simpanan&year=${savYearParam}`).catch(() => null),
            window.apiGet(`laporan.php?type=rekap_simpanan_tahunan&year=${year}`).catch(() => null),
            window.apiGet(`neraca.php?year=${year}`).catch(() => null),
            window.apiGet('settings.php').catch(() => null)
        ]);

        const allTrx = (trxRes && trxRes.status === 'success' && Array.isArray(trxRes.data)) ? trxRes.data : [];
        const allPur = (purRes && purRes.status === 'success' && Array.isArray(purRes.data)) ? purRes.data : [];
        const rawExp = (expRes && expRes.status === 'success') ? (Array.isArray(expRes.data) ? expRes.data : (expRes.data?.data || [])) : [];
        const allSav = (savRes && savRes.status === 'success' && Array.isArray(savRes.data)) ? savRes.data : [];
        const savMonthlyMembers = (savMonthRes && savMonthRes.status === 'success' && Array.isArray(savMonthRes.data)) ? savMonthRes.data : [];
        const neracaData = (neracaRes && neracaRes.status === 'success' && neracaRes.data) ? neracaRes.data : null;
        const settings = (settingsRes && settingsRes.status === 'success' && settingsRes.data) ? settingsRes.data : {};

        const headerNameEl = document.getElementById('cf-header-name');
        if (headerNameEl) headerNameEl.innerText = (settings.nama_koperasi || settings.name || 'KKMP CILILITAN').toUpperCase();

        // A.1 Kas Masuk Operasional (Penjualan Tunai & Non-Tunai)
        let inTunai = 0, inNonTunai = 0;
        allTrx.filter(t => matchDate(t.tanggal)).forEach(t => {
            const nom = parseFloat(t.total) || 0;
            const m = (t.metode || 'Tunai').toLowerCase();
            if (m === 'tunai') inTunai += nom;
            else inNonTunai += nom;
        });
        const totalInOp = inTunai + inNonTunai;

        // A.2 Kas Keluar Operasional (Belanja Stok Nota Lunas, Pelunasan Hutang, Beban Operasional)
        let outBelanja = 0, notaLunasCount = 0;
        allPur.filter(p => matchDate(p.tanggal) && (p.status || 'Lunas') === 'Lunas').forEach(p => {
            outBelanja += (parseFloat(p.total) || 0);
            notaLunasCount++;
        });

        let outHutang = 0;
        let outInvestasi = 0;
        let outPendanaan = 0;
        const bebanByCat = {};
        let totalBebanOp = 0;

        rawExp.filter(b => matchDate(b.tanggal)).forEach(b => {
            const kat = (b.kategori || 'Operasional').trim();
            const nom = parseFloat(b.nominal) || 0;
            if (kat === 'Belanja Barang') {
                return;
            } else if (kat === 'Pelunasan Hutang') {
                outHutang += nom;
            } else if (kat === 'Investasi' || kat === 'Peralatan' || kat === 'Inventaris') {
                outInvestasi += nom;
            } else if (kat === 'SHU' || kat === 'Penarikan Simpanan') {
                outPendanaan += nom;
            } else {
                bebanByCat[kat] = (bebanByCat[kat] || 0) + nom;
                totalBebanOp += nom;
            }
        });

        const totalOutOp = outBelanja + outHutang + totalBebanOp;
        const netOperasional = totalInOp - totalOutOp;

        // B. Arus Kas Investasi
        const netInvestasi = -outInvestasi;

        // C. Arus Kas Pendanaan (Simpanan Anggota)
        let inPokok = 0, inWajib = 0, inSukarela = 0;
        allSav.forEach(s => {
            inPokok += parseFloat(s.simpanan_pokok || s.pokok || 0);
            inWajib += parseFloat(s.simpanan_wajib || s.wajib || 0);
            inSukarela += parseFloat(s.simpanan_sukarela || s.sukarela || 0);
        });
        const totalInPendanaan = inPokok + inWajib + inSukarela;
        const netPendanaan = totalInPendanaan - outPendanaan;

        // Total Net Cash Flow
        const netTotal = netOperasional + netInvestasi + netPendanaan;
        const totalAllIn = totalInOp + totalInPendanaan;
        const totalAllOut = totalOutOp + outInvestasi + outPendanaan;

        const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
        const fmtSigned = (val) => val < 0 ? `(${formatRp(Math.abs(val))})` : formatRp(val);

        // 4 Executive Summary Cards
        setTxt('cf-card-operasional', fmtSigned(netOperasional));
        setTxt('cf-card-investasi', fmtSigned(netInvestasi));
        setTxt('cf-card-pendanaan', fmtSigned(netPendanaan));
        setTxt('cf-card-net', fmtSigned(netTotal));

        const cardOp = document.getElementById('cf-card-operasional');
        if (cardOp) cardOp.className = `fs-5 fw-bold ${netOperasional >= 0 ? 'text-success' : 'text-danger'}`;
        const cardNet = document.getElementById('cf-card-net');
        if (cardNet) cardNet.className = `fs-5 fw-bold ${netTotal >= 0 ? 'text-success' : 'text-danger'}`;

        // Final Card
        setTxt('cf-net-total', fmtSigned(netTotal));
        const finalSubtitle = document.getElementById('cf-net-subtitle');
        if (finalSubtitle) {
            finalSubtitle.innerText = `Total Kas Masuk ${formatRp(totalAllIn)} dikurangi Total Kas Keluar ${formatRp(totalAllOut)}`;
        }

        // Render Beban Entries
        const formatBebanLabel = (kat) => {
            const clean = String(kat || 'Lainnya').trim();
            if (/^operasional$/i.test(clean)) return 'Beban Operasional Umum';
            if (/^beban/i.test(clean)) return clean;
            return 'Beban Operasional - ' + clean;
        };
        const bebanEntries = Object.entries(bebanByCat).sort((a, b) => b[1] - a[1]);

        // TABEL UTAMA ARUS KAS (LAMPIRAN 1 - 5 KOLOM SESUAI LAMPIRAN 2)
        const cfTableBody = document.getElementById('cf-table-body');
        if (cfTableBody) {
            let bebanRowsHtml = bebanEntries.length === 0
                ? '<tr><td class="ps-3 text-center text-muted">1.5</td><td class="ps-4 text-muted fst-italic">Beban Operasional Lainnya</td><td></td><td class="text-end pe-3 text-muted">-</td><td></td></tr>'
                : bebanEntries.map((b, idx) => `
                    <tr>
                        <td class="ps-3 text-center text-muted">1.5.${idx + 1}</td>
                        <td class="ps-4 text-dark">${formatBebanLabel(b[0])}</td>
                        <td class="text-end pe-3 text-muted">-</td>
                        <td class="text-end pe-3 text-danger fw-semibold">${formatRp(b[1])}</td>
                        <td></td>
                    </tr>
                `).join('');

            const spacerHtml = `<tr style="height: 14px; background: #ffffff; border-left: hidden; border-right: hidden;"><td colspan="5" class="p-0 border-0 bg-white"></td></tr>`;

            cfTableBody.innerHTML = `
                <!-- A. OPERASIONAL -->
                <tr class="fw-bold" style="background-color: #e6f8f5; color: #0f766e;">
                    <td class="ps-3 text-center py-2">A</td>
                    <td colspan="4" class="py-2"><i class="fas fa-store text-success me-2"></i>A. ARUS KAS DARI AKTIVITAS OPERASIONAL</td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">1.1</td>
                    <td class="ps-4">Penerimaan Penjualan Kasir - Tunai (Cash)</td>
                    <td class="text-end pe-3 text-success fw-semibold">${formatRp(inTunai)}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">1.2</td>
                    <td class="ps-4">Penerimaan Penjualan Kasir - Non-Tunai (QRIS / Transfer)</td>
                    <td class="text-end pe-3 text-success fw-semibold">${formatRp(inNonTunai)}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr class="fw-bold" style="background-color: #f8fafc;">
                    <td></td>
                    <td class="ps-4 text-dark">Subtotal Penerimaan Kas Operasional</td>
                    <td class="text-end pe-3 text-success">${formatRp(totalInOp)}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">1.3</td>
                    <td class="ps-4">Pembayaran Belanja Stok ke Supplier (${notaLunasCount} Nota Lunas)</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td class="text-end pe-3 text-danger fw-semibold">${formatRp(outBelanja)}</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">1.4</td>
                    <td class="ps-4">Pelunasan Hutang Dagang Supplier</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td class="text-end pe-3 ${outHutang > 0 ? 'text-danger fw-semibold' : 'text-muted'}">${outHutang > 0 ? formatRp(outHutang) : '-'}</td>
                    <td></td>
                </tr>
                ${bebanRowsHtml}
                <tr class="fw-bold" style="background-color: #f8fafc;">
                    <td></td>
                    <td class="ps-4 text-dark">Subtotal Pengeluaran Kas Operasional</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td class="text-end pe-3 text-danger">${formatRp(totalOutOp)}</td>
                    <td></td>
                </tr>
                <tr class="fw-bold bg-light border-bottom border-2">
                    <td></td>
                    <td colspan="3" class="text-dark py-2">ARUS KAS BERSIH DARI AKTIVITAS OPERASIONAL (A)</td>
                    <td class="text-end pe-3 py-2 ${netOperasional >= 0 ? 'text-success' : 'text-danger'}">${fmtSigned(netOperasional)}</td>
                </tr>

                ${spacerHtml}

                <!-- B. INVESTASI -->
                <tr class="fw-bold" style="background-color: #e6f8f5; color: #0f766e;">
                    <td class="ps-3 text-center py-2">B</td>
                    <td colspan="4" class="py-2"><i class="fas fa-boxes-stacked text-warning me-2"></i>B. ARUS KAS DARI AKTIVITAS INVESTASI</td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">2.1</td>
                    <td class="ps-4">Pembelian Inventaris & Peralatan Toko</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td class="text-end pe-3 ${outInvestasi > 0 ? 'text-danger fw-semibold' : 'text-muted'}">${outInvestasi > 0 ? formatRp(outInvestasi) : '-'}</td>
                    <td></td>
                </tr>
                <tr class="fw-bold bg-light border-bottom border-2">
                    <td></td>
                    <td colspan="3" class="text-dark py-2">ARUS KAS BERSIH DARI AKTIVITAS INVESTASI (B)</td>
                    <td class="text-end pe-3 py-2 ${netInvestasi >= 0 ? 'text-success' : 'text-danger'}">${fmtSigned(netInvestasi)}</td>
                </tr>

                ${spacerHtml}

                <!-- C. PENDANAAN -->
                <tr class="fw-bold" style="background-color: #e6f8f5; color: #0f766e;">
                    <td class="ps-3 text-center py-2">C</td>
                    <td colspan="4" class="py-2"><i class="fas fa-piggy-bank text-primary me-2"></i>C. ARUS KAS DARI AKTIVITAS PENDANAAN (PERMODALAN)</td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">3.1</td>
                    <td class="ps-4">Setoran Simpanan Pokok Anggota (+)</td>
                    <td class="text-end pe-3 text-primary fw-semibold">${formatRp(inPokok)}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">3.2</td>
                    <td class="ps-4">Setoran Simpanan Wajib Anggota (+)</td>
                    <td class="text-end pe-3 text-primary fw-semibold">${formatRp(inWajib)}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">3.3</td>
                    <td class="ps-4">Setoran Simpanan Sukarela Anggota (+)</td>
                    <td class="text-end pe-3 text-primary fw-semibold">${inSukarela > 0 ? formatRp(inSukarela) : '-'}</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td></td>
                </tr>
                <tr>
                    <td class="ps-3 text-center text-muted">3.4</td>
                    <td class="ps-4">Pembagian SHU / Penarikan Simpanan (-)</td>
                    <td class="text-end pe-3 text-muted">-</td>
                    <td class="text-end pe-3 ${outPendanaan > 0 ? 'text-danger fw-semibold' : 'text-muted'}">${outPendanaan > 0 ? formatRp(outPendanaan) : '-'}</td>
                    <td></td>
                </tr>
                <tr class="fw-bold bg-light border-bottom border-2">
                    <td></td>
                    <td colspan="3" class="text-dark py-2">ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN (C)</td>
                    <td class="text-end pe-3 py-2 text-primary">${fmtSigned(netPendanaan)}</td>
                </tr>

                ${spacerHtml}
            `;

            setTxt('cf-tfoot-in', formatRp(totalAllIn));
            setTxt('cf-tfoot-out', `(${formatRp(totalAllOut)})`);
            setTxt('cf-tfoot-net', fmtSigned(netTotal));
            const tfNet = document.getElementById('cf-tfoot-net');
            if (tfNet) tfNet.className = `text-end pe-3 py-3 fs-6 fw-bold ${netTotal >= 0 ? 'text-success' : 'text-danger'}`;
        }

        // Neraca Reconciliation
        if (neracaData) {
            setTxt('cf-neraca-simpanan', formatRp(neracaData.pasiva?.simpanan_anggota || 0));
            setTxt('cf-neraca-laba', formatRp(neracaData.pasiva?.laba_bersih || 0));
            setTxt('cf-neraca-hutang', formatRp(neracaData.pasiva?.hutang_dagang || 0));
            setTxt('cf-neraca-persediaan', `(${formatRp(neracaData.aktiva?.persediaan || 0)})`);
            setTxt('cf-neraca-kas', formatRp(neracaData.aktiva?.kas || 0));
        }

        // Monthly Breakdown Rows
        let monthlyRows = [];
        if (isFullYear || isCumulative) {
            const monthlySales = Array(12).fill(0);
            allTrx.filter(t => t.tanggal && t.tanggal.startsWith(`${year}-`)).forEach(t => {
                const mIdx = parseInt(t.tanggal.substring(5, 7), 10) - 1;
                if (mIdx >= 0 && mIdx < 12) monthlySales[mIdx] += (parseFloat(t.total) || 0);
            });

            const monthlyPur = Array(12).fill(0);
            allPur.filter(p => p.tanggal && p.tanggal.startsWith(`${year}-`) && (p.status || 'Lunas') === 'Lunas').forEach(p => {
                const mIdx = parseInt(p.tanggal.substring(5, 7), 10) - 1;
                if (mIdx >= 0 && mIdx < 12) monthlyPur[mIdx] += (parseFloat(p.total) || 0);
            });

            const monthlyExp = Array(12).fill(0);
            rawExp.filter(b => b.tanggal && b.tanggal.startsWith(`${year}-`)).forEach(b => {
                const kat = (b.kategori || '').trim();
                if (kat !== 'Belanja Barang') {
                    const mIdx = parseInt(b.tanggal.substring(5, 7), 10) - 1;
                    if (mIdx >= 0 && mIdx < 12) monthlyExp[mIdx] += (parseFloat(b.nominal) || 0);
                }
            });

            const monthlySav = Array(12).fill(0);
            savMonthlyMembers.forEach(mem => {
                if (Array.isArray(mem.bulanan)) {
                    mem.bulanan.forEach(b => {
                        const mIdx = parseInt(b.bulan, 10) - 1;
                        if (mIdx >= 0 && mIdx < 12) {
                            monthlySav[mIdx] += (parseFloat(b.pokok) || 0) + (parseFloat(b.wajib) || 0) + (parseFloat(b.sukarela) || 0);
                        }
                    });
                }
            });

            monthlyRows = NAMA_BULAN.map((nama, idx) => {
                const s = monthlySales[idx];
                const sav = monthlySav[idx];
                const p = monthlyPur[idx];
                const e = monthlyExp[idx];
                return {
                    no: idx + 1,
                    bulan: nama,
                    inSales: s,
                    inSav: sav,
                    outPur: p,
                    outExp: e,
                    net: (s + sav) - (p + e)
                };
            });

            const monthlyWrap = document.getElementById('cf-monthly-breakdown');
            if (monthlyWrap) {
                let totSales = 0, totSav = 0, totPur = 0, totExp = 0, totNet = 0;
                monthlyRows.forEach(r => {
                    totSales += r.inSales;
                    totSav += r.inSav;
                    totPur += r.outPur;
                    totExp += r.outExp;
                    totNet += r.net;
                });

                monthlyWrap.classList.remove('d-none');
                monthlyWrap.innerHTML = `
                    <div class="card border shadow-sm rounded-4 overflow-hidden">
                        <div class="card-header bg-light py-3 border-bottom d-flex justify-content-between align-items-center">
                            <h6 class="mb-0 fw-bold text-dark small text-uppercase" style="letter-spacing: 0.5px;">
                                <i class="fas fa-calendar-alt text-primary me-2"></i>Rincian Arus Kas Bulanan (Tahun ${year})
                            </h6>
                            <span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25">Lampiran 2</span>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-sm table-hover align-middle small mb-0">
                                <thead class="bg-light text-uppercase fw-bold text-muted border-bottom" style="font-size: 0.75rem; letter-spacing: 0.5px;">
                                    <tr>
                                        <th class="ps-3 py-3" style="width: 50px;">No</th>
                                        <th class="py-3">Bulan</th>
                                        <th class="text-end py-3 text-success">Kas Masuk Penjualan</th>
                                        <th class="text-end py-3 text-primary">Kas Masuk Simpanan</th>
                                        <th class="text-end py-3 text-danger">Belanja Stok Lunas</th>
                                        <th class="text-end py-3 text-danger">Beban Operasional</th>
                                        <th class="text-end pe-3 py-3 text-dark">Arus Kas Bersih</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${monthlyRows.map(r => `
                                        <tr>
                                            <td class="ps-3 text-muted">${r.no}</td>
                                            <td class="fw-bold">${r.bulan}</td>
                                            <td class="text-end text-success">${formatRp(r.inSales)}</td>
                                            <td class="text-end text-primary">${formatRp(r.inSav)}</td>
                                            <td class="text-end text-danger">${formatRp(r.outPur)}</td>
                                            <td class="text-end text-danger">${formatRp(r.outExp)}</td>
                                            <td class="text-end pe-3 fw-bold ${r.net >= 0 ? 'text-success' : 'text-danger'}">${fmtSigned(r.net)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                                <tfoot class="bg-light fw-bold border-top" style="font-size: 0.85rem;">
                                    <tr style="background-color: #f0fdfa;">
                                        <td class="ps-3 py-3" colspan="2">TOTAL SATU TAHUN</td>
                                        <td class="text-end py-3 text-success">${formatRp(totSales)}</td>
                                        <td class="text-end py-3 text-primary">${formatRp(totSav)}</td>
                                        <td class="text-end py-3 text-danger">(${formatRp(totPur)})</td>
                                        <td class="text-end py-3 text-danger">(${formatRp(totExp)})</td>
                                        <td class="text-end pe-3 py-3 fs-6 ${totNet >= 0 ? 'text-success' : 'text-danger'}">${fmtSigned(totNet)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>`;
            }
        } else {
            const monthlyWrap = document.getElementById('cf-monthly-breakdown');
            if (monthlyWrap) {
                monthlyWrap.classList.add('d-none');
                monthlyWrap.innerHTML = '';
            }
        }

        // Save data for Excel & PDF Export
        window.lastArusKasData = {
            year,
            month,
            periodLabel,
            inTunai,
            inNonTunai,
            totalInOp,
            outBelanja,
            notaLunasCount,
            outHutang,
            outInvestasi,
            outPendanaan,
            bebanEntries,
            totalBebanOp,
            totalOutOp,
            netOperasional,
            netInvestasi,
            inPokok,
            inWajib,
            inSukarela,
            totalInPendanaan,
            netPendanaan,
            netTotal,
            totalAllIn,
            totalAllOut,
            neracaData,
            monthlyRows,
            settings
        };
    } catch (e) {
        console.error("Error renderArusKas:", e);
        alert("Gagal memuat data Arus Kas: " + (e.message || e));
    }
};

window.exportArusKasExcel = () => {
    const d = window.lastArusKasData;
    if (!d) return alert("Tampilkan Laporan Arus Kas terlebih dahulu.");
    if (typeof XLSX === 'undefined') return alert("Library Excel belum siap.");

    const simp = d.neracaData ? parseFloat(d.neracaData.pasiva?.simpanan_anggota || 0) : 0;
    const laba = d.neracaData ? parseFloat(d.neracaData.pasiva?.laba_bersih || 0) : 0;
    const hutang = d.neracaData ? parseFloat(d.neracaData.pasiva?.hutang_dagang || 0) : 0;
    const persediaan = d.neracaData ? parseFloat(d.neracaData.aktiva?.persediaan || 0) : 0;
    const kasNeraca = d.neracaData ? parseFloat(d.neracaData.aktiva?.kas || 0) : 0;

    // LAMPIRAN 1: 5 KOLOM (NO, URAIAN, KAS MASUK, KAS KELUAR, ARUS KAS BERSIH) SESUAI LAMPIRAN 2
    const aoa1 = [
        ["KOPERASI KELURAHAN MERAH PUTIH (KKMP) CILILITAN", "", "", "", ""],
        ["LAPORAN ARUS KAS (STATEMENT OF CASH FLOWS)", "", "", "", ""],
        ["Periode: " + d.periodLabel, "", "", "", ""],
        ["", "", "", "", ""],
        ["NO", "URAIAN / KOMPONEN ARUS KAS", "KAS MASUK (+)", "KAS KELUAR (-)", "ARUS KAS BERSIH"],
        ["A", "ARUS KAS DARI AKTIVITAS OPERASIONAL", "", "", ""],
        ["1", "Penerimaan Penjualan Kasir - Tunai (Cash)", d.inTunai, "", ""],
        ["2", "Penerimaan Penjualan Kasir - Non-Tunai (QRIS / Transfer)", d.inNonTunai, "", ""],
        ["", "Subtotal Penerimaan Kas Operasional", d.totalInOp, "", ""],
        ["3", "Pembayaran Belanja Stok Barang ke Supplier (" + d.notaLunasCount + " Nota Lunas)", "", d.outBelanja, ""],
        ["4", "Pelunasan Hutang Dagang Supplier", "", d.outHutang > 0 ? d.outHutang : "", ""]
    ];

    (d.bebanEntries || []).forEach(([k, v], idx) => {
        aoa1.push(["", "  - Beban " + k, "", v, ""]);
    });

    aoa1.push(["", "Subtotal Pengeluaran Kas Operasional", "", d.totalOutOp, ""]);
    aoa1.push(["", "ARUS KAS BERSIH DARI AKTIVITAS OPERASIONAL (A)", "", "", d.netOperasional]);
    aoa1.push(["", "", "", "", ""]);
    aoa1.push(["B", "ARUS KAS DARI AKTIVITAS INVESTASI", "", "", ""]);
    aoa1.push(["1", "Pembelian Inventaris & Peralatan Toko", "", d.outInvestasi > 0 ? d.outInvestasi : "", ""]);
    aoa1.push(["", "ARUS KAS BERSIH DARI AKTIVITAS INVESTASI (B)", "", "", d.netInvestasi]);
    aoa1.push(["", "", "", "", ""]);
    aoa1.push(["C", "ARUS KAS DARI AKTIVITAS PENDANAAN (PERMODALAN)", "", "", ""]);
    aoa1.push(["1", "Setoran Simpanan Pokok Anggota (+)", d.inPokok, "", ""]);
    aoa1.push(["2", "Setoran Simpanan Wajib Anggota (+)", d.inWajib, "", ""]);
    aoa1.push(["3", "Setoran Simpanan Sukarela Anggota (+)", d.inSukarela > 0 ? d.inSukarela : "", "", ""]);
    aoa1.push(["4", "Pembagian SHU / Penarikan Simpanan (-)", "", d.outPendanaan > 0 ? d.outPendanaan : "", ""]);
    aoa1.push(["", "ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN (C)", "", "", d.netPendanaan]);
    aoa1.push(["", "", "", "", ""]);
    aoa1.push(["", "KENAIKAN / (PENURUNAN) KAS BERSIH (A + B + C)", "", "", d.netTotal]);

    if (d.neracaData) {
        aoa1.push(["", "", "", "", ""]);
        aoa1.push(["", "REKONSILIASI SALDO KAS NERACA (METODE TIDAK LANGSUNG)", "", "", ""]);
        aoa1.push(["1", "Total Modal Simpanan Anggota (Kumulatif)", simp, "", ""]);
        aoa1.push(["2", "Ditambah: Laba Bersih Tahun Buku (SHU)", laba, "", ""]);
        aoa1.push(["3", "Ditambah: Hutang Dagang Supplier", hutang > 0 ? hutang : "", "", ""]);
        aoa1.push(["4", "Dikurangi: Kas Tertanam di Persediaan Barang Akhir", "", persediaan, ""]);
        aoa1.push(["", "POSISI KAS & SETARA KAS PADA NERACA", "", "", kasNeraca]);
    }

    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    const range1 = XLSX.utils.decode_range(ws1['!ref']);
    for (let R = 5; R <= range1.e.r; ++R) {
        for (let C = 2; C <= 4; ++C) {
            const cRef = XLSX.utils.encode_cell({ c: C, r: R });
            if (ws1[cRef] && typeof ws1[cRef].v === 'number') {
                ws1[cRef].z = '#,##0;(#,##0);"-"';
            }
        }
    }
    ws1['!cols'] = [{ wch: 6 }, { wch: 56 }, { wch: 24 }, { wch: 24 }, { wch: 24 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws1, "Laporan Arus Kas");

    // LAMPIRAN 2: RINCIAN BULANAN
    if (Array.isArray(d.monthlyRows) && d.monthlyRows.length > 0) {
        const aoa2 = [
            ["KOPERASI KELURAHAN MERAH PUTIH (KKMP) CILILITAN", "", "", "", "", "", ""],
            ["RINCIAN ARUS KAS BULANAN - TAHUN " + d.year, "", "", "", "", "", ""],
            ["", "", "", "", "", "", ""],
            ["NO", "BULAN", "KAS MASUK PENJUALAN", "KAS MASUK SIMPANAN", "BELANJA STOK LUNAS", "BEBAN OPERASIONAL", "ARUS KAS BERSIH"]
        ];

        let totSales = 0, totSav = 0, totPur = 0, totExp = 0, totNet = 0;
        d.monthlyRows.forEach((r, idx) => {
            totSales += r.inSales;
            totSav += r.inSav;
            totPur += r.outPur;
            totExp += r.outExp;
            totNet += r.net;
            aoa2.push([idx + 1, r.bulan, r.inSales, r.inSav, r.outPur, r.outExp, r.net]);
        });

        aoa2.push(["", "TOTAL SATU TAHUN", totSales, totSav, totPur, totExp, totNet]);

        const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
        const range2 = XLSX.utils.decode_range(ws2['!ref']);
        for (let R = 4; R <= range2.e.r; ++R) {
            for (let C = 2; C <= 6; ++C) {
                const cRef = XLSX.utils.encode_cell({ c: C, r: R });
                if (ws2[cRef] && typeof ws2[cRef].v === 'number') {
                    ws2[cRef].z = '#,##0;(#,##0);"-"';
                }
            }
        }
        ws2['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 24 }];
        XLSX.utils.book_append_sheet(wb, ws2, "Rincian Bulanan");
    }

    XLSX.writeFile(wb, "Laporan_Arus_Kas_KKMP_" + d.year + "_" + d.month + ".xlsx");
};

window.exportArusKasPDF = async () => {
    const d = window.lastArusKasData;
    if (!d) return alert("Tampilkan Laporan Arus Kas terlebih dahulu.");
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert("Library PDF belum siap.");

    const doc = new jsPDF();
    const pw = doc.internal.pageSize.getWidth();
    const settings = d.settings || {};
    const fmtSigned = (val) => val < 0 ? `(${formatRp(Math.abs(val))})` : formatRp(val);
    const formatBebanLabel = (kat) => {
        const clean = String(kat || 'Lainnya').trim();
        if (/^operasional$/i.test(clean)) return 'Beban Operasional Umum';
        if (/^beban/i.test(clean)) return clean;
        return 'Beban Operasional - ' + clean;
    };

    doc.setFontSize(14); doc.setFont(undefined, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text((settings.nama_koperasi || settings.name || 'KKMP CILILITAN').toUpperCase(), pw / 2, 14, { align: 'center' });
    doc.setFontSize(11);
    doc.setTextColor(13, 148, 136);
    doc.text('LAPORAN ARUS KAS (STATEMENT OF CASH FLOWS)', pw / 2, 20, { align: 'center' });
    doc.setFontSize(9); doc.setFont(undefined, 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Periode: ' + d.periodLabel, pw / 2, 25.5, { align: 'center' });
    doc.setTextColor(0, 0, 0);

    // Helper pembuat baris pemisah (jarak antar bagian A, B, C, dan Rekonsiliasi)
    const makeSpacerRow = (height = 4.5) => ([{
        content: '',
        colSpan: 5,
        isSpacer: true,
        styles: {
            fillColor: false,
            lineWidth: 0,
            minCellHeight: height,
            cellPadding: 0
        }
    }]);

    const makeSectionHeader = (code, title, bg = [230, 248, 245], fg = [15, 118, 110]) => ([
        { content: code, styles: { halign: 'center', fontStyle: 'bold', fillColor: bg, textColor: fg } },
        { content: title, colSpan: 4, styles: { halign: 'left', fontStyle: 'bold', fillColor: bg, textColor: fg } }
    ]);

    const makeSubtotalRow = (label, inVal, outVal) => ([
        { content: '', styles: { fillColor: [248, 250, 252] } },
        { content: label, styles: { halign: 'left', fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [30, 41, 59] } },
        { content: inVal, styles: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252], textColor: inVal !== '-' ? [21, 128, 61] : [100, 116, 139] } },
        { content: outVal, styles: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252], textColor: outVal !== '-' ? [185, 28, 28] : [100, 116, 139] } },
        { content: '', styles: { fillColor: [248, 250, 252] } }
    ]);

    const makeNetSectionRow = (label, netVal, bg = [241, 245, 249]) => ([
        { content: '', styles: { fillColor: bg } },
        { content: label, colSpan: 3, styles: { halign: 'left', fontStyle: 'bold', fillColor: bg, textColor: [15, 23, 42] } },
        { content: fmtSigned(netVal), styles: { halign: 'right', fontStyle: 'bold', fillColor: bg, textColor: netVal < 0 ? [185, 28, 28] : [15, 23, 42] } }
    ]);

    // 5-Column Lampiran 1 Table matching Lampiran 2
    const body = [
        // A. OPERASIONAL
        makeSectionHeader('A', 'A. ARUS KAS DARI AKTIVITAS OPERASIONAL'),
        ['1.1', 'Penerimaan Penjualan Kasir - Tunai (Cash)', formatRp(d.inTunai), '-', ''],
        ['1.2', 'Penerimaan Penjualan Kasir - Non-Tunai (QRIS / Transfer)', formatRp(d.inNonTunai), '-', ''],
        makeSubtotalRow('Subtotal Penerimaan Kas Operasional', formatRp(d.totalInOp), '-'),
        ['1.3', 'Pembayaran Belanja Stok ke Supplier (' + d.notaLunasCount + ' Nota Lunas)', '-', formatRp(d.outBelanja), ''],
        ['1.4', 'Pelunasan Hutang Dagang Supplier', '-', d.outHutang > 0 ? formatRp(d.outHutang) : '-', '']
    ];

    (d.bebanEntries || []).forEach(([k, v], idx) => {
        body.push(['1.5.' + (idx + 1), formatBebanLabel(k), '-', formatRp(v), '']);
    });

    body.push(makeSubtotalRow('Subtotal Pengeluaran Kas Operasional', '-', formatRp(d.totalOutOp)));
    body.push(makeNetSectionRow('ARUS KAS BERSIH DARI AKTIVITAS OPERASIONAL (A)', d.netOperasional));

    // Jarak pemisah antara A dan B
    body.push(makeSpacerRow(4.5));

    // B. INVESTASI
    body.push(makeSectionHeader('B', 'B. ARUS KAS DARI AKTIVITAS INVESTASI'));
    body.push(['2.1', 'Pembelian Inventaris & Peralatan Toko', '-', d.outInvestasi > 0 ? formatRp(d.outInvestasi) : '-', '']);
    body.push(makeNetSectionRow('ARUS KAS BERSIH DARI AKTIVITAS INVESTASI (B)', d.netInvestasi));

    // Jarak pemisah antara B dan C
    body.push(makeSpacerRow(4.5));

    // C. PENDANAAN
    body.push(makeSectionHeader('C', 'C. ARUS KAS DARI AKTIVITAS PENDANAAN (PERMODALAN)'));
    body.push(['3.1', 'Setoran Simpanan Pokok Anggota (+)', formatRp(d.inPokok), '-', '']);
    body.push(['3.2', 'Setoran Simpanan Wajib Anggota (+)', formatRp(d.inWajib), '-', '']);
    body.push(['3.3', 'Setoran Simpanan Sukarela Anggota (+)', d.inSukarela > 0 ? formatRp(d.inSukarela) : '-', '-', '']);
    body.push(['3.4', 'Pembagian SHU / Penarikan Simpanan (-)', '-', d.outPendanaan > 0 ? formatRp(d.outPendanaan) : '-', '']);
    body.push(makeNetSectionRow('ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN (C)', d.netPendanaan));

    // Jarak pemisah sebelum Ringkasan Total (A + B + C)
    body.push(makeSpacerRow(4));

    // RINGKASAN KENAIKAN / PENURUNAN KAS BERSIH (A + B + C)
    body.push([
        { content: '', styles: { fillColor: [204, 251, 241] } },
        { content: 'KENAIKAN / (PENURUNAN) KAS BERSIH PERIODE INI (A + B + C)', styles: { halign: 'left', fontStyle: 'bold', fillColor: [204, 251, 241], textColor: [17, 94, 89] } },
        { content: formatRp(d.totalAllIn || (d.totalInOp + d.totalInPendanaan)), styles: { halign: 'right', fontStyle: 'bold', fillColor: [204, 251, 241], textColor: [21, 128, 61] } },
        { content: formatRp(d.totalAllOut || (d.totalOutOp + d.outInvestasi + d.outPendanaan)), styles: { halign: 'right', fontStyle: 'bold', fillColor: [204, 251, 241], textColor: [185, 28, 28] } },
        { content: fmtSigned(d.netTotal), styles: { halign: 'right', fontStyle: 'bold', fillColor: [204, 251, 241], textColor: d.netTotal < 0 ? [185, 28, 28] : [17, 94, 89] } }
    ]);

    if (d.neracaData) {
        // Jarak pemisah sebelum Rekonsiliasi Posisi Kas Neraca
        body.push(makeSpacerRow(5));

        const nSimp = parseFloat(d.neracaData.pasiva?.simpanan_anggota || 0);
        const nLaba = parseFloat(d.neracaData.pasiva?.laba_bersih || 0);
        const nHutang = parseFloat(d.neracaData.pasiva?.hutang_dagang || 0);
        const nPersediaan = parseFloat(d.neracaData.aktiva?.persediaan || 0);
        const nKas = parseFloat(d.neracaData.aktiva?.kas || 0);

        body.push(makeSectionHeader('N', 'REKONSILIASI POSISI KAS NERACA (METODE TIDAK LANGSUNG)', [226, 232, 240], [30, 41, 59]));
        body.push(['N.1', 'Total Modal Simpanan Anggota (Kumulatif)', formatRp(nSimp), '-', '']);
        if (nLaba >= 0) {
            body.push(['N.2', 'Ditambah: Laba Bersih Tahun Buku (SHU Berjalan)', formatRp(nLaba), '-', '']);
        } else {
            body.push(['N.2', 'Dikurangi: Defisit / Rugi Bersih Tahun Buku (SHU Berjalan)', '-', formatRp(Math.abs(nLaba)), '']);
        }
        body.push(['N.3', 'Ditambah: Hutang Dagang Supplier', nHutang > 0 ? formatRp(nHutang) : '-', '-', '']);
        body.push(['N.4', 'Dikurangi: Kas Tertanam di Persediaan Barang Akhir (Stok)', '-', formatRp(nPersediaan), '']);
        body.push([
            { content: '', styles: { fillColor: [220, 252, 231] } },
            { content: 'POSISI KAS & SETARA KAS PADA NERACA', colSpan: 3, styles: { halign: 'left', fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [20, 83, 45] } },
            { content: formatRp(nKas), styles: { halign: 'right', fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [20, 83, 45] } }
        ]);
    }

    doc.autoTable({
        head: [[
            { content: 'No', styles: { halign: 'center' } },
            { content: 'Uraian Komponen Arus Kas', styles: { halign: 'left' } },
            { content: 'Kas Masuk (+)', styles: { halign: 'right' } },
            { content: 'Kas Keluar (-)', styles: { halign: 'right' } },
            { content: 'Arus Kas Bersih', styles: { halign: 'right' } }
        ]],
        body,
        startY: 29,
        theme: 'grid',
        headStyles: {
            fillColor: [13, 148, 136],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            cellPadding: { top: 3, right: 3.5, bottom: 3, left: 3.5 }
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 13 },
            1: { halign: 'left', cellWidth: 77 },
            2: { halign: 'right', cellWidth: 30 },
            3: { halign: 'right', cellWidth: 30 },
            4: { halign: 'right', cellWidth: 32 }
        },
        styles: {
            fontSize: 8,
            cellPadding: { top: 2.5, right: 3.5, bottom: 2.5, left: 3.5 },
            lineColor: [203, 213, 225],
            lineWidth: 0.2,
            textColor: [30, 41, 59],
            valign: 'middle'
        },
        didDrawCell: (data) => {
            if (data.cell.raw && data.cell.raw.isSpacer) {
                const { x, y, width, height } = data.cell;
                doc.setDrawColor(203, 213, 225);
                doc.setLineWidth(0.25);
                doc.line(x, y, x + width, y);
                doc.line(x, y + height, x + width, y + height);
            }
        }
    });

    if (Array.isArray(d.monthlyRows) && d.monthlyRows.length > 0) {
        let totS = 0, totSv = 0, totP = 0, totE = 0, totN = 0;
        d.monthlyRows.forEach(r => {
            totS += r.inSales; totSv += r.inSav; totP += r.outPur; totE += r.outExp; totN += r.net;
        });

        doc.autoTable({
            head: [[
                { content: 'No', styles: { halign: 'center' } },
                { content: 'Bulan', styles: { halign: 'left' } },
                { content: 'Kas Masuk Penjualan', styles: { halign: 'right' } },
                { content: 'Kas Masuk Simpanan', styles: { halign: 'right' } },
                { content: 'Belanja Stok Lunas', styles: { halign: 'right' } },
                { content: 'Beban Operasional', styles: { halign: 'right' } },
                { content: 'Arus Kas Bersih', styles: { halign: 'right' } }
            ]],
            body: [
                ...d.monthlyRows.map((r, idx) => [idx + 1, r.bulan, formatRp(r.inSales), formatRp(r.inSav), formatRp(r.outPur), formatRp(r.outExp), fmtSigned(r.net)]),
                [
                    { content: '', styles: { fillColor: [230, 248, 245] } },
                    { content: 'TOTAL SATU TAHUN', styles: { halign: 'left', fontStyle: 'bold', fillColor: [230, 248, 245] } },
                    { content: formatRp(totS), styles: { halign: 'right', fontStyle: 'bold', fillColor: [230, 248, 245], textColor: [21, 128, 61] } },
                    { content: formatRp(totSv), styles: { halign: 'right', fontStyle: 'bold', fillColor: [230, 248, 245], textColor: [3, 105, 161] } },
                    { content: `(${formatRp(totP)})`, styles: { halign: 'right', fontStyle: 'bold', fillColor: [230, 248, 245], textColor: [185, 28, 28] } },
                    { content: `(${formatRp(totE)})`, styles: { halign: 'right', fontStyle: 'bold', fillColor: [230, 248, 245], textColor: [185, 28, 28] } },
                    { content: fmtSigned(totN), styles: { halign: 'right', fontStyle: 'bold', fillColor: [230, 248, 245], textColor: totN < 0 ? [185, 28, 28] : [15, 118, 110] } }
                ]
            ],
            startY: doc.lastAutoTable.finalY + 7,
            theme: 'grid',
            headStyles: {
                fillColor: [13, 148, 136],
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 }
            },
            columnStyles: {
                0: { halign: 'center', cellWidth: 10 },
                1: { halign: 'left', cellWidth: 26 },
                2: { halign: 'right', cellWidth: 29 },
                3: { halign: 'right', cellWidth: 29 },
                4: { halign: 'right', cellWidth: 29 },
                5: { halign: 'right', cellWidth: 29 },
                6: { halign: 'right', cellWidth: 30, fontStyle: 'bold' }
            },
            styles: {
                fontSize: 7.5,
                cellPadding: { top: 2.2, right: 3, bottom: 2.2, left: 3 },
                lineColor: [203, 213, 225],
                lineWidth: 0.2
            }
        });
    }

    const finalY = doc.lastAutoTable.finalY + 12;
    if (finalY < 260) {
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        doc.text('Mengetahui,', 35, finalY, { align: 'center' });
        doc.text('Ketua Koperasi', 35, finalY + 5, { align: 'center' });
        doc.text('( ........................................ )', 35, finalY + 24, { align: 'center' });

        doc.text('Jakarta, ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), pw - 45, finalY, { align: 'center' });
        doc.text('Bendahara', pw - 45, finalY + 5, { align: 'center' });
        doc.text('( ........................................ )', pw - 45, finalY + 24, { align: 'center' });
    }

    doc.save("Laporan_Arus_Kas_KKMP_" + d.year + "_" + d.month + ".pdf");
};


// 10. TUTUP BUKU (CLOSING HISTORY & SHIFT CLOSING)
// ============================================================
window.closingState = { cashIn: 0, cashOut: 0, count: 0, nonTunai: 0 };

window.prepareClosing = async () => {
    const infoEl = document.getElementById('closing-period-info');
    if (infoEl) infoEl.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Menarik data hari ini...';

    const today = new Date().toISOString().split('T')[0];
    let cashIn = 0, nonTunai = 0, trxCount = 0, cashOut = 0;

    try {
        const trxRes = await window.apiGet(`laporan.php?type=transaksi&start_date=${today}&end_date=${today}`);
        if (trxRes && trxRes.status === 'success' && Array.isArray(trxRes.data)) {
            trxCount = trxRes.data.length;
            trxRes.data.forEach(t => {
                const nom = parseFloat(t.total) || 0;
                if ((t.metode || 'Tunai').toLowerCase() === 'tunai') cashIn += nom;
                else nonTunai += nom;
            });
        }
        const expRes = await window.apiGet(`pengeluaran.php?year=${new Date().getFullYear()}`);
        if (expRes && expRes.status === 'success') {
            const raw = Array.isArray(expRes.data) ? expRes.data : (expRes.data?.data || []);
            raw.filter(b => b.kategori !== 'Belanja Barang' && (b.tanggal || '').startsWith(today)).forEach(b => {
                cashOut += (parseFloat(b.nominal) || 0);
            });
        }
    } catch (e) {
        console.error(e);
    }

    window.closingState = { cashIn, cashOut, count: trxCount, nonTunai };
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setTxt('closing-total-in', formatRp(cashIn));
    setTxt('closing-total-out', formatRp(cashOut));
    if (infoEl) infoEl.innerHTML = `<i class="fas fa-check-circle text-success me-1"></i>Data ${formatTgl(today)} (${trxCount} Transaksi)`;

    const breakdownCard = document.getElementById('closing-breakdown-card');
    const breakdownBody = document.getElementById('closing-breakdown-body');
    if (breakdownCard && breakdownBody) {
        breakdownCard.classList.remove('d-none');
        breakdownBody.innerHTML = `
            <tr><td class="ps-4 py-2">Penjualan Tunai (${trxCount} Trx)</td><td class="text-end py-2 pe-4 text-success fw-bold">+ ${formatRp(cashIn)}</td></tr>
            <tr><td class="ps-4 py-2">Penjualan Non-Tunai (QRIS/Transfer)</td><td class="text-end py-2 pe-4 text-muted">${formatRp(nonTunai)}</td></tr>
            <tr><td class="ps-4 py-2">Pengeluaran Operasional Hari Ini</td><td class="text-end py-2 pe-4 text-danger fw-bold">- ${formatRp(cashOut)}</td></tr>
        `;
        setTxt('closing-breakdown-neto', formatRp(cashIn - cashOut));
    }

    window.compareClosing();
};

window.compareClosing = () => {
    const awal = parseFloat(document.getElementById('closing-saldo-awal')?.value) || 0;
    const fisikRaw = document.getElementById('closing-saldo-fisik')?.value;
    const fisik = parseFloat(fisikRaw) || 0;
    const { cashIn, cashOut } = window.closingState || { cashIn: 0, cashOut: 0 };
    const sistem = awal + cashIn - cashOut;
    const selisih = fisik - sistem;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setTxt('closing-saldo-sistem', formatRp(sistem));
    setTxt('closing-selisih', formatRp(selisih));

    const selisihEl = document.getElementById('closing-selisih');
    if (selisihEl) {
        selisihEl.className = selisih === 0 ? 'fw-bold fs-5 text-success' : (selisih > 0 ? 'fw-bold fs-5 text-primary' : 'fw-bold fs-5 text-danger');
    }

    const btnSubmit = document.getElementById('btn-submit-closing');
    if (btnSubmit) btnSubmit.disabled = (fisikRaw === '' || fisikRaw === undefined);
};

window.clearClosingHistory = () => {
    alert("Gunakan tombol hapus (ikon tempat sampah) pada masing-masing baris untuk menghapus log audit tertentu.");
};

window.renderClosingHistory = async () => {
    const container = document.getElementById('closing-history-list');
    if (!container) return;
    
    try {
        const res = await window.apiGet('closing.php?action=history');
        if (res && res.status === 'success' && Array.isArray(res.data)) {
            const history = res.data;
            container.innerHTML = history.length === 0 ? '<tr><td colspan="6" class="text-center text-muted py-4">Belum ada riwayat tutup buku.</td></tr>' :
                history.map(h => {
                    const selisihVal = parseFloat(h.selisih) || 0;
                    const sistemVal = parseFloat(h.total_tunai || h.saldo_sistem || 0) || (parseFloat(h.saldo_fisik || 0) - selisihVal);
                    return `
                    <tr>
                        <td class="ps-4">
                            <div class="fw-bold">${formatTgl(h.tanggal || h.created_at)}</div>
                            <div class="small text-muted">Kasir: ${(h.kasir||'Kasir').toUpperCase()} ${h.catatan ? 'ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢ ' + h.catatan : ''}</div>
                        </td>
                        <td class="text-end">${formatRp(h.saldo_awal || 0)}</td>
                        <td class="text-end">${formatRp(sistemVal)}</td>
                        <td class="text-end fw-bold text-danger">${formatRp(h.saldo_fisik || 0)}</td>
                        <td class="text-end">
                            <span class="badge ${selisihVal === 0 ? 'bg-success' : 'bg-danger'}">${formatRp(selisihVal)} (${h.status || 'SESUAI'})</span>
                        </td>
                        <td class="text-center">
                            <button class="btn btn-sm btn-outline-danger border-0" onclick="window.deleteClosingLog('${h.id}')"><i class="fas fa-trash"></i></button>
                        </td>
                    </tr>
                `}).join('');
        }
    } catch(e) {
        console.error(e);
    }
};

window.deleteClosingLog = async (id) => {
    const role = (sessionStorage.getItem('kkmp_role') || '').toLowerCase();
    if (role !== 'admin') return alert("Akses ditolak: Hanya Admin yang dapat menghapus riwayat tutup buku.");
    
    if (confirm("Hapus log tutup buku ini?")) {
        try {
            const res = await window.apiDelete(`closing.php?id=${id}`);
            if (res && res.status === 'success') {
                await window.renderClosingHistory();
            }
        } catch(e) {
            console.error(e);
        }
    }
};

// ============================================================
// 11. ROLE RESTRICTIONS & INITIALIZATION
// ============================================================
window.applyRoleRestrictions = () => {
    const role = (sessionStorage.getItem('kkmp_role') || 'kasir').toLowerCase();
    if (role === 'kasir') {
        const sensitiveTabs = ['#btn-tab-rekap', '#btn-tab-shu', '#btn-tab-labarugi', '#btn-tab-aruskas', '#btn-tab-simpanan', '#btn-tab-void', '#btn-tab-belanja'];
        sensitiveTabs.forEach(id => {
            const el = document.querySelector(id);
            if (el && el.parentElement) el.parentElement.style.display = 'none';
        });

        const sensitiveSections = ['#laporan-filter-card', '#laporan-summary-row', '#laporan-trends-row'];
        sensitiveSections.forEach(id => {
            const el = document.querySelector(id);
            if (el) el.style.display = 'none';
        });

        const closingBtn = document.getElementById('btn-tab-closing');
        if (closingBtn) setTimeout(() => closingBtn.click(), 100);
    }
};

const initLaporanPage = () => {
    setupTabListeners();

    // Setup filter year defaults (Default "ALL" = Satu Tahun Penuh agar data langsung tampil)
    const currentYear = new Date().getFullYear();
    const pnlYear = document.getElementById('pnl-year');
    if (pnlYear) {
        pnlYear.value = currentYear;
        pnlYear.onchange = () => window.renderLabaRugi();
    }
    const pnlMonth = document.getElementById('pnl-month');
    if (pnlMonth) {
        pnlMonth.value = 'ALL';
        pnlMonth.onchange = () => window.renderLabaRugi();
    }

    const cfYear = document.getElementById('cf-year');
    if (cfYear) {
        cfYear.value = currentYear;
        cfYear.onchange = () => window.renderArusKas();
    }
    const cfMonth = document.getElementById('cf-month');
    if (cfMonth) {
        cfMonth.value = 'ALL';
        cfMonth.onchange = () => window.renderArusKas();
    }

    const danaYear = document.getElementById('dana-op-year');
    if (danaYear) {
        danaYear.value = currentYear;
        danaYear.onchange = () => window.renderDanaOperasional();
    }
    const danaMonth = document.getElementById('dana-op-month');
    if (danaMonth) {
        danaMonth.value = 'ALL';
        danaMonth.onchange = () => window.renderDanaOperasional();
    }

    // Setup Closing Form
    const saldoAwalInput = document.getElementById('closing-saldo-awal');
    if (saldoAwalInput) {
        saldoAwalInput.oninput = () => window.compareClosing();
    }
    const formClosing = document.getElementById('form-closing-kasir');
    if (formClosing) {
        formClosing.onsubmit = async (e) => {
            e.preventDefault();
            const fisik = parseFloat(document.getElementById('closing-saldo-fisik')?.value) || 0;
            const catatan = document.getElementById('closing-catatan')?.value?.trim() || '-';
            try {
                const res = await window.apiPost('closing.php', { saldo_fisik: fisik, catatan });
                if (res && res.status === 'success') {
                    alert("Tutup Buku Berhasil Disimpan!");
                    await window.renderClosingHistory();
                } else {
                    alert((res && res.message) || "Gagal menyimpan tutup buku.");
                }
            } catch (err) {
                console.error(err);
            }
        };
    }

    // Setup SHU Form
    const formSHU = document.getElementById('form-kalkulator-shu');
    if (formSHU) {
        formSHU.onsubmit = (e) => {
            window.runSHUCalculation(e);
        };
    }

    // Real-time SHU Percentage update
    document.querySelectorAll('.shu-param-input').forEach(input => {
        input.addEventListener('input', () => {
            const pMod = cleanNum(document.getElementById('shu-porsi-modal')?.value || 0);
            const pUsa = cleanNum(document.getElementById('shu-porsi-usaha')?.value || 0);
            const pCad = cleanNum(document.getElementById('shu-porsi-cadangan')?.value || 0);
            const pPen = cleanNum(document.getElementById('shu-porsi-pengurus')?.value || 0);
            const pSos = cleanNum(document.getElementById('shu-porsi-sosial')?.value || 0);
            const total = pMod + pUsa + pCad + pPen + pSos;
            
            const totalEl = document.getElementById('shu-total-percent');
            const indicator = document.getElementById('shu-total-indicator');
            if (totalEl) totalEl.innerText = `${total}%`;
            if (indicator) {
                if (total === 100) {
                    indicator.className = "rounded-3 p-3 mb-4 d-flex justify-content-between align-items-center border border-2 border-success shadow-sm bg-success bg-opacity-10";
                    if (totalEl) totalEl.className = "fw-bold fs-4 text-success";
                } else {
                    indicator.className = "rounded-3 p-3 mb-4 d-flex justify-content-between align-items-center border border-2 border-danger shadow-sm bg-danger bg-opacity-10";
                    if (totalEl) totalEl.className = "fw-bold fs-4 text-danger";
                }
            }
        });
    });

    // Set live date badge
    const dateBadge = document.getElementById('current-date-badge');
    if (dateBadge) {
        const now = new Date();
        dateBadge.innerText = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    // Check if URL has hash (e.g. #tab-rekap-simpanan)
    const currentHash = window.location.hash;
    const validTabs = ['#tab-rekap', '#tab-closing', '#tab-labarugi', '#tab-aruskas', '#tab-shu', '#tab-rekap-simpanan', '#tab-void', '#tab-dana-operasional', '#tab-belanja'];
    if (currentHash && validTabs.includes(currentHash)) {
        window.switchLaporanTab(currentHash);
    } else {
        window.renderTransaksi();
    }

    window.loadBebanForSHU();
    window.applyRoleRestrictions();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLaporanPage);
} else {
    initLaporanPage();
}
