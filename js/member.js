// Anggota Management for KKMP

const memberTableBody = document.getElementById('member-table-body');
const formMember = document.getElementById('form-member');
const idField = document.getElementById('member-id');
const modalMember = () => bootstrap.Modal.getOrCreateInstance(document.getElementById('modalAnggota'));
const modalSimpanan = () => bootstrap.Modal.getOrCreateInstance(document.getElementById('modalSimpanan'));

window.renderMembers = async () => {
    let list = [];
    try {
        const res = await window.apiGet('member.php');
        if (res && res.status === 'success') {
            list = res.data;
        }
    } catch (e) {
        console.error("Failed to load members:", e);
    }
    
    if (memberTableBody) memberTableBody.innerHTML = '';

    if (!list || list.length === 0) {
        if (memberTableBody) memberTableBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4"><i class="fas fa-users fa-2x mb-2 d-block opacity-25"></i>Belum ada data anggota. Klik "Tambah Anggota Baru" atau gunakan "Impor Excel".</td></tr>';
        return;
    }

    let countL = 0;
    let countP = 0;

    list.forEach((m, index) => {
        const tr = document.createElement('tr');
        tr.className = 'animate-fade';
        tr.style.animationDelay = `${index * 0.05}s`;
        
        const gender = m.gender || 'L'; // Default L if not set
        if (gender === 'L') countL++; else countP++;

        tr.innerHTML = `
            <td class="text-center text-muted small">${index + 1}</td>
            <td><span class="font-monospace text-secondary fw-semibold bg-light px-2 py-1 rounded border border-light-subtle" style="font-size: 0.85rem; letter-spacing: 0.5px;">${m.nik || '-'}</span></td>
            <td><span class="fw-bold text-dark" style="font-size: 0.95rem; display: inline-block;">${m.nama || '-'}</span></td>
            <td class="text-center">
                <span class="badge ${gender === 'L' ? 'bg-info' : 'bg-danger'} bg-opacity-10 ${gender === 'L' ? 'text-info' : 'text-danger'} rounded-pill px-3">
                    <i class="fas ${gender === 'L' ? 'fa-mars' : 'fa-venus'} me-1"></i>${gender === 'L' ? 'L' : 'P'}
                </span>
            </td>
            <td><a href="https://wa.me/${m.telp}" target="_blank" class="text-decoration-none text-success"><i class="fab fa-whatsapp me-1"></i>${m.telp || '-'}</a></td>
            <td><span class="badge bg-success px-3 py-2">${m.poin || 0} Poin</span></td>
            <td class="text-center">
                <div class="action-container">
                    <button class="btn-action-table btn-simpanan" onclick="kelolaSimpanan('${m.id}')" title="Kelola Simpanan">
                        <i class="fas fa-piggy-bank"></i>
                    </button>
                    <button class="btn-action-table btn-portal" onclick="window.bukaPortalMandiri('${m.id}')" title="Portal Mandiri Anggota" style="background-color: #f1f4f9; color: #1a73e8;">
                        <i class="fas fa-external-link-alt"></i>
                    </button>
                    <button class="btn-action-table btn-edit" onclick="editAnggota('${m.id}')" title="Edit Profil">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-action-table btn-card" onclick="renderMemberCard('${m.id}')" title="Kartu Anggota">
                        <i class="fas fa-id-card"></i>
                    </button>
                    <button class="btn-action-table btn-delete" onclick="deleteAnggota('${m.id}')" title="Hapus">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        if (memberTableBody) memberTableBody.appendChild(tr);
    });

    // Update Statistics
    const elTotal = document.getElementById('stat-total-anggota');
    const elL = document.getElementById('stat-laki-laki');
    const elP = document.getElementById('stat-perempuan');

    if (elTotal) elTotal.innerText = `${list.length} Orang`;
    if (elL) elL.innerText = `${countL} Orang`;
    if (elP) elP.innerText = `${countP} Orang`;
};

const renderMembers = window.renderMembers;

window.toggleMonthlyInput = async () => {
    const jenis = document.getElementById('simpanan-jenis').value;
    const container = document.getElementById('container-bulan-wajib');
    
    let settings = {};
    try {
        const res = await window.apiGet('settings.php');
        if (res && res.status === 'success') {
            settings = res.data;
        }
    } catch (e) { console.error(e); }

    if (jenis === 'wajib') {
        container.classList.remove('d-none');
        document.getElementById('simpanan-nominal').value = settings.wajib_default || 50000;
    } else if (jenis === 'pokok') {
        container.classList.remove('d-none');
        document.getElementById('simpanan-nominal').value = settings.pokok_default || 100000;
    } else {
        container.classList.add('d-none');
        document.getElementById('simpanan-nominal').value = '';
    }
};

window.toggleSimpananUI = () => {
    const aksi = document.getElementById('simpanan-aksi').value;
    const btn = document.getElementById('btn-save-simpanan');
    if (aksi === 'tarik') {
        btn.classList.replace('btn-warning', 'btn-danger');
        btn.innerText = 'Tarik Saldo (-)';
    } else {
        btn.classList.replace('btn-danger', 'btn-warning');
        btn.innerText = 'Setor Saldo (+)';
    }
};

window.kelolaSimpanan = async (id) => {
    try {
        const res = await window.apiGet(`member.php?id=${id}`);
        if (!res || res.status !== 'success') return;
        const m = res.data;

        document.getElementById('simpanan-id-anggota').value = m.id;
        document.getElementById('simpanan-nama-anggota').innerText = m.nama;
        
        document.getElementById('saldo-pokok').innerText = window.formatRupiah(m.simpanan_pokok || 0);
        document.getElementById('saldo-wajib').innerText = window.formatRupiah(m.simpanan_wajib || 0);
        document.getElementById('saldo-sukarela').innerText = window.formatRupiah(m.simpanan_sukarela || 0);

        populateYearDropdown();

        const now = new Date();
        document.getElementById('simpanan-bulan').value = now.getMonth() + 1;
        document.getElementById('view-tahun-kendali').value = now.getFullYear();
        window.setSimpananTahun(now.getFullYear());

        await renderKartuKendali();
        await renderRiwayatSimpanan(id);
        
        document.getElementById('edit-log-id').value = '';
        document.getElementById('btn-save-simpanan').innerText = 'SETOR';
        document.getElementById('btn-save-simpanan').classList.replace('btn-primary', 'btn-warning');
        
        modalSimpanan().show();
    } catch (e) {
        console.error("Gagal membuka kelola simpanan:", e);
        alert("Terjadi kesalahan saat memuat data simpanan anggota: " + e.message);
    }
};

window.recalculateBalance = async (memberId) => {
    if (!memberId) memberId = document.getElementById('simpanan-id-anggota')?.value;
    if (!memberId) return;

    try {
        const btn = document.querySelector("button[onclick*='recalculateBalance']");
        const oldHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i> MENYINKRONKAN...';
            btn.disabled = true;
        }

        const res = await window.apiPost(`simpanan.php?action=recalculate&member_id=${memberId}`);
        if (res && res.status === 'success') {
            await window.kelolaSimpanan(memberId);
            if (window.renderMembers) await window.renderMembers();
            alert("Rincian mutasi simpanan berhasil diselaraskan!");
        } else {
            alert(res.message || "Gagal sinkron saldo.");
        }
        if (btn) {
            btn.innerHTML = oldHtml;
            btn.disabled = false;
        }
    } catch (e) {
        console.error(e);
        alert("Gagal sinkron saldo: " + e.message);
    }
};

function populateYearDropdown() {
    const selector = document.getElementById('view-tahun-kendali');
    if (!selector) return;
    
    const oldVal = selector.value;
    
    const now = new Date();
    const currentYear = now.getFullYear();
    const startYear = 2025; 
    const endYear = Math.max(currentYear + 1, 2030); 

    selector.innerHTML = '';
    for (let y = endYear; y >= startYear; y--) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.innerText = y;
        selector.appendChild(opt);
    }
    
    if (oldVal) selector.value = oldVal;
    else selector.value = currentYear;
}

window.renderKartuKendali = async () => {
    const id = document.getElementById('simpanan-id-anggota').value;
    const yearSelect = document.getElementById('view-tahun-kendali');
    const grid = document.getElementById('monthly-control-grid');
    if (!grid) return;

    let allLogs = [];
    try {
        const res = await window.apiGet(`simpanan.php?member_id=${id}`);
        if (res && res.status === 'success') {
            allLogs = res.data || [];
        }
    } catch (e) { console.error(e); }

    const wajibLogs = allLogs.filter(l => l.jenis === 'wajib' && l.aksi === 'setor');

    // Group logs by year
    const yearStats = {};
    wajibLogs.forEach(l => {
        const y = l.tahun || 2026;
        if (!yearStats[y]) yearStats[y] = { count: 0, total: 0, months: {} };
        if (l.bulan && l.bulan > 0) {
            yearStats[y].count++;
            yearStats[y].months[l.bulan] = (yearStats[y].months[l.bulan] || 0) + parseFloat(l.nominal);
        }
        yearStats[y].total += parseFloat(l.nominal);
    });

    // Auto-select year with records if current selected year is empty
    let selectedYear = parseInt(yearSelect ? yearSelect.value : new Date().getFullYear());
    if ((!yearStats[selectedYear] || yearStats[selectedYear].count === 0) && yearStats[2025] && yearStats[2025].count > 0) {
        selectedYear = 2025;
        if (yearSelect) yearSelect.value = 2025;
    }

    const currentYearStats = yearStats[selectedYear] || { count: 0, total: 0, months: {} };

    // Render year navigation pills on top of grid if container exists or prepend to grid
    const bulanNames = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"];
    const bulanLong = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

    grid.innerHTML = '';

    // Quick Year Switcher Bar
    const yearBar = document.createElement('div');
    yearBar.className = 'col-12 mb-3';
    yearBar.innerHTML = `
        <div class="d-flex flex-wrap gap-2 align-items-center justify-content-between p-2 bg-white rounded-3 border">
            <div class="d-flex gap-2 align-items-center">
                <span class="small fw-bold text-muted me-1"><i class="fas fa-history me-1"></i>Pilih Periode:</span>
                <button type="button" class="btn btn-sm ${selectedYear === 2025 ? 'btn-danger fw-bold' : 'btn-outline-secondary'} rounded-pill px-3" onclick="window.switchKendaliYear(2025)">
                    Tahun 2025 ${yearStats[2025] ? `(${yearStats[2025].count} Bulan - ${window.formatRupiah(yearStats[2025].total)})` : ''}
                </button>
                <button type="button" class="btn btn-sm ${selectedYear === 2026 ? 'btn-danger fw-bold' : 'btn-outline-secondary'} rounded-pill px-3" onclick="window.switchKendaliYear(2026)">
                    Tahun 2026 ${yearStats[2026] ? `(${yearStats[2026].count} Bulan - ${window.formatRupiah(yearStats[2026].total)})` : ''}
                </button>
            </div>
            <div class="small fw-bold text-success">
                <i class="fas fa-check-circle me-1"></i>Total Lunas Tahun ${selectedYear}: ${currentYearStats.count} Bulan (${window.formatRupiah(currentYearStats.total)})
            </div>
        </div>
    `;
    grid.appendChild(yearBar);

    bulanNames.forEach((name, i) => {
        const monthNum = i + 1;
        const paidAmount = currentYearStats.months[monthNum] || 0;
        const isPaid = paidAmount > 0;
        
        const col = document.createElement('div');
        col.className = 'col-4 col-md-2';
        col.innerHTML = `
            <div class="p-2 border rounded-3 ${isPaid ? 'bg-success text-white border-success' : 'bg-white text-muted'} shadow-sm small fw-bold transition-all h-100 d-flex flex-column justify-content-between" 
                 ${!isPaid ? `onclick="window.quickInputWajib(${monthNum})"` : ''} 
                 style="${!isPaid ? 'cursor: pointer; border-style: dashed !important;' : ''}"
                 title="${isPaid ? `Lunas: ${bulanLong[monthNum]} ${selectedYear} - ${window.formatRupiah(paidAmount)}` : `Klik untuk bayar ${bulanLong[monthNum]} ${selectedYear}`}">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <span style="font-size: 0.8rem;">${name}</span>
                    <i class="${isPaid ? 'fas fa-check-circle text-white' : 'far fa-circle text-muted'}"></i>
                </div>
                <div class="text-truncate" style="font-size: 0.72rem; ${isPaid ? 'color: rgba(255,255,255,0.9);' : 'color: #94a3b8;'}">
                    ${isPaid ? window.formatRupiah(paidAmount) : '+ Bayar'}
                </div>
            </div>
        `;
        grid.appendChild(col);
    });
};

window.switchKendaliYear = async (year) => {
    const yearSelect = document.getElementById('view-tahun-kendali');
    if (yearSelect) yearSelect.value = year;
    await window.renderKartuKendali();
};

window.setSimpananTahun = (tahun) => {
    const sel = document.getElementById('simpanan-tahun');
    if (!sel || !tahun) return;
    const t = String(tahun);
    if (![...sel.options].some(o => o.value === t)) {
        sel.add(new Option(t, t));
    }
    sel.value = t;
};

window.quickInputWajib = async (bulan) => {
    const jenisSelect = document.getElementById('simpanan-jenis');
    const bulanSelect = document.getElementById('simpanan-bulan');
    const nominalInput = document.getElementById('simpanan-nominal');
    
    jenisSelect.value = 'wajib';
    await window.toggleMonthlyInput(); 
    bulanSelect.value = bulan;
    window.setSimpananTahun(document.getElementById('view-tahun-kendali').value);
    
    let settings = {};
    try {
        const res = await window.apiGet('settings.php');
        if (res && res.status === 'success') settings = res.data;
    } catch (e) { console.error(e); }
    
    nominalInput.value = settings.wajib_default || 50000;
    nominalInput.focus();
};

window.setorSimpanan = async () => {
    const id = document.getElementById('simpanan-id-anggota').value;
    const editId = document.getElementById('edit-log-id').value;
    const aksi = document.getElementById('simpanan-aksi').value; 
    const jenis = document.getElementById('simpanan-jenis').value;
    const nominal = parseInt(document.getElementById('simpanan-nominal').value);
    const bulan = document.getElementById('simpanan-bulan').value;
    const tahun = document.getElementById('simpanan-tahun').value;
    const keterangan = document.getElementById('simpanan-keterangan').value;

    if (!nominal || nominal <= 0) {
        alert('Masukkan nominal yang valid.');
        return;
    }

    const pakaiPeriode = (jenis === 'wajib' || jenis === 'pokok');

    try {
        const payload = {
            member_id: id,
            aksi: aksi,
            jenis: jenis,
            nominal: nominal,
            bulan: pakaiPeriode ? parseInt(bulan) : null,
            tahun: pakaiPeriode ? parseInt(tahun) : null,
            keterangan: keterangan
        };

        if (editId) {
            const res = await window.apiPut(`simpanan.php?id=${editId}`, payload);
            if (res && res.status === 'success') {
                alert(`Revisi mutasi berhasil disimpan!`);
            } else {
                alert(res.message || 'Gagal menyimpan revisi.');
                return;
            }
        } else {
            const res = await window.apiPost('simpanan.php', payload);
            if (res && res.status === 'success') {
                window.writeLog('MUTASI_SIMPANAN', `${aksi.toUpperCase()} ${jenis.toUpperCase()} sebesar ${window.formatRupiah(nominal)}`);
                alert(`${aksi === 'setor' ? 'Setoran' : 'Penarikan'} ${jenis.toUpperCase()} berhasil disimpan!`);
            } else {
                alert(res.message || 'Gagal menyimpan mutasi.');
                return;
            }
        }

        document.getElementById('simpanan-nominal').value = '';
        document.getElementById('simpanan-keterangan').value = '';
        document.getElementById('edit-log-id').value = '';
        await kelolaSimpanan(id);
    } catch (e) {
        console.error(e);
        alert('Terjadi kesalahan saat menyimpan mutasi.');
    }
};

window.renderRiwayatSimpanan = async (id) => {
    const tbody = document.getElementById('savings-history-body');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="4" class="text-center py-3 text-muted"><i class="fas fa-spinner fa-spin me-2"></i>Memuat riwayat mutasi...</td></tr>';

    try {
        const res = await window.apiGet(`simpanan.php?member_id=${id}`);
        if (!res || res.status !== 'success' || !Array.isArray(res.data) || res.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-muted fst-italic">Belum ada riwayat mutasi tabungan tercatat.</td></tr>';
            return;
        }

        const logs = res.data; // Sorted by tanggal DESC
        const bulanLong = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

        tbody.innerHTML = logs.map(l => {
            const isSetor = l.aksi === 'setor';
            let detailTitle = '';
            if (l.jenis === 'wajib') {
                const bName = l.bulan && bulanLong[l.bulan] ? bulanLong[l.bulan] : (l.tahun ? `Tahun ${l.tahun}` : '');
                detailTitle = `Iuran ${bName} ${l.tahun || ''}`.trim();
            } else if (l.jenis === 'pokok') {
                const pName = l.bulan && bulanLong[l.bulan] ? `${bulanLong[l.bulan]} ${l.tahun || ''}`.trim() : '';
                detailTitle = pName ? `Simpanan Pokok Anggota (${pName})` : 'Simpanan Pokok Anggota';
            } else {
                detailTitle = 'Simpanan Sukarela';
            }

            const jenisBadge = `<span class="badge ${l.jenis === 'wajib' ? 'bg-success' : (l.jenis === 'pokok' ? 'bg-secondary' : 'bg-primary')} fw-bold me-1">${l.jenis.toUpperCase()}</span>`;
            const aksiBadge = `<span class="badge ${isSetor ? 'bg-success-subtle text-success border-success' : 'bg-danger-subtle text-danger border-danger'} border fw-bold me-2">${isSetor ? 'SETOR' : 'TARIK'}</span>`;
            
            const nominalFormatted = `${isSetor ? '+' : '-'} ${window.formatRupiah(l.nominal)}`;
            const nominalColor = isSetor ? 'text-success fw-bold' : 'text-danger fw-bold';
            const tgl = l.tanggal ? new Date(l.tanggal).toLocaleDateString('id-ID') : '-';

            return `
                <tr>
                    <td class="small text-muted align-middle">${tgl}</td>
                    <td class="align-middle">
                        <div class="d-flex align-items-center mb-1">
                            ${aksiBadge} ${jenisBadge} <span class="fw-bold small text-dark">${detailTitle}</span>
                        </div>
                        <div class="x-small text-muted fst-italic">"${l.keterangan || '-'}"</div>
                    </td>
                    <td class="text-end align-middle ${nominalColor}">${nominalFormatted}</td>
                    <td class="text-center align-middle">
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-primary btn-sm py-0 px-2" title="Edit Mutasi" onclick="window.editMutasiSimpanan(${l.id}, '${l.aksi}', '${l.jenis}', ${l.nominal}, ${l.bulan || 0}, ${l.tahun || new Date().getFullYear()}, '${(l.keterangan || '').replace(/'/g, "\\'")}')">
                                <i class="far fa-edit"></i>
                            </button>
                            <button class="btn btn-outline-danger btn-sm py-0 px-2" title="Hapus Mutasi" onclick="window.deleteMutasiSimpanan(${l.id}, ${id})">
                                <i class="far fa-trash-alt"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        console.error("Gagal memuat riwayat mutasi:", e);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-3 text-danger">Gagal memuat riwayat mutasi.</td></tr>';
    }
};

