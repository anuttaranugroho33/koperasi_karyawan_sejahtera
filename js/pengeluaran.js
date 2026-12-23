// Expense Management Logic for KKMP (v2.0 Client-Server)

let expenseChart = null;
window.lastFilteredBeban = [];

const CATEGORY_COLORS = {
    'Operasional': '#457b9d',
    'Gaji & Upah': '#10b981',
    'Listrik, Air & WiFi': '#3a86ff',
    'Sewa & Maintenance': '#f59e0b',
    'Pajak & Retribusi': '#3b82f6',
    'Lain-lain': '#6b7280'
};

const getLocalDateInputStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const initPengeluaran = () => {
    const dateInput = document.getElementById('beban-tanggal');
    if (dateInput) {
        dateInput.value = getLocalDateInputStr();
    }

    const currentYear = new Date().getFullYear();
    const filterTahun = document.getElementById('filter-tahun');
    if (filterTahun) {
        const startYear = Math.min(2024, currentYear - 2);
        const endYear = currentYear + 1;
        filterTahun.innerHTML = '<option value="">Semua Tahun</option>';
        for (let y = endYear; y >= startYear; y--) {
            const opt = document.createElement('option');
            opt.value = String(y);
            opt.innerText = String(y);
            filterTahun.appendChild(opt);
        }
        filterTahun.value = String(currentYear);
    }

    loadBebanList();
};

