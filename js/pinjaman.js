let allLoans = [];
let currentStatusFilter = '';

const statusBadge = (status) => {
    const map = {
        pending: '<span class="badge bg-warning text-dark">Pending</span>',
        active: '<span class="badge bg-primary">Aktif</span>',
        paid_off: '<span class="badge bg-success">Lunas</span>',
        rejected: '<span class="badge bg-danger">Ditolak</span>',
        approved: '<span class="badge bg-info">Disetujui</span>'
    };
    return map[status] || `<span class="badge bg-secondary">${status}</span>`;
};

async function loadMembersDropdown() {
    const sel = document.getElementById('loan-member');
    if (!sel) return;
    const res = await window.apiGet('member.php');
    if (res.status === 'success' && Array.isArray(res.data)) {
        sel.innerHTML = '<option value="">-- Pilih Anggota Karyawan --</option>' +
            res.data.filter(m => (m.status_karyawan || 'aktif') === 'aktif')
                .map(m => `<option value="${m.id}">${m.nama} (${m.nip || m.nik}${m.departemen ? ' - ' + m.departemen : ''})</option>`)
                .join('');
    }
}

async function updateSimulation() {
    const nominal = parseFloat(document.getElementById('loan-nominal')?.value) || 0;
    const tenor = parseInt(document.getElementById('loan-tenor')?.value) || 1;
    const bunga = parseFloat(document.getElementById('loan-bunga')?.value) || 0;
    const jenis = document.getElementById('loan-jenis')?.value || 'flat';
    if (nominal <= 0) return;

    const res = await window.apiGet(`pinjaman.php?action=simulate&nominal=${nominal}&tenor=${tenor}&bunga=${bunga}&jenis=${jenis}`);
    if (res.status === 'success' && res.data) {
        document.getElementById('sim-angsuran').textContent = `${formatRupiah(res.data.angsuran_per_bulan)} / bln`;
        document.getElementById('sim-bunga').textContent = formatRupiah(res.data.total_bunga);
        document.getElementById('sim-total').textContent = formatRupiah(res.data.total_bayar);
    }
}

async function loadLoans() {
    const res = await window.apiGet('pinjaman.php');
    if (res.status === 'success') {
        allLoans = res.data || [];
        const s = res.summary || {};
        document.getElementById('sum-active-count').textContent = s.active_count || 0;
        document.getElementById('sum-active-nominal').textContent = formatRupiah(s.total_pinjaman_aktif || 0);
        document.getElementById('sum-sisa-pokok').textContent = formatRupiah(s.total_sisa_pokok || 0);
        document.getElementById('sum-pending-count').textContent = s.pending_count || 0;
        document.getElementById('sum-paidoff-count').textContent = s.paid_off_count || 0;
        renderLoans();
    }
}