window.editMutasiSimpanan = (logId, aksi, jenis, nominal, bulan, tahun, keterangan) => {
    document.getElementById('edit-log-id').value = logId;
    document.getElementById('simpanan-aksi').value = aksi;
    document.getElementById('simpanan-jenis').value = jenis;
    document.getElementById('simpanan-nominal').value = nominal;
    document.getElementById('simpanan-keterangan').value = keterangan;

    if ((jenis === 'wajib' || jenis === 'pokok')) {
        document.getElementById('container-bulan-wajib').classList.remove('d-none');
        const now = new Date();
        document.getElementById('simpanan-bulan').value = bulan > 0 ? bulan : (now.getMonth() + 1);
        window.setSimpananTahun(tahun || now.getFullYear());
    } else {
        document.getElementById('container-bulan-wajib').classList.add('d-none');
    }

    const btn = document.getElementById('btn-save-simpanan');
    btn.innerText = 'SIMPAN REVISI';
    btn.classList.replace('btn-warning', 'btn-primary');
    document.getElementById('simpanan-nominal').focus();
};

window.deleteMutasiSimpanan = async (logId, memberId) => {
    if (!confirm("Apakah Anda yakin ingin menghapus catatan mutasi ini? Saldo anggota akan dikoreksi otomatis.")) {
        return;
    }
    try {
        const res = await window.apiDelete(`simpanan.php?id=${logId}`);
        if (res && res.status === 'success') {
            await window.kelolaSimpanan(memberId);
            if (window.renderMembers) await window.renderMembers();
        } else {
            alert(res.message || "Gagal menghapus mutasi.");
        }
    } catch (e) {
        console.error(e);
        alert("Terjadi kesalahan: " + e.message);
    }
};

