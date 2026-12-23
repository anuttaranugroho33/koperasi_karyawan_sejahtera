// Accounting (Balance Sheet) Logic for KKMP Premium (REST API)

const initNeraca = () => {
    populateYearSelector();
    renderNeraca();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNeraca);
} else {
    initNeraca();
}

const getLocalDateSlug = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

function populateYearSelector() {
    const sel = document.getElementById('neraca-year');
    if (!sel) return;

    const currentYear = new Date().getFullYear();
    const startYear = Math.min(2024, currentYear - 4);
    const endYear = currentYear + 1;
    let options = '';
    for (let y = endYear; y >= startYear; y--) {
        options += `<option value="${y}" ${y === currentYear ? 'selected' : ''}>${y}</option>`;
    }
    sel.innerHTML = options;
    sel.value = String(currentYear);

    sel.addEventListener('change', renderNeraca);
}

async function renderNeraca() {
    const yearSel = document.getElementById('neraca-year');
    const selectedYear = yearSel ? parseInt(yearSel.value, 10) : new Date().getFullYear();

    const neracaDate = document.getElementById('neraca-date');
    const displayKas = document.getElementById('neraca-kas');
    const displayPersediaan = document.getElementById('neraca-persediaan');
    const displayTotalAktiva = document.getElementById('neraca-total-aktiva');

    const displayModalAnggota = document.getElementById('neraca-modal-anggota');
    const displayModalAwal = document.getElementById('neraca-modal-awal');
    const displayLabaDitahan = document.getElementById('neraca-laba-ditahan');
    const displayLabaDitahanDesc = document.getElementById('neraca-laba-ditahan-desc');
    const displayLabaTitle = document.getElementById('neraca-laba-title');
    const displayLabaDesc = document.getElementById('neraca-laba-desc');
    const displayLaba = document.getElementById('neraca-laba');
    const displayHutang = document.getElementById('neraca-hutang');
    const displayTotalPasiva = document.getElementById('neraca-total-pasiva');
    const balanceInfo = document.getElementById('balance-info');

    const dateOptions = { year: 'numeric', month: 'long', day: 'numeric' };
    if (neracaDate) {
        neracaDate.innerText = `Laporan Posisi Keuangan — Tahun Buku ${selectedYear} (per ${new Date().toLocaleDateString('id-ID', dateOptions)})`;
    }
    if (displayLabaDitahanDesc) {
        displayLabaDitahanDesc.innerText = `Akumulasi laba bersih sebelum tahun ${selectedYear}`;
    }
    if (displayLabaTitle) {
        displayLabaTitle.innerText = `Laba Bersih (SHU Berjalan ${selectedYear})`;
    }
    if (displayLabaDesc) {
        displayLabaDesc.innerText = `Laba kotor dikurangi beban tahun ${selectedYear}`;
    }

    try {
        const res = await window.apiGet(`neraca.php?year=${selectedYear}`);
        if (res.status === 'success') {
            const data = res.data;
            const aktiva = data.aktiva || {};
            const pasiva = data.pasiva || {};
            const isBalanced = data.is_balanced;
            const selisih = data.selisih;

            displayKas.innerText = window.formatRupiah(aktiva.kas || 0);
            displayPersediaan.innerText = window.formatRupiah(aktiva.persediaan || 0);
            displayTotalAktiva.innerText = window.formatRupiah(aktiva.total_aktiva || 0);

            if (displayHutang) displayHutang.innerText = window.formatRupiah(pasiva.hutang_dagang || 0);
            displayModalAnggota.innerText = window.formatRupiah(pasiva.simpanan_anggota || 0);
            displayModalAwal.innerText = window.formatRupiah(pasiva.modal_awal || 0);

            const labaDitahan = parseFloat(pasiva.laba_ditahan || 0);
            if (displayLabaDitahan) {
                displayLabaDitahan.innerText = window.formatRupiah(labaDitahan);
                displayLabaDitahan.classList.remove('text-danger', 'text-dark');
                displayLabaDitahan.classList.add(labaDitahan < 0 ? 'text-danger' : 'text-dark');
            }

            const labaBerjalan = parseFloat(pasiva.laba_bersih || 0);
            displayLaba.innerText = window.formatRupiah(labaBerjalan);
            displayTotalPasiva.innerText = window.formatRupiah(pasiva.total_pasiva || 0);

            if (labaBerjalan < 0) {
                displayLaba.classList.remove('text-success');
                displayLaba.classList.add('text-danger');
            } else {
                displayLaba.classList.remove('text-danger');
                displayLaba.classList.add('text-success');
            }

            if (isBalanced) {
                balanceInfo.className = 'alert alert-light border shadow-sm rounded-4 p-4 d-flex align-items-center bg-white';
                balanceInfo.innerHTML = `
                    <div class="bg-success text-white rounded-circle p-3 me-3 d-flex align-items-center justify-content-center" style="width: 50px; height: 50px;">
                        <i class="fas fa-check fs-4"></i>
                    </div>
                    <div>
                        <h6 class="fw-bold text-dark mb-1">Neraca Seimbang (Balance)</h6>
                        <p class="text-muted small mb-0">Posisi Aktiva dan Pasiva tahun buku ${selectedYear} (termasuk laba ditahan tahun sebelumnya) dalam keadaan seimbang sesuai standar akuntansi.</p>
                    </div>
                `;
            } else {
                balanceInfo.className = 'alert alert-danger border-0 shadow-sm rounded-4 p-4 d-flex align-items-center';
                balanceInfo.innerHTML = `
                    <div class="bg-danger text-white rounded-circle p-3 me-3 d-flex align-items-center justify-content-center" style="width: 50px; height: 50px;">
                        <i class="fas fa-exclamation-triangle fs-4"></i>
                    </div>
                    <div>
                        <h6 class="fw-bold mb-1 text-danger">Neraca Tidak Seimbang</h6>
                        <p class="small mb-0">Terdapat selisih sebesar ${window.formatRupiah(selisih)}. Harap periksa kembali catatan mutasi dan persediaan.</p>
                    </div>
                `;
            }
        }
    } catch(err) {
        console.error(err);
    }
}

