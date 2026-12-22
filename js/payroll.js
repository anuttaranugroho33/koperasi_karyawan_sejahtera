let currentPayrollData = null;

const BULAN_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function initPeriodSelectors() {
    const now = new Date();
    const selB = document.getElementById('pay-bulan');
    const selT = document.getElementById('pay-tahun');

    selB.innerHTML = BULAN_NAMES.map((name, idx) =>
        `<option value="${idx + 1}" ${idx + 1 === now.getMonth() + 1 ? 'selected' : ''}>${name}</option>`
    ).join('');

    const curYear = now.getFullYear();
    let yearsHtml = '';
    for (let y = curYear - 1; y <= curYear + 2; y++) {
        yearsHtml += `<option value="${y}" ${y === curYear ? 'selected' : ''}>${y}</option>`;
    }
    selT.innerHTML = yearsHtml;

    selB.addEventListener('change', loadPayroll);
    selT.addEventListener('change', loadPayroll);
}

async function loadPayroll() {
    const bulan = document.getElementById('pay-bulan').value;
    const tahun = document.getElementById('pay-tahun').value;

    const res = await window.apiGet(`payroll.php?bulan=${bulan}&tahun=${tahun}`);
    if (res.status !== 'success') {
        alert(res.message || 'Gagal memuat data potong gaji.');
        return;
    }

    currentPayrollData = res;
    const totals = res.totals || {};
    document.getElementById('tot-wajib').textContent = formatRupiah(totals.simpanan_wajib || 0);
    document.getElementById('tot-angsuran').textContent = formatRupiah(totals.angsuran_pinjaman || 0);
    document.getElementById('tot-kredit').textContent = formatRupiah(totals.kredit_toko || 0);
    document.getElementById('tot-all').textContent = formatRupiah(totals.total_potongan || 0);

    const banner = document.getElementById('payroll-status-banner');
    const btnConfirm = document.getElementById('btn-confirm-payroll');
    if (res.batch_status === 'confirmed') {
        banner.className = 'alert alert-success mb-4';
        banner.innerHTML = `<i class="fas fa-check-circle me-2"></i>Potong gaji periode <b>${BULAN_NAMES[bulan - 1]} ${tahun}</b> sudah dikonfirmasi & dibukukan.`;
        banner.classList.remove('d-none');
        btnConfirm.disabled = true;
        btnConfirm.innerHTML = '<i class="fas fa-check me-1"></i>Sudah Dikonfirmasi';
    } else {
        banner.className = 'alert alert-warning mb-4';
        banner.innerHTML = `<i class="fas fa-info-circle me-2"></i>Mode <b>Draft / Pratinjau</b>. Ekspor CSV untuk HRD, lalu klik <b>Konfirmasi Potong Gaji</b> setelah pemotongan gaji diproses.`;
        banner.classList.remove('d-none');
        btnConfirm.disabled = !(res.items && res.items.length);
        btnConfirm.innerHTML = '<i class="fas fa-check-double me-1"></i>Konfirmasi Potong Gaji';
    }

    const tbody = document.getElementById('payroll-tbody');
    const items = res.items || [];
    if (!items.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">Tidak ada tagihan potong gaji pada periode ini.</td></tr>';
        return;
    }

    tbody.innerHTML = items.map(it => `
        <tr>
            <td class="ps-4 font-monospace small">${it.nip !== '-' ? it.nip : it.nik}</td>
            <td class="fw-bold">${it.nama}</td>
            <td>${it.departemen || '-'}</td>
            <td class="text-end">${formatRupiah(it.simpanan_wajib)}</td>
            <td class="text-end">${formatRupiah(it.angsuran_pinjaman)}</td>
            <td class="text-end">${formatRupiah(it.kredit_toko)}</td>
            <td class="text-end fw-bold text-danger">${formatRupiah(it.total_potongan)}</td>
            <td class="text-center pe-4">
                ${it.status === 'paid' ? '<span class="badge bg-success">Lunas</span>' : '<span class="badge bg-warning text-dark">Draft</span>'}
            </td>
        </tr>
    `).join('');
}

window.confirmPayroll = async () => {
    const bulan = document.getElementById('pay-bulan').value;
    const tahun = document.getElementById('pay-tahun').value;
    if (!confirm(`Konfirmasi potong gaji periode ${BULAN_NAMES[bulan - 1]} ${tahun}? Simpanan wajib, angsuran pinjaman, dan kredit toko akan langsung ditandai lunas.`)) return;

    const res = await window.apiPost('payroll.php?action=confirm', { bulan, tahun });
    if (res.status === 'success') {
        window.showToast('Potong gaji berhasil dikonfirmasi!');
        await loadPayroll();
    } else {
        alert(res.message || 'Gagal mengonfirmasi potong gaji');
    }
};

window.exportPayrollCsv = () => {
    if (!currentPayrollData || !currentPayrollData.items || !currentPayrollData.items.length) {
        return alert('Tidak ada data untuk diekspor.');
    }
    const bulan = document.getElementById('pay-bulan').value;
    const tahun = document.getElementById('pay-tahun').value;
    const header = ['NIP', 'NIK', 'Nama Karyawan', 'Departemen', 'Simpanan Wajib', 'Angsuran Pinjaman', 'Kredit Toko', 'Total Potongan', 'Status'];
    const rows = currentPayrollData.items.map(it => [
        it.nip || '', it.nik || '', `"${(it.nama || '').replace(/"/g, '""')}"`,
        `"${(it.departemen || '').replace(/"/g, '""')}"`,
        it.simpanan_wajib, it.angsuran_pinjaman, it.kredit_toko, it.total_potongan, it.status
    ]);
    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Potong_Gaji_${tahun}_${String(bulan).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
};

document.addEventListener('DOMContentLoaded', () => {
    initPeriodSelectors();
    loadPayroll();
});