window.cetakBukuTabungan = async () => {
    const id = document.getElementById('simpanan-id-anggota').value;
    let member = {};
    let memberLogs = [];
    let settings = { nama_koperasi: 'KKMP' };

    try {
        const resMem = await window.apiGet(`member.php?id=${id}`);
        if (resMem && resMem.status === 'success') member = resMem.data;

        const resLogs = await window.apiGet(`simpanan.php?member_id=${id}`);
        if (resLogs && resLogs.status === 'success') {
            memberLogs = resLogs.data.sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal));
        }

        const resSet = await window.apiGet('settings.php');
        if (resSet && resSet.status === 'success') settings = resSet.data;
    } catch (e) {
        console.error(e);
    }

    const nik = member.nik || '-';
    const nama = member.nama || document.getElementById('simpanan-nama-anggota').innerText;
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text((settings.nama_koperasi || 'KKMP').toUpperCase(), 14, 20);
    doc.setFontSize(11);
    doc.text("LAPORAN MUTASI SIMPANAN ANGGOTA (BUKU TABUNGAN)", 14, 28);
    doc.line(14, 30, 196, 30);

    const labelX = 14;
    const valueX = 55; 

    doc.setFontSize(10);
    doc.setFont("Helvetica", "bold");
    doc.text("NOMOR ANGGOTA (NIK)", labelX, 38);
    doc.text(`: ${nik || '-'}`, valueX, 38);
    
    doc.setFont("Helvetica", "normal");
    doc.text("Nama Anggota", labelX, 43);
    doc.text(`: ${nama || '-'}`, valueX, 43);
    
    doc.text("Tanggal Cetak", labelX, 48);
    doc.text(`: ${new Date().toLocaleString('id-ID')}`, valueX, 48);

    const tableData = [];
    let runningBalance = 0;
    memberLogs.forEach(l => {
        const modifier = l.aksi === 'tarik' ? -1 : 1;
        runningBalance += (l.nominal * modifier);
        tableData.push([
            new Date(l.tanggal).toLocaleDateString('id-ID'),
            l.jenis.toUpperCase() + (l.bulan ? ` (${l.bulan}/${l.tahun})` : '') + (l.keterangan ? ` - ${l.keterangan}` : ''),
            l.aksi === 'setor' ? window.formatRupiah(l.nominal) : '-',
            l.aksi === 'tarik' ? window.formatRupiah(l.nominal) : '-',
            window.formatRupiah(runningBalance)
        ]);
    });

    doc.autoTable({
        startY: 55,
        head: [['Tanggal', 'Keterangan Mutasi', 'Setoran (+)', 'Penarikan (-)', 'Saldo']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [41, 128, 185], halign: 'center' },
        columnStyles: {
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right', fontStyle: 'bold' }
        }
    });

    doc.save(`BukuTabungan_KKMP_${nama.replace(/ /g, '_')}.pdf`);
};

