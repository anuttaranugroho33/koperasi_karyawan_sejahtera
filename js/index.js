// Dashboard Statistics & Analytics for KKMP (v2.0 Client-Server)

let chartSales = null;
let chartStock = null;
let chartTopProds = null;
let chartHourly = null;

window.quickBackup = () => {
    if (typeof window.exportSystemData === 'function') {
        window.exportSystemData();
    } else {
        alert("Sistem ekspor siap di menu Pengaturan.");
        window.location.href = 'pengaturan.html';
    }
};

const initDashboard = async () => {
    // 1. Date and User Info
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const dateFormatted = new Date().toLocaleDateString('id-ID', dateOptions);
    const dateEl = document.getElementById('current-date');
    if (dateEl) dateEl.innerText = dateFormatted;

    const welcomeMsg = document.getElementById('welcome-message');
    if (welcomeMsg) {
        welcomeMsg.innerText = 'KOPERASI KONSUMEN KARYAWAN APP ABADI';
        welcomeMsg.classList.remove('skeleton-text');
    }

    const currentUser = sessionStorage.getItem('kkmp_user') || 'Admin';
    const userEl = document.getElementById('display-user-name');
    if (userEl) userEl.innerText = currentUser.toUpperCase();

    const role = (sessionStorage.getItem('kkmp_role') || 'kasir').toLowerCase();
    if (role === 'admin') {
        document.querySelectorAll('.admin-only-card').forEach(card => card.classList.remove('d-none'));
    }

    // 2. Load Dashboard Summary Stats
    try {
        const summaryResp = await window.apiGet('dashboard.php?action=summary');
        if (summaryResp && summaryResp.status === 'success') {
            const summary = summaryResp.data;
            const omzetEl = document.getElementById('stat-total-penjualan');
            if (omzetEl) omzetEl.innerText = window.formatRupiah ? window.formatRupiah(summary.total_omzet) : 'Rp ' + (summary.total_omzet || 0).toLocaleString('id-ID');

            const labaEl = document.getElementById('stat-total-laba');
            if (labaEl) {
                if (role === 'admin') {
                    labaEl.innerText = window.formatRupiah ? window.formatRupiah(summary.total_laba) : 'Rp ' + (summary.total_laba || 0).toLocaleString('id-ID');
                } else {
                    const labaCard = labaEl.closest('.card');
                    if (labaCard) labaCard.innerHTML = `<div class="p-3 text-center text-muted small"><i class="fas fa-lock me-2"></i>Dibatasi</div>`;
                }
            }

            const trxEl = document.getElementById('stat-total-transaksi');
            if (trxEl) trxEl.innerText = summary.total_transaksi || 0;

            const prodEl = document.getElementById('stat-total-produk');
            if (prodEl) prodEl.innerText = summary.total_produk || 0;
        }
    } catch (e) {
        console.error("Gagal load summary:", e);
    }

    // 3. Low Stock & Expired Alerts
    try {
        const alertsResp = await window.apiGet('dashboard.php?action=alerts');
        if (alertsResp && alertsResp.status === 'success') {
            const alerts = alertsResp.data;
            const lowStockItems = alerts.low_stock || [];
            
            const lowStockList = document.getElementById('low-stock-list');
            const noLowStock = document.getElementById('no-low-stock');
            const lowStockCountEl = document.getElementById('count-low-stock');
            const statLowStockCount = document.getElementById('stat-low-stock-count');
            
            if (lowStockCountEl) {
                lowStockCountEl.innerText = `${lowStockItems.length} Produk`;
                lowStockCountEl.classList.remove('skeleton-text');
            }
            if (statLowStockCount) {
                statLowStockCount.innerText = lowStockItems.length;
            }

            if (lowStockList) {
                if (lowStockItems.length > 0) {
                    lowStockList.innerHTML = '';
                    if (noLowStock) noLowStock.classList.add('d-none');
                    lowStockItems.forEach(p => {
                        const stockPercent = Math.min(100, (p.stok / 10) * 100);
                        const progressColor = p.stok <= 2 ? '#ef4444' : (p.stok <= 5 ? '#f59e0b' : '#3b82f6');
                        
                        const item = document.createElement('div');
                        item.className = 'modern-list-item d-flex align-items-center mb-2 p-2 rounded-3 bg-light';
                        item.innerHTML = `
                            <div class="bg-danger bg-opacity-10 text-danger p-2 rounded-circle me-3" style="width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-box-open"></i>
                            </div>
                            <div class="flex-grow-1">
                                <div class="fw-bold text-dark small text-uppercase lh-1 mb-1">${p.nama}</div>
                                <div class="x-small text-muted mb-1">ID: #${p.id}</div>
                                <div class="stock-progress-container" style="height: 4px; background: #e2e8f0; border-radius: 4px; overflow: hidden;">
                                    <div class="stock-progress-bar" style="width: ${stockPercent}%; height: 100%; background: ${progressColor};"></div>
                                </div>
                            </div>
                            <div class="text-end ps-3">
                                <span class="badge bg-danger bg-opacity-10 text-danger px-3 py-2 rounded-pill border border-danger border-opacity-25" style="font-size: 0.75rem; font-weight: 800;">${p.stok} pcs</span>
                            </div>
                        `;
                        lowStockList.appendChild(item);
                    });
                } else {
                    lowStockList.innerHTML = '';
                    if (noLowStock) noLowStock.classList.remove('d-none');
                }
            }

            const expiredItems = alerts.near_expired || [];
            const trulyExpired = alerts.expired || [];
            const allExpired = [...trulyExpired, ...expiredItems];
            
            const expiredSection = document.getElementById('expired-section');
            const expiredList = document.getElementById('expired-list');
            const countExpiredEl = document.getElementById('count-expired');
            const badgeExpiredCount = document.getElementById('badge-expired-count');
            const noExpired = document.getElementById('no-expired');

            if (countExpiredEl) countExpiredEl.innerText = allExpired.length;
            if (badgeExpiredCount) badgeExpiredCount.innerText = `${allExpired.length} Produk`;

            if (expiredList && expiredSection) {
                if (allExpired.length > 0) {
                    expiredList.innerHTML = '';
                    if (noExpired) noExpired.classList.add('d-none');
                    expiredList.classList.remove('d-none');
                    
                    const now = new Date();
                    allExpired.forEach(p => {
                        const expDate = new Date(p.expired_date);
                        const diffTime = expDate - now;
                        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                        
                        const isExpired = diffDays <= 0;
                        const statusColor = isExpired ? 'danger' : 'warning';
                        const statusTitle = isExpired ? 'KADALUARSA' : `${diffDays} Hari lagi`;

                        const item = document.createElement('div');
                        item.className = 'modern-list-item d-flex align-items-center mb-2 p-2 rounded-3 bg-light';
                        item.innerHTML = `
                            <div class="bg-${statusColor} bg-opacity-10 text-${statusColor} p-2 rounded-circle me-3" style="width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-${isExpired ? 'skull-crossbones' : 'clock'}"></i>
                            </div>
                            <div class="overflow-hidden flex-grow-1">
                                <div class="fw-bold text-dark small text-uppercase text-truncate mb-1" style="font-size: 0.75rem;">${p.nama}</div>
                                <div class="d-flex align-items-center">
                                    <span class="badge bg-${statusColor} text-white border-0 me-2" style="font-size: 0.6rem;">${statusTitle}</span>
                                    <span class="text-muted x-small">Tgl: ${p.expired_date}</span>
                                </div>
                            </div>
                        `;
                        expiredList.appendChild(item);
                    });
                } else {
                    expiredList.innerHTML = '';
                    expiredList.classList.add('d-none');
                    if (noExpired) noExpired.classList.remove('d-none');
                }
            }
        }
    } catch (e) {
        console.error("Gagal load alerts:", e);
    }

    // 4. Charts Data
    try {
        const chartsResp = await window.apiGet('dashboard.php?action=charts');
        if (chartsResp && chartsResp.status === 'success' && typeof Chart !== 'undefined') {
            const charts = chartsResp.data;

            // CHART 1: 7-Day Sales Trend (Line Chart)
            const salesCanvas = document.getElementById('salesChart');
            if (salesCanvas && charts.sales_7days && charts.sales_7days.length > 0) {
                const salesCtx = salesCanvas.getContext('2d');
                const salesLabels = charts.sales_7days.map(d => {
                    const dateObj = new Date(d.date);
                    return dateObj.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
                });
                const salesData = charts.sales_7days.map(d => parseFloat(d.total) || 0);

                if (chartSales) chartSales.destroy();
                chartSales = new Chart(salesCtx, {
                    type: 'line',
                    data: {
                        labels: salesLabels,
                        datasets: [{
                            label: 'Penjualan (Rp)',
                            data: salesData,
                            borderColor: '#1e3a8a',
                            backgroundColor: 'rgba(30, 58, 138, 0.1)',
                            borderWidth: 3,
                            fill: true,
                            tension: 0.3,
                            pointBackgroundColor: '#1e3a8a',
                            pointRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: (ctx) => ` ${window.formatRupiah ? window.formatRupiah(ctx.raw) : 'Rp ' + ctx.raw.toLocaleString('id-ID')}`
                                }
                            }
                        },
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: {
                                    callback: (val) => window.formatRupiah ? window.formatRupiah(val) : val
                                }
                            }
                        }
                    }
                });
            }

            // CHART 2: Top Stock Distribution (Doughnut Chart)
            const stockCanvas = document.getElementById('stockProportionChart');
            if (stockCanvas && charts.top5_stock && charts.top5_stock.length > 0) {
                const stockLabels = charts.top5_stock.map(p => p.nama);
                const stockValues = charts.top5_stock.map(p => parseInt(p.stok) || 0);
                const colors = ['#1e3a8a', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

                if (chartStock) chartStock.destroy();
                chartStock = new Chart(stockCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: stockLabels,
                        datasets: [{
                            data: stockValues,
                            backgroundColor: colors,
                            borderWidth: 0,
                            hoverOffset: 8
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                position: 'bottom',
                                labels: { boxWidth: 10, usePointStyle: true, padding: 10, font: { size: 9 } }
                            },
                            tooltip: {
                                callbacks: {
                                    label: (ctx) => ` ${ctx.label}: ${ctx.raw} pcs`
                                }
                            }
                        }
                    }
                });
            }

            // CHART 3: Top 5 Best-Selling Products (Bar Chart)
            const topProductsCanvas = document.getElementById('topProductsChart');
            if (topProductsCanvas && charts.top5_sold && charts.top5_sold.length > 0) {
                if (chartTopProds) chartTopProds.destroy();
                chartTopProds = new Chart(topProductsCanvas, {
                    type: 'bar',
                    data: {
                        labels: charts.top5_sold.map(p => p.nama),
                        datasets: [{
                            label: 'Qty Terjual',
                            data: charts.top5_sold.map(p => parseInt(p.qty) || 0),
                            backgroundColor: 'rgba(16, 185, 129, 0.7)',
                            borderColor: '#10b981',
                            borderWidth: 1,
                            borderRadius: 6
                        }]
                    },
                    options: {
                        indexAxis: 'y',
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: { x: { beginAtZero: true } }
                    }
                });
            }

            // CHART 4: Peak Hours
            const hourlyCanvas = document.getElementById('hourlyTrendsChart');
            if (hourlyCanvas && charts.peak_hours) {
                if (chartHourly) chartHourly.destroy();
                chartHourly = new Chart(hourlyCanvas, {
                    type: 'line',
                    data: {
                        labels: Array.from({ length: 24 }, (_, i) => `${i}:00`),
                        datasets: [{
                            label: 'Jumlah Transaksi',
                            data: charts.peak_hours,
                            borderColor: '#f59e0b',
                            backgroundColor: 'rgba(245, 158, 11, 0.15)',
                            fill: true,
                            tension: 0.4,
                            pointRadius: 2
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
                    }
                });
            }
        }
    } catch (e) {
        console.error("Gagal load charts:", e);
    }

    // 5. Recent Activity Feed
    try {
        await renderRecentActivity();
    } catch (e) {
        console.error("Gagal load recent activity:", e);
    }

    // 6. Financial Health
    if (role === 'admin') {
        try {
            await updateFinancialHealth();
        } catch (e) {
            console.error("Gagal load financial health:", e);
        }
    }
};