function renderLoans() {
    const q = (document.getElementById('loan-search')?.value || '').toLowerCase();
    const filtered = allLoans.filter(l => {
        if (currentStatusFilter && l.status !== currentStatusFilter) return false;
        if (q && !(l.member_nama || '').toLowerCase().includes(q) && !(l.kode_pinjaman || '').toLowerCase().includes(q) && !(l.nip || '').toLowerCase().includes(q)) return false;
        return true;
    });

    const tbody = document.getElementById('loans-tbody');
    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">Belum ada data pinjaman.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(l => `
        <tr>
            <td class="ps-4 fw-bold font-monospace small">${l.kode_pinjaman}</td>
            <td>
                <div class="fw-bold">${l.member_nama}</div>
                <div class="small text-muted">${l.nip || l.nik}${l.departemen ? ' • ' + l.departemen : ''}</div>
            </td>
            <td class="fw-bold">${formatRupiah(l.nominal)}</td>
            <td class="small">${l.tenor_bulan} bln (${l.bunga_persen}% ${l.jenis_bunga})</td>
            <td class="fw-semibold text-primary">${formatRupiah(l.angsuran_per_bulan)}</td>
            <td class="fw-bold text-danger">${formatRupiah(l.sisa_tagihan)}</td>
            <td>${statusBadge(l.status)}</td>
            <td class="text-end pe-4">
                <button class="btn btn-sm btn-outline-primary rounded-pill px-3" onclick="openLoanDetail(${l.id})">
                    <i class="fas fa-eye me-1"></i>Detail
                </button>
            </td>
        </tr>
    `).join('');
}

window.filterLoans = (status, btn) => {
    currentStatusFilter = status;
    document.querySelectorAll('.btn-group .btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderLoans();
};

window.openLoanDetail = async (id) => {
    const res = await window.apiGet(`pinjaman.php?id=${id}`);
    if (res.status !== 'success' || !res.data) return alert(res.message || 'Gagal memuat detail');
    const l = res.data;

    document.getElementById('detail-kode').textContent = `${l.kode_pinjaman} (${l.status.toUpperCase()})`;
    document.getElementById('detail-member').textContent = `${l.member_nama} • NIP: ${l.nip || '-'} • ${l.departemen || '-'}`;

    let html = `
        <div class="row g-2 mb-3">
            <div class="col-4"><div class="p-2 bg-light rounded">Nominal<br><b>${formatRupiah(l.nominal)}</b></div></div>
            <div class="col-4"><div class="p-2 bg-light rounded">Total Bayar<br><b>${formatRupiah(l.total_bayar)}</b></div></div>
            <div class="col-4"><div class="p-2 bg-light rounded">Sisa Tagihan<br><b class="text-danger">${formatRupiah(l.sisa_tagihan)}</b></div></div>
        </div>
        <p class="small text-muted mb-3">Keperluan: <b>${l.keperluan || '-'}</b></p>
    `;

    if (l.angsuran && l.angsuran.length) {
        html += `
            <div class="table-responsive">
                <table class="table table-sm align-middle">
                    <thead class="table-light">
                        <tr><th>Ke</th><th>Jatuh Tempo</th><th>Pokok</th><th>Bunga</th><th>Total</th><th>Status</th><th>Aksi</th></tr>
                    </thead>
                    <tbody>
                        ${l.angsuran.map(a => `
                            <tr>
                                <td>#${a.angsuran_ke}</td>
                                <td>${a.jatuh_tempo}</td>
                                <td>${formatRupiah(a.pokok)}</td>
                                <td>${formatRupiah(a.bunga)}</td>
                                <td class="fw-bold">${formatRupiah(a.total_angsuran)}</td>
                                <td>${a.status === 'lunas' ? `<span class="badge bg-success">Lunas (${a.metode_bayar})</span>` : '<span class="badge bg-secondary">Belum</span>'}</td>
                                <td>
                                    ${a.status === 'belum' ? `<button class="btn btn-xs btn-success py-0 px-2" onclick="payInstallment(${a.id}, ${l.id})">Bayar</button>` : '-'}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    document.getElementById('detail-body').innerHTML = html;

    let footer = '<button type="button" class="btn btn-light" data-bs-dismiss="modal">Tutup</button>';
    if (l.status === 'pending') {
        footer = `
            <button type="button" class="btn btn-outline-danger" onclick="rejectLoan(${l.id})">Tolak</button>
            <button type="button" class="btn btn-success fw-bold" onclick="approveLoan(${l.id})"><i class="fas fa-check me-1"></i>Setujui & Cairkan</button>
        `;
    } else if (l.status === 'active') {
        footer = `
            <button type="button" class="btn btn-warning fw-bold" onclick="payoffLoan(${l.id})">Pelunasan Dipercepat</button>
            <button type="button" class="btn btn-light" data-bs-dismiss="modal">Tutup</button>
        `;
    }
    document.getElementById('detail-footer').innerHTML = footer;

    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalLoanDetail')).show();
};

window.approveLoan = async (id) => {
    if (!confirm('Setujui & cairkan pinjaman ini? Jadwal angsuran akan otomatis dibuat.')) return;
    const res = await window.apiPost(`pinjaman.php?action=approve&id=${id}`, {});
    if (res.status === 'success') {
        window.showToast('Pinjaman disetujui!');
        await loadLoans();
        await window.openLoanDetail(id);
    } else alert(res.message);
};

window.rejectLoan = async (id) => {
    const catatan = prompt('Alasan penolakan:') || 'Ditolak pengurus';
    const res = await window.apiPost(`pinjaman.php?action=reject&id=${id}`, { catatan });
    if (res.status === 'success') {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('modalLoanDetail')).hide();
        await loadLoans();
    } else alert(res.message);
};

window.payInstallment = async (installmentId, loanId) => {
    const metode = prompt('Metode pembayaran (Tunai / Transfer / Potong Gaji):', 'Tunai');
    if (!metode) return;
    const res = await window.apiPost('pinjaman.php?action=pay_installment', { installment_id: installmentId, metode_bayar: metode });
    if (res.status === 'success') {
        window.showToast('Angsuran berhasil dibayar!');
        await loadLoans();
        await window.openLoanDetail(loanId);
    } else alert(res.message);
};

window.payoffLoan = async (id) => {
    if (!confirm('Lunasi seluruh sisa angsuran pinjaman ini sekarang?')) return;
    const res = await window.apiPost(`pinjaman.php?action=payoff&id=${id}`, { metode_bayar: 'Tunai' });
    if (res.status === 'success') {
        window.showToast('Pinjaman dilunasi!');
        bootstrap.Modal.getOrCreateInstance(document.getElementById('modalLoanDetail')).hide();
        await loadLoans();
    } else alert(res.message);
};

document.addEventListener('DOMContentLoaded', () => {
    loadMembersDropdown();
    loadLoans();
    updateSimulation();

    ['loan-nominal', 'loan-tenor', 'loan-bunga', 'loan-jenis'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', updateSimulation);
        document.getElementById(id)?.addEventListener('change', updateSimulation);
    });

    document.getElementById('loan-search')?.addEventListener('input', renderLoans);

    document.getElementById('form-pinjaman')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            member_id: document.getElementById('loan-member').value,
            nominal: document.getElementById('loan-nominal').value,
            tenor_bulan: document.getElementById('loan-tenor').value,
            bunga_persen: document.getElementById('loan-bunga').value,
            jenis_bunga: document.getElementById('loan-jenis').value,
            keperluan: document.getElementById('loan-keperluan').value
        };
        const res = await window.apiPost('pinjaman.php', payload);
        if (res.status === 'success') {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('modalPinjaman')).hide();
            window.showToast('Pengajuan pinjaman berhasil dikirim!');
            await loadLoans();
        } else {
            alert(res.message || 'Gagal mengajukan pinjaman');
        }
    });
});