window.renderRiwayatSimpanan = async (id) => {
    let memberLogs = [];
    try {
        const res = await window.apiGet(`simpanan.php?member_id=${id}`);
        if (res && res.status === 'success') {
            memberLogs = res.data.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
        }
    } catch (e) { console.error(e); }

    const container = document.getElementById('savings-history-body');
    const fullBulanNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    
    if (container) {
        container.innerHTML = '';
        if (memberLogs.length === 0) {
            container.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada riwayat setoran.</td></tr>';
            return;
        }

        memberLogs.forEach(l => {
            const tr = document.createElement('tr');
            const ket = l.aksi === 'tarik' ? `<span class="badge bg-danger">TARIK</span>` : `<span class="badge bg-success">SETOR</span>`;
            const info = l.jenis === 'wajib' ? `<div class="x-small text-muted">Iuran ${fullBulanNames[l.bulan-1]} ${l.tahun}</div>` : '';
            const note = l.keterangan ? `<div class="small text-muted italic">"${l.keterangan}"</div>` : '';
            
            tr.innerHTML = `
                <td>${new Date(l.tanggal).toLocaleDateString('id-ID')}</td>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        ${ket}
                        <span class="fw-bold text-capitalize">${l.jenis}</span>
                    </div>
                    ${info}
                    ${note}
                </td>
                <td class="text-end fw-bold ${l.aksi === 'tarik' ? 'text-danger' : 'text-success'}">
                    ${l.aksi === 'tarik' ? '-' : '+'}${window.formatRupiah(l.nominal || 0)}
                </td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-primary me-1" onclick="editLog('${l.id}')" title="Edit Revisions">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="hapusLog('${l.id}', '${id}')" title="Hapus Permanen">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            `;
            container.appendChild(tr);
        });
    }
};