window.loadBebanList = async () => {
    const list = document.getElementById('beban-table-body');
    const noData = document.getElementById('no-data-msg');
    const filterBulan = document.getElementById('filter-bulan')?.value || '';
    const filterTahun = document.getElementById('filter-tahun')?.value || '';
    const search = document.getElementById('search-beban')?.value.toLowerCase() || '';
    
    try {
        const url = `pengeluaran.php?month=${filterBulan}&year=${filterTahun}&search=${encodeURIComponent(search)}`;
        const res = await window.apiGet(url);
        
        if (res && res.status === 'success') {
            // Handle both res.data (array) and res.data.data
            const allData = Array.isArray(res.data) ? res.data : (res.data?.data || []);
            const stats = res.stats || (res.data?.stats || {});
            
            window.lastFilteredBeban = allData;
            
            if (list) {
                list.innerHTML = '';
                if (allData.length === 0) {
                    if (noData) noData.classList.remove('d-none');
                } else {
                    if (noData) noData.classList.add('d-none');
                    allData.forEach(b => {
                        const color = CATEGORY_COLORS[b.kategori] || CATEGORY_COLORS['Lain-lain'];
                        const nominal = parseFloat(b.nominal) || 0;
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td class="ps-4">
                                <div class="small fw-bold text-dark">${window.formatTanggal ? window.formatTanggal(b.tanggal) : b.tanggal}</div>
                            </td>
                            <td>
                                <span class="badge rounded-pill px-3 py-2 border-0" style="background-color: ${color}20; color: ${color}; font-size: 0.75rem;">
                                    <i class="fas fa-circle me-1" style="font-size: 0.4rem; vertical-align: middle;"></i> ${b.kategori}
                                </span>
                            </td>
                            <td class="text-dark fw-bold">${b.nama}</td>
                            <td class="text-end fw-bold text-dark">${window.formatRupiah ? window.formatRupiah(nominal) : 'Rp ' + nominal.toLocaleString('id-ID')}</td>
                            <td class="text-center">
                                <div class="d-flex justify-content-center gap-1">
                                    <button class="btn btn-sm btn-light text-primary border-0 rounded-circle p-2" onclick="editBeban('${b.id}')" title="Edit">
                                        <i class="fas fa-edit"></i>
                                    </button>
                                    <button class="btn btn-sm btn-light text-danger border-0 rounded-circle p-2" onclick="hapusBeban('${b.id}')" title="Hapus">
                                        <i class="fas fa-trash"></i>
                                    </button>
                                </div>
                            </td>
                        `;
                        list.appendChild(tr);
                    });
                }
            }
            
            updateBebanStats(stats, allData);
            renderExpenseChart(allData);
        } else {
            if(window.showToast) window.showToast("Gagal memuat data pengeluaran");
        }
    } catch(e) {
        console.error("Gagal load beban:", e);
    }
};

const updateBebanStats = (stats, allData) => {
    const today = new Date().toISOString().split('T')[0];
    const now = new Date();
    const curYear = now.getFullYear().toString();
    const curMonth = (now.getMonth() + 1).toString().padStart(2, '0');

    // Total Hari Ini
    const totalToday = (stats && typeof stats.total_today !== 'undefined') 
        ? stats.total_today 
        : (allData ? allData.filter(b => b.tanggal === today).reduce((acc, b) => acc + (parseFloat(b.nominal) || 0), 0) : 0);

    // Total Bulan Ini (strictly current calendar month: September)
    const totalMonth = (stats && typeof stats.total_month !== 'undefined')
        ? stats.total_month
        : (allData ? allData.filter(b => {
            if (!b.tanggal) return false;
            const [y, m] = b.tanggal.split('-');
            return y == curYear && m == curMonth;
        }).reduce((acc, b) => acc + (parseFloat(b.nominal) || 0), 0) : 0);

    const elToday = document.getElementById('total-beban-hari-ini');
    if (elToday) elToday.innerText = window.formatRupiah ? window.formatRupiah(totalToday) : 'Rp ' + totalToday.toLocaleString('id-ID');
    
    const elMonth = document.getElementById('total-beban-bulan-ini');
    if (elMonth) elMonth.innerText = window.formatRupiah ? window.formatRupiah(totalMonth) : 'Rp ' + totalMonth.toLocaleString('id-ID');

    // Top Category
    let topCat = stats?.top_category || 'Operasional';
    if (allData && allData.length > 0) {
        const catSums = {};
        allData.forEach(b => {
            catSums[b.kategori] = (catSums[b.kategori] || 0) + (parseFloat(b.nominal) || 0);
        });
        const sortedCats = Object.entries(catSums).sort((a, b) => b[1] - a[1]);
        if (sortedCats.length > 0) topCat = sortedCats[0][0];
    }
    const elCat = document.getElementById('kategori-terbesar');
    if (elCat) elCat.innerText = topCat;

    const trendEl = document.getElementById('beban-trend-badge');
    if (trendEl) {
        if (totalMonth === 0) {
            trendEl.innerText = "BARU";
            trendEl.className = "badge rounded-pill px-2 py-1 x-small fw-bold bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25";
        } else {
            trendEl.innerText = `${stats?.trend_percent || 0}%`;
            trendEl.className = "badge rounded-pill px-2 py-1 x-small fw-bold bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25";
        }
    }
};

const renderExpenseChart = (data) => {
    const ctx = document.getElementById('expenseChart');
    if (!ctx) return;

    const catData = {};
    (data || []).forEach(b => {
        catData[b.kategori] = (catData[b.kategori] || 0) + (parseFloat(b.nominal) || 0);
    });

    const labels = Object.keys(catData);
    const values = Object.values(catData);
    const colors = labels.map(l => CATEGORY_COLORS[l] || CATEGORY_COLORS['Lain-lain']);

    if (expenseChart) {
        expenseChart.destroy();
    }

    if (labels.length === 0) return;

    if (typeof Chart !== 'undefined') {
        expenseChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors,
                    borderWidth: 0,
                    hoverOffset: 10
                }]
            },
            options: {
                cutout: '70%',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

    const legendEl = document.getElementById('category-legend');
    if (legendEl) {
        legendEl.innerHTML = labels.map((l, i) => `
            <div class="d-flex justify-content-between align-items-center mb-2">
                <div class="d-flex align-items-center small">
                    <span class="rounded-circle me-2" style="width: 10px; height: 10px; background-color: ${colors[i]}"></span>
                    ${l}
                </div>
                <div class="fw-bold x-small">${window.formatRupiah ? window.formatRupiah(values[i]) : 'Rp ' + values[i].toLocaleString('id-ID')}</div>
            </div>
        `).join('');
    }
};

window.resetBebanForm = () => {
    document.getElementById('form-beban')?.reset();
    const idEl = document.getElementById('beban-id'); if (idEl) idEl.value = '';
    const titleEl = document.getElementById('modalTitle'); if (titleEl) titleEl.innerText = 'Tambah Pengeluaran';
    const dateEl = document.getElementById('beban-tanggal'); if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];
};

document.getElementById('form-beban')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('beban-id').value;
    const tanggal = document.getElementById('beban-tanggal').value;
    const kategori = document.getElementById('beban-kategori').value;
    const nama = document.getElementById('beban-nama').value;
    const nominal = parseFloat(document.getElementById('beban-rp').value) || 0;

    const payload = { tanggal, kategori, nama, nominal };

    try {
        let res;
        if (id) {
            res = await window.apiPut(`pengeluaran.php?id=${id}`, payload);
        } else {
            res = await window.apiPost('pengeluaran.php', payload);
        }

        if (res && res.status === 'success') {
            if(window.showToast) window.showToast("Data berhasil disimpan");
            const modalEl = document.getElementById('modalBeban');
            if (modalEl) {
                const modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();
            }
            loadBebanList();
            if (window.writeLog) window.writeLog("KELOLA_BEBAN", `Sistem memproses ${id ? 'pembaruan' : 'pencatatan'} pengeluaran: ${nama}`);
        } else {
            alert((res && res.message) || "Gagal menyimpan data");
        }
    } catch(err) {
        console.error(err);
    }
});

window.editBeban = (id) => {
    const b = window.lastFilteredBeban.find(x => x.id == id);
    if (!b) return;

    document.getElementById('beban-id').value = b.id;
    document.getElementById('beban-tanggal').value = b.tanggal ? b.tanggal.split('T')[0] : '';
    document.getElementById('beban-kategori').value = b.kategori;
    document.getElementById('beban-nama').value = b.nama;
    document.getElementById('beban-rp').value = parseFloat(b.nominal) || 0;
    
    document.getElementById('modalTitle').innerText = 'Edit Pengeluaran';
    const modalEl = document.getElementById('modalBeban');
    if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        modal.show();
    }
};

window.hapusBeban = async (id) => {
    const b = window.lastFilteredBeban.find(x => x.id == id);
    if (!b) return;

    if (confirm(`Hapus pengeluaran "${b.nama}" secara permanen?`)) {
        try {
            const res = await window.apiDelete(`pengeluaran.php?id=${id}`);
            if (res && res.status === 'success') {
                if(window.showToast) window.showToast("Data berhasil dihapus");
                loadBebanList();
                if (window.writeLog) window.writeLog("HAPUS_BEBAN", `Menghapus pengeluaran: ${b.nama}`);
            } else {
                alert((res && res.message) || "Gagal menghapus data");
            }
        } catch(err) {
            console.error(err);
        }
    }
};

window.exportBeban = () => {
    const data = window.lastFilteredBeban;
    if (!data || data.length === 0) return alert('Tidak ada data yang ditampilkan untuk diekspor!');
    if (typeof XLSX === 'undefined') return alert('Library Excel belum siap.');
    
    const rows = data.map(b => ({
        Tanggal: b.tanggal,
        Kategori: b.kategori,
        Deskripsi: b.nama,
        "Nominal (Rp)": b.nominal
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Pengeluaran");
    XLSX.writeFile(wb, `Pengeluaran_KKMP_${new Date().toISOString().split('T')[0]}.xlsx`);
};

window.exportBebanPDF = () => {
    const data = window.lastFilteredBeban;
    if (!data || data.length === 0) return alert('Tidak ada data yang ditampilkan untuk dicetak!');

    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) return alert('Library PDF belum siap.');
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("LAPORAN PENGELUARAN KKMP", 14, 20);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    const filterBulan = document.getElementById('filter-bulan')?.value;
    const filterTahun = document.getElementById('filter-tahun')?.value;
    const search = document.getElementById('search-beban')?.value;
    let subtitle = `Dicetak pada: ${new Date().toLocaleString('id-ID')}`;
    
    if (filterBulan && filterTahun) subtitle += ` | Periode: Bulan ${filterBulan} Tahun ${filterTahun}`;
    else if (filterBulan) subtitle += ` | Bulan: ${filterBulan}`;
    else if (filterTahun) subtitle += ` | Tahun: ${filterTahun}`;
    
    if (search) subtitle += ` | Kata Kunci: ${search}`;
    doc.text(subtitle, 14, 28);

    const tableRows = data.map(b => [
        window.formatTanggal ? window.formatTanggal(b.tanggal) : b.tanggal,
        b.kategori,
        b.nama,
        window.formatRupiah ? window.formatRupiah(b.nominal) : 'Rp ' + b.nominal
    ]);

    doc.autoTable({
        head: [['Tanggal', 'Kategori', 'Deskripsi', 'Nominal']],
        body: tableRows,
        startY: 35,
        theme: 'striped',
        headStyles: { fillColor: [30, 58, 138] },
        styles: { fontSize: 9 }
    });

    const total = data.reduce((acc, b) => acc + (parseFloat(b.nominal) || 0), 0);
    const finalY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.setFont(undefined, 'bold');
    doc.text(`TOTAL PENGELUARAN: ${window.formatRupiah ? window.formatRupiah(total) : 'Rp ' + total.toLocaleString('id-ID')}`, 14, finalY);

    doc.save(`Laporan_Pengeluaran_${new Date().toISOString().split('T')[0]}.pdf`);
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPengeluaran);
} else {
    initPengeluaran();
}