async function updateFinancialHealth() {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    
    const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const monthLabel = document.getElementById('financial-month-label');
    if (monthLabel) monthLabel.innerText = `${monthNames[now.getMonth()]} ${currentYear}`;

    try {
        const healthResp = await window.apiGet(`dashboard.php?action=financial_health&month=${currentMonth}&year=${currentYear}`);
        if (healthResp && healthResp.status === 'success') {
            const h = healthResp.data;
            const omzet = parseFloat(h.omzet) || 0;
            const hpp = parseFloat(h.hpp) || 0;
            const beban = parseFloat(h.beban) || 0;
            const labaBersih = parseFloat(h.laba_bersih) || 0;

            const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = window.formatRupiah ? window.formatRupiah(val) : 'Rp ' + val.toLocaleString('id-ID'); };
            setTxt('health-omzet', omzet);
            setTxt('health-hpp', hpp);
            setTxt('health-beban', beban);
            setTxt('health-net-profit', labaBersih);
            setTxt('health-laba-bersih', labaBersih);

            const ratioHpp = omzet > 0 ? ((hpp / omzet) * 100).toFixed(1) : 0;
            const ratioBeban = omzet > 0 ? ((beban / omzet) * 100).toFixed(1) : 0;
            const ratioNet = omzet > 0 ? ((labaBersih / omzet) * 100).toFixed(1) : 0;

            const setPct = (id, pct) => { const el = document.getElementById(id); if (el) el.innerText = `${pct}%`; };
            setPct('ratio-hpp-percent', ratioHpp);
            setPct('ratio-beban-percent', ratioBeban);
            setPct('ratio-net-percent', ratioNet);
        }
    } catch (e) {
        console.error("Error loading financial health:", e);
    }
}