window.editLog = async (logId) => {
    const anggotaId = document.getElementById('simpanan-id-anggota').value;
    let log = null;
    try {
        const res = await window.apiGet(`simpanan.php?member_id=${anggotaId}`);
        if (res && res.status === 'success') {
            log = res.data.find(l => l.id == logId);
        }
    } catch (e) { console.error(e); }

    if (!log) return;

    document.getElementById('edit-log-id').value = log.id;
    document.getElementById('simpanan-aksi').value = log.aksi || 'setor';
    document.getElementById('simpanan-jenis').value = log.jenis;
    document.getElementById('simpanan-keterangan').value = log.keterangan || '';
    
    await window.toggleMonthlyInput();
    
    if (log.jenis === 'wajib' || log.jenis === 'pokok') {
        if (log.bulan > 0) document.getElementById('simpanan-bulan').value = log.bulan;
        window.setSimpananTahun(log.tahun || new Date().getFullYear());
    }
    
    document.getElementById('simpanan-nominal').value = log.nominal;
    
    window.toggleSimpananUI(); 
    const btn = document.getElementById('btn-save-simpanan');
    btn.innerText = 'SIMPAN PERUBAHAN';
    btn.classList.replace('btn-warning', 'btn-primary');
    btn.classList.replace('btn-danger', 'btn-primary'); 
    
    document.getElementById('simpanan-nominal').focus();
};

window.hapusLog = async (logId, anggotaId) => {
    if (!confirm('Hapus record simpanan ini secara permanen? Saldo anggota akan dikurangi otomatis.')) return;
    
    try {
        const res = await window.apiDelete(`simpanan.php?id=${logId}`);
        if (res && res.status === 'success') {
            window.writeLog('HAPUS_SIMPANAN', `Menghapus mutasi ID ${logId}`);
            await kelolaSimpanan(anggotaId);
        } else {
            alert(res.message || 'Gagal menghapus mutasi');
        }
    } catch (e) {
        console.error(e);
        alert('Terjadi kesalahan saat menghapus mutasi.');
    }
};

window.resetAnggotaForm = () => {
    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) modalTitle.innerText = 'Tambah Anggota';
    if (idField) idField.value = '';
    const nikField = document.getElementById('member-nik');
    if (nikField) nikField.value = '';
    if (formMember) formMember.reset();
};

window.editAnggota = async (id) => {
    let m = null;
    try {
        const res = await window.apiGet(`member.php?id=${id}`);
        if (res && res.status === 'success') m = res.data;
    } catch (e) { console.error(e); }
    
    if (m) {
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) modalTitle.innerText = 'Edit Anggota';
        
        const idField = document.getElementById('member-id');
        const nikField = document.getElementById('member-nik');
        const namaField = document.getElementById('member-nama');
        const telpField = document.getElementById('member-telp');
        const alamatField = document.getElementById('member-alamat');
        
        if (idField) idField.value = m.id;
        if (nikField) nikField.value = m.nik || '';
        if (namaField) namaField.value = m.nama;
        if (telpField) telpField.value = m.telp;
        if (alamatField) alamatField.value = m.alamat || '';
        
        const gender = m.gender || 'L';
        if (gender === 'L') document.getElementById('gender-l').checked = true;
        else document.getElementById('gender-p').checked = true;

        modalMember().show();
    }
};

window.deleteAnggota = async (id) => {
    if (confirm('Apakah Anda yakin ingin menghapus anggota ini?')) {
        try {
            const res = await window.apiDelete(`member.php?id=${id}`);
            if (res && res.status === 'success') {
                window.writeLog('HAPUS_ANGGOTA', `Menghapus anggota ID:${id}`);
                await renderMembers();
            } else {
                alert(res.message || 'Gagal menghapus anggota');
            }
        } catch (e) {
            console.error(e);
            alert('Terjadi kesalahan saat menghapus anggota.');
        }
    }
};