window.exportNeracaPDF = async () => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const yearSel = document.getElementById('neraca-year');
    const selectedYear = yearSel ? parseInt(yearSel.value, 10) : new Date().getFullYear();
    const tenantName = (typeof window.getTenantSubdomain === 'function' ? window.getTenantSubdomain() : 'cililitan').toUpperCase();
    let settings = { nama_koperasi: 'Koperasi Konsumen Karyawan APP Abadi', alamat: '', logo: '' };

    try {
        const res = await window.apiGet('settings.php');
        if (res.status === 'success' && res.data) {
            settings = { ...settings, ...res.data };
        }
    } catch(e) {}

    const coopName = (settings.nama_koperasi || settings.name || 'Koperasi Konsumen Karyawan APP Abadi').toUpperCase();
    const pageWidth = doc.internal.pageSize.getWidth();
    let startY = 45;

    const pdfLogo = settings.logo || 'assets/logo.png?v=21';
    if (pdfLogo) {
        try {
            const imgFmt = (typeof window.detectJsPdfImgFormat === 'function')
                ? window.detectJsPdfImgFormat(pdfLogo)
                : (/^data:image\/jpe?g/i.test(pdfLogo) ? 'JPEG' : 'PNG');
            doc.addImage(pdfLogo, imgFmt, 14, 10, 22, 22);
        } catch (e) {
            console.error('Logo failed to load to PDF', e);
        }
    }

    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(33, 37, 41);
    doc.text(coopName, pageWidth / 2, 17, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    const addr = settings.alamat || settings.address || 'Koperasi Konsumen Karyawan APP Abadi';
    doc.text(addr, pageWidth / 2, 23, { align: 'center' });

    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(30, 58, 138);
    doc.text("LAPORAN NERACA KEUANGAN", pageWidth / 2, 33, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(100);
    doc.text(`Tahun Buku ${selectedYear} | Per Tanggal: ${new Date().toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'})}`, pageWidth / 2, 38, { align: 'center' });

    doc.setDrawColor(30, 58, 138);
    doc.setLineWidth(0.5);
    doc.line(14, 42, 196, 42);

    doc.autoTable({
        head: [['POS AKTIVA (ASET)', 'NOMINAL']],
        body: [
            ['Kas Operasional', document.getElementById('neraca-kas').innerText],
            ['Persediaan Barang', document.getElementById('neraca-persediaan').innerText],
            [{content: 'TOTAL AKTIVA', styles: {fillColor: [248, 249, 250], fontStyle: 'bold'}}, {content: document.getElementById('neraca-total-aktiva').innerText, styles: {fillColor: [248, 249, 250], fontStyle: 'bold'}}]
        ],
        startY: startY + 5,
        theme: 'grid',
        headStyles: {fillColor: [30, 58, 138]},
        columnStyles: {1: {halign: 'right'}}
    });

    const pasivaRows = [
        ['Simpanan Anggota', document.getElementById('neraca-modal-anggota')?.innerText || 'Rp 0'],
        ['Hutang Dagang (Supplier)', document.getElementById('neraca-hutang')?.innerText || 'Rp 0'],
        ['Dana Cadangan & Modal Awal', document.getElementById('neraca-modal-awal')?.innerText || 'Rp 0'],
        [`Laba Ditahan (SHU Sebelum ${selectedYear})`, document.getElementById('neraca-laba-ditahan')?.innerText || 'Rp 0'],
        [`Laba Bersih (SHU Berjalan ${selectedYear})`, document.getElementById('neraca-laba')?.innerText || 'Rp 0'],
        [{content: 'TOTAL PASIVA', styles: {fillColor: [248, 249, 250], fontStyle: 'bold'}}, {content: document.getElementById('neraca-total-pasiva')?.innerText || 'Rp 0', styles: {fillColor: [248, 249, 250], fontStyle: 'bold'}}]
    ];

    doc.autoTable({
        head: [['POS PASIVA (KEWAJIBAN & EKUITAS)', 'NOMINAL']],
        body: pasivaRows,
        startY: doc.lastAutoTable.finalY + 10,
        theme: 'grid',
        headStyles: {fillColor: [33, 37, 41]},
        columnStyles: {1: {halign: 'right'}}
    });

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Dicetak otomatis oleh Sistem ${coopName} pada ${new Date().toLocaleString('id-ID')}`, 14, doc.lastAutoTable.finalY + 20);

    doc.save(`Neraca_KKMP_${selectedYear}_${getLocalDateSlug()}.pdf`);
}