async function renderRecentActivity() {
    const activityList = document.getElementById('activity-feed-list');
    if (!activityList) return;

    try {
        const recentResp = await window.apiGet('dashboard.php?action=recent');
        if (recentResp && recentResp.status === 'success') {
            const sorted = recentResp.data || [];
            
            if (sorted.length === 0) {
                activityList.innerHTML = '<div class="text-center py-4 text-muted small">Belum ada transaksi terekam.</div>';
                return;
            }

            activityList.innerHTML = '';
            sorted.forEach(t => {
                const timePart = t.tanggal ? t.tanggal.split(' ')[1] : '';
                const timeFormatted = timePart ? timePart.substring(0, 5) : 'Baru Saja';
                const total = parseFloat(t.total) || 0;
                
                const item = document.createElement('div');
                item.className = 'activity-item mb-3 pb-2 border-bottom';
                item.innerHTML = `
                    <div class="d-flex justify-content-between align-items-start mb-1">
                        <span class="activity-time text-danger fw-bold small">${timeFormatted}</span>
                        <span class="badge bg-success bg-opacity-10 text-success" style="font-size:0.65rem;">LUNAS</span>
                    </div>
                    <div class="fw-bold text-dark small">Penjualan #TRS-${t.id || 'N/A'} - <span class="text-muted">${t.member_nama || 'Umum'}</span></div>
                    <div class="text-muted x-small">Nilai: <strong class="text-dark">${window.formatRupiah ? window.formatRupiah(total) : 'Rp ' + total.toLocaleString('id-ID')}</strong> (${t.metode || 'Tunai'})</div>
                `;
                activityList.appendChild(item);
            });
        }
    } catch (e) {
        console.error("Error loading recent activity:", e);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDashboard);
} else {
    initDashboard();
}