if (formMember) {
    formMember.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const id = document.getElementById('member-id').value;
        const nik = document.getElementById('member-nik').value;
        const nama = document.getElementById('member-nama').value;
        const telp = document.getElementById('member-telp').value;
        const alamat = document.getElementById('member-alamat').value;
        const gender = document.querySelector('input[name="member-gender"]:checked').value;
        
        const payload = { nik, nama, telp, alamat, gender };
        
        try {
            if (id) {
                const res = await window.apiPut(`member.php?id=${id}`, payload);
                if (res && res.status === 'success') {
                    window.writeLog('EDIT_ANGGOTA', `Mengubah Profil Anggota: ${nama}`);
                } else {
                    alert(res.message || 'Gagal mengubah anggota.');
                    return;
                }
            } else {
                const res = await window.apiPost('member.php', payload);
                if (res && res.status === 'success') {
                    window.writeLog('TAMBAH_ANGGOTA', `Menambah Profil Anggota: ${nama}`);
                } else {
                    alert(res.message || 'Gagal menambah anggota.');
                    return;
                }
            }
            modalMember().hide();
            await renderMembers();
        } catch (err) {
            console.error(err);
            alert('Terjadi kesalahan saat menyimpan anggota.');
        }
    });
}

const toBase64 = (url) => {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function() {
            const reader = new FileReader();
            reader.onloadend = function() {
                resolve(reader.result);
            };
            reader.readAsDataURL(xhr.response);
        };
        xhr.onerror = reject;
        xhr.open('GET', url);
        xhr.responseType = 'blob';
        xhr.send();
    });
};

window.renderMemberCard = async (id) => {
    let m = null;
    let settings = { nama_koperasi: 'Koperasi Konsumen Karyawan APP Abadi' };
    try {
        const resMem = await window.apiGet(`member.php?id=${id}`);
        if (resMem && resMem.status === 'success') m = resMem.data;
        const resSet = await window.apiGet('settings.php');
        if (resSet && resSet.status === 'success') settings = resSet.data;
    } catch (e) { console.error(e); }

    if (!m) return;

    const logoFront = document.querySelector('.card-logo-standard');
    const logoBack = document.querySelector('.card-logo-white');
    const coopNameEl = document.getElementById('card-coop-name');
    const coopBackEl = document.getElementById('card-coop-name-back');
    const memberNameEl = document.getElementById('card-member-name');
    const memberNikEl = document.getElementById('card-member-nik');
    const qrContainer = document.getElementById('qrcode-container');

    const nameUpper = (settings.nama_koperasi || 'KOPERASI KONSUMEN KARYAWAN APP ABADI').toUpperCase();
    if (coopNameEl) coopNameEl.innerText = nameUpper;
    if (coopBackEl) coopBackEl.innerText = nameUpper;
    if (memberNameEl) memberNameEl.innerText = m.nama.toUpperCase();
    if (memberNikEl) memberNikEl.innerText = m.nik || '0000000000000000';

    const activeLogo = settings.logo || (window.KKMP_BRANDING && window.KKMP_BRANDING.logo) || '';
    if (activeLogo) {
        window.ACTIVE_CARD_LOGO = activeLogo;
        if (logoFront) logoFront.src = activeLogo;
        if (logoBack) logoBack.src = activeLogo;
    } else {
        try {
            const base64Logo = await toBase64('assets/logo.png?v=21');
            window.ACTIVE_CARD_LOGO = base64Logo;
            if (logoFront) logoFront.src = base64Logo;
            if (logoBack) logoBack.src = base64Logo;
        } catch (e) {
            window.ACTIVE_CARD_LOGO = window.COOP_LOGO_BASE64 || 'assets/logo.png?v=21';
            if (logoFront) logoFront.src = window.ACTIVE_CARD_LOGO;
            if (logoBack) logoBack.src = window.ACTIVE_CARD_LOGO;
        }
    }

    if (qrContainer) {
        qrContainer.innerHTML = '';
        new QRCode(qrContainer, {
            text: m.nik || 'N/A',
            width: 100,
            height: 100,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });
    }
    
    const modalMemberCardInstance = () => bootstrap.Modal.getOrCreateInstance(document.getElementById('modalMemberCard'));
    modalMemberCardInstance().show();
};

async function generateCardPDF(name, nik, coopName) {
    const { jsPDF } = window.jspdf;
    
    const doc = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: [53.98, 85.6]
    });

    const w = 53.98;
    const h = 85.6;

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, w, h, 'F');

    doc.setFillColor(30, 58, 138);
    doc.triangle(0, 0, w, 0, w, 15, 'F');
    doc.triangle(0, 0, w, 15, 0, 25, 'F');
    
    doc.triangle(0, h-15, w, h-25, w, h, 'F');
    doc.triangle(0, h-15, w, h, 0, h, 'F');

    const logoBase64 = window.ACTIVE_CARD_LOGO || (window.KKMP_BRANDING && window.KKMP_BRANDING.logo) || window.COOP_LOGO_BASE64 || 'assets/logo.png?v=21';
    try {
        const imgFmt = (typeof window.detectJsPdfImgFormat === 'function')
            ? window.detectJsPdfImgFormat(logoBase64)
            : (/^data:image\/jpe?g/i.test(logoBase64) ? 'JPEG' : 'PNG');
        doc.addImage(logoBase64, imgFmt, w/2 - 9, 6, 18, 14, undefined, 'FAST');
    } catch (e) {
        console.warn("Logo failed in PDF:", e);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont("Helvetica", "bold");
    doc.text(coopName.toUpperCase(), w/2, 23, { align: 'center', maxWidth: 45 });
    
    doc.setTextColor(100, 100, 100);
    doc.setFontSize(5);
    doc.setFont("Helvetica", "normal");
    doc.text("KOPERASI KONSUMEN KARYAWAN APP ABADI", w/2, 27, { align: 'center' });

    doc.setDrawColor(230, 230, 230);
    doc.setFillColor(250, 250, 250);
    doc.rect(w/2 - 11, 30, 22, 26, 'FD'); 
    doc.setTextColor(210, 210, 210);
    doc.setFontSize(7);
    doc.text("PHOTO", w/2, 44, { align: 'center' });

    doc.setTextColor(33, 37, 41);
    doc.setFontSize(11);
    doc.setFont("Helvetica", "bold");
    const splitName = doc.splitTextToSize(name.toUpperCase(), 45);
    doc.text(splitName, w/2, 61, { align: 'center' });

    const tempQR = document.createElement('div');
    new QRCode(tempQR, {
        text: nik || 'N/A',
        width: 120,
        height: 120,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });

    await new Promise(resolve => setTimeout(resolve, 400));
    const qrCanvas = tempQR.querySelector('canvas');
    if (qrCanvas) {
        const qrData = qrCanvas.toDataURL('image/png');
        doc.addImage(qrData, 'PNG', w/2 - 8, 65, 16, 16);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10); 
    doc.setFont("Helvetica", "bold");
    doc.text(nik || '-', w/2, 84, { align: 'center' });
    
    doc.setFontSize(4);
    doc.text("NOMOR INDUK KEPENDUDUKAN (NIK) / ID ANGGOTA SAH", w/2, 81, { align: 'center' });

    return doc;
}

window.printCard = async () => {
    const name = document.getElementById('card-member-name').innerText;
    const nik = document.getElementById('card-member-nik').innerText;
    const coop = document.getElementById('card-coop-name').innerText;
    
    const btn = document.activeElement;
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>MEMPROSES...';
    btn.disabled = true;

    try {
        const doc = await generateCardPDF(name, nik, coop);
        const pdfBlob = doc.output('blob');
        const pdfUrl = URL.createObjectURL(pdfBlob);
        
        const win = window.open(pdfUrl, '_blank');
        if (!win) alert("Pop-up diblokir! Izinkan pop-up untuk mencetak kartu.");
    } catch (e) {
        console.error("PDF Print failed:", e);
        alert("Gagal memproses cetak PDF: " + e.message);
    } finally {
        btn.innerHTML = oldHtml;
        btn.disabled = false;
    }
};

window.downloadCard = async () => {
    const cardElement = document.getElementById('member-card-render');
    const name = document.getElementById('card-member-name').innerText;
    
    const btn = document.activeElement;
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>MENGUNDUH...';
    btn.disabled = true;

    try {
        const canvas = await html2canvas(cardElement, {
            scale: 3,
            backgroundColor: null,
            useCORS: true,
            logging: false,
            onclone: (clonedDoc) => {
                const card = clonedDoc.getElementById('member-card-render');
                const inner = card.querySelector('.card-inner');
                const back = card.querySelector('.card-back');
                const front = card.querySelector('.card-front');
                
                card.style.transform = 'none';
                card.style.perspective = 'none';
                
                if (inner) {
                    inner.style.transform = 'none';
                    inner.style.transition = 'none';
                    inner.style.transformStyle = 'flat';
                }
                
                if (back) {
                    back.style.display = 'none';
                    back.style.visibility = 'hidden';
                }
                
                if (front) {
                    front.style.position = 'relative';
                    front.style.transform = 'none';
                    front.style.backfaceVisibility = 'visible';
                }
            }
        });

        const link = document.createElement('a');
        link.download = `KARTU_KKMP_${name.replace(/\\s+/g, '_')}.png`;
        link.href = canvas.toDataURL('image/png', 1.0);
        link.click();
        
        if (window.showToast) window.showToast("Kartu berhasil diunduh sebagai Gambar!");
    } catch (e) {
        console.error("PNG Download failed:", e);
        alert("Gagal mengunduh Gambar: " + e.message);
    } finally {
        btn.innerHTML = oldHtml;
        btn.disabled = false;
    }
};

window.recalculateBalance = async (id) => {
    if (!confirm("Sinkronkan ulang saldo berdasarkan riwayat transaksi? Ini akan memperbaiki saldo yang minus atau tidak akurat.")) return;

    try {
        const res = await window.apiPost(`simpanan.php?action=recalculate&member_id=${id}`, {});
        if (res && res.status === 'success') {
            await kelolaSimpanan(id);
            alert("Saldo berhasil disinkronkan dengan riwayat transaksi!");
        } else {
            alert(res.message || 'Gagal merecalculate saldo.');
        }
    } catch (e) {
        console.error(e);
        alert("Terjadi kesalahan sistem.");
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        renderMembers();
    });
} else {
    renderMembers();
}

window.bukaPortalMandiri = async (id) => {
    try {
        const res = await window.apiGet(`member.php?id=${id}`);
        if (res && res.status === 'success' && res.data) {
            const m = res.data;
            const url = `cek-saldo.html?nik=${m.nik}&nama=${encodeURIComponent(m.nama)}`;
            window.open(url, '_blank');
        }
    } catch (e) { console.error(e); }
};

window.resetMemberForm = window.resetAnggotaForm;
window.editMember = window.editAnggota;
window.deleteMember = window.deleteAnggota;

window.exportDataAnggota = async () => {
    let list = [];
    try {
        const res = await window.apiGet('member.php');
        if (res && res.status === 'success') list = res.data;
    } catch (e) { console.error(e); }

    if (!list || list.length === 0) {
        alert("Tidak ada data anggota untuk diekspor!");
        return;
    }
    
    const dataToExport = list.map((m, index) => ({
        "No": index + 1,
        "NIK": m.nik || '-',
        "Nama Lengkap": m.nama || '-',
        "Jenis Kelamin": m.gender === 'P' ? 'Perempuan' : 'Laki-Laki',
        "No. WhatsApp": m.telp || '-',
        "Alamat": m.alamat || '-',
        "Total Poin": m.poin || 0,
        "Simpanan Pokok": m.simpanan_pokok || 0,
        "Simpanan Wajib": m.simpanan_wajib || 0,
        "Simpanan Sukarela": m.simpanan_sukarela || 0,
        "Tanggal Daftar": m.tanggal_daftar || '-'
    }));

    try {
        const ws = XLSX.utils.json_to_sheet(dataToExport);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Data Anggota");
        XLSX.writeFile(wb, `Data_Anggota_KKMP_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (error) {
        console.error("Gagal mengekspor data:", error);
        alert("Terjadi kesalahan saat mengekspor data. Pastikan library XLSX telah dimuat.");
    }
};

// ==========================================
// GOOGLE SHEETS DIRECT SYNC (MYSQL BACKEND)
// ==========================================
let currentPastedRawText = "";
const modalSheetsSyncInstance = () => bootstrap.Modal.getOrCreateInstance(document.getElementById('modalSheetsSync'));

window.syncFromSheets = () => {
    currentPastedRawText = "";
    const pasteArea = document.getElementById('sheets-paste-area');
    if (pasteArea) pasteArea.value = '';

    const prevContainer = document.getElementById('sheets-preview-container');
    if (prevContainer) prevContainer.classList.add('d-none');
    
    const btnExec = document.getElementById('btn-execute-sheets-sync');
    if (btnExec) btnExec.disabled = true;

    modalSheetsSyncInstance().show();
};

window.previewPastedSheets = async () => {
    const pasteArea = document.getElementById('sheets-paste-area');
    const rawText = pasteArea ? pasteArea.value.trim() : '';

    if (!rawText) {
        alert("Kotak teks masih kosong! Silakan salin (Ctrl+C) data dari Google Sheets dan tempelkan (Ctrl+V) di kotak yang tersedia.");
        return;
    }

    currentPastedRawText = rawText;
    await processSheetsPreview(rawText);
};

window.handleSheetsFileUpload = (input) => {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            let csvText = "";
            if (file.name.toLowerCase().endsWith('.csv')) {
                csvText = e.target.result;
            } else {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                
                // Prioritize 'BY PASS KE APLIKASI' sheet if found
                let targetSheet = workbook.SheetNames[0];
                const bypassSheet = workbook.SheetNames.find(s => s.toLowerCase().includes('by pass') || s.toLowerCase().includes('aplikasi'));
                if (bypassSheet) targetSheet = bypassSheet;
                
                const worksheet = workbook.Sheets[targetSheet];
                csvText = XLSX.utils.sheet_to_csv(worksheet);
            }

            if (!csvText || csvText.trim().length === 0) {
                alert("File kosong.");
                return;
            }

            currentPastedRawText = csvText;
            await processSheetsPreview(csvText);
            input.value = "";
        } catch (err) {
            console.error("Gagal membaca file Excel:", err);
            alert("Gagal membaca file Excel. Pastikan format file benar.");
        }
    };

    if (file.name.toLowerCase().endsWith('.csv')) {
        reader.readAsText(file, 'UTF-8');
    } else {
        reader.readAsArrayBuffer(file);
    }
};

async function processSheetsPreview(rawText) {
    try {
        const yearSelect = document.getElementById('sheets-sync-year');
        const selectedYear = yearSelect ? parseInt(yearSelect.value) : new Date().getFullYear();

        const res = await window.apiPost('sheets_sync.php?action=preview_raw', { 
            raw_text: rawText,
            year: selectedYear
        });
        if (res && res.status === 'success') {
            const countEl = document.getElementById('sheets-preview-count');
            if (countEl) countEl.innerText = `${res.total_rows} Baris Data`;

            const thead = document.getElementById('sheets-preview-thead');
            const tbody = document.getElementById('sheets-preview-tbody');

            if (thead) {
                thead.innerHTML = `<tr>${res.headers.map(h => `<th class="text-nowrap">${h || '-'}</th>`).join('')}</tr>`;
            }

            if (tbody) {
                tbody.innerHTML = res.sample.map(row => {
                    return `<tr>${row.map(cell => `<td class="text-nowrap">${cell || '-'}</td>`).join('')}</tr>`;
                }).join('');
            }

            const prevContainer = document.getElementById('sheets-preview-container');
            if (prevContainer) prevContainer.classList.remove('d-none');

            const btnExec = document.getElementById('btn-execute-sheets-sync');
            if (btnExec) {
                btnExec.disabled = false;
                btnExec.scrollIntoView({ behavior: 'smooth' });
            }
        } else {
            alert(res.message || "Gagal memproses data.");
        }
    } catch (e) {
        console.error("Preview error:", e);
        alert("Gagal memproses data: " + e.message);
    }
}

window.executeSheetsSync = async () => {
    if (!currentPastedRawText) {
        alert("Belum ada data yang dipilih/ditempel.");
        return;
    }

    if (!confirm("Mulai simpan & sinkronkan seluruh data ini ke database server?")) {
        return;
    }

    const btn = document.getElementById('btn-execute-sheets-sync');
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Sedang Menyimpan ke Database...';
    btn.disabled = true;

    try {
        const yearSelect = document.getElementById('sheets-sync-year');
        const selectedYear = yearSelect ? parseInt(yearSelect.value) : new Date().getFullYear();

        const res = await window.apiPost('sheets_sync.php?action=sync_raw', { 
            raw_text: currentPastedRawText,
            year: selectedYear
        });
        if (res && res.status === 'success') {
            const s = res.summary;
            const msg = `SINKRONISASI DATA BERHASIL!\n\n` +
                        `• Anggota Baru Ditambahkan: ${s.anggota_baru}\n` +
                        `• Profil Anggota Diperbarui: ${s.anggota_diperbarui}\n` +
                        `• Mutasi Simpanan Masuk: ${s.mutasi_simpanan_masuk}\n` +
                        `• Simpanan Dilewati (Sudah Ada): ${s.mutasi_simpanan_dilewati}`;
            
            alert(msg);
            modalSheetsSyncInstance().hide();
            await renderMembers();
        } else {
            alert(res.message || "Gagal sinkronisasi data.");
        }
    } catch (e) {
        console.error("Sync execution error:", e);
        alert("Terjadi kesalahan saat sinkronisasi: " + e.message);
    } finally {
        btn.innerHTML = oldHtml;
        btn.disabled = false;
    }
};

