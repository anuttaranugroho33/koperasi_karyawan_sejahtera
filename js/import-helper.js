// KKMP Import Helper Logic using SheetJS (XLSX) and REST API (MySQL)

window.downloadTemplate = (type) => {
    let data = [];
    let filename = "";

    if (type === 'anggota') {
        data = [
            { "NIK (16 Digit)": "3171234567890001", "Nama Lengkap": "BUDI SANTOSO", "Jenis Kelamin (L/P)": "L", "No WhatsApp": "08123456789", "Alamat": "Jl. Merdeka No. 1" },
            { "NIK (16 Digit)": "3171234567890002", "Nama Lengkap": "SITI AMINAH", "Jenis Kelamin (L/P)": "P", "No WhatsApp": "08987654321", "Alamat": "Kramat Jati, Jakarta Timur" }
        ];
        filename = "Template_Impor_Anggota_KKMP.xlsx";
    } else if (type === 'produk') {
        data = [
            { "Barcode": "8991234567001", "Nama Produk": "Beras Slyp 5 Kg", "Kategori": "Sembako", "Harga Beli": 60000, "Harga Jual": 68000, "Stok": 50, "Expired Date (YYYY-MM-DD)": "2027-12-31" }
        ];
        filename = "Template_Impor_Produk_KKMP.xlsx";
    } else if (type === 'simpanan') {
        data = [
            { 
                "NIK (16 Digit)": "3171234567890001", 
                "Nama Anggota": "BUDI SANTOSO", 
                "Pokok": 100000, 
                "Sukarela": 50000,
                "Tahun": 2026,
                "JAN": 50000, "FEB": 50000, "MAR": 50000, "APR": 50000, "MEI": "", "JUN": "", "JUL": "", "AGU": "", "SEP": "", "OKT": "", "NOV": "", "DES": ""
            }
        ];
        filename = "Template_Impor_Simpanan_Bulanan_KKMP.xlsx";
    }

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
    
    // Auto-fit columns
    if (type === 'simpanan') {
        worksheet["!cols"] = [
            { wch: 18 }, { wch: 25 }, { wch: 12 }, { wch: 12 }, { wch: 8 },
            { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 },
            { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }
        ];
    } else {
        worksheet["!cols"] = [{ wch: 18 }, { wch: 30 }, { wch: 18 }, { wch: 15 }, { wch: 25 }];
    }

    // Generate valid XLSX file buffer
    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 2000);
};

window.handleImport = (input, type) => {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    const fileName = file.name.toLowerCase();
    const isCSV = fileName.endsWith('.csv');

    reader.onload = async (e) => {
        try {
            let jsonData;
            if (isCSV) {
                const text = e.target.result;
                const lines = text.split(/\r?\n/).filter(l => l.trim());
                jsonData = lines.map(line => {
                    const cols = [];
                    let current = '';
                    let inQuote = false;
                    for (let i = 0; i < line.length; i++) {
                        const ch = line[i];
                        if (ch === '"') { inQuote = !inQuote; }
                        else if (ch === ',' && !inQuote) { cols.push(current.trim()); current = ''; }
                        else { current += ch; }
                    }
                    cols.push(current.trim());
                    return cols;
                });
            } else {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
            }

            if (jsonData.length < 2) {
                alert("File kosong atau tidak memiliki data.");
                return;
            }

            await processImportData(jsonData, type);
            input.value = ""; // Reset input
        } catch (err) {
            console.error("Gagal membaca file:", err);
            alert("Gagal membaca file. Pastikan formatnya benar (.xlsx, .xls, atau .csv)");
        }
    };

    if (fileName.endsWith('.csv')) {
        reader.readAsText(file, 'UTF-8');
    } else {
        reader.readAsArrayBuffer(file);
    }
};

let isImportingData = false;

function showImportProgress(title) {
    removeImportProgress();
    const overlay = document.createElement('div');
    overlay.id = 'kkmp-import-progress-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(2px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    overlay.innerHTML = `
        <div class="card border-0 shadow-lg rounded-4 p-4 bg-white" style="max-width:440px;width:100%;">
            <div class="d-flex align-items-center mb-3">
                <div class="spinner-border text-danger me-3" role="status" style="width:1.75rem;height:1.75rem;"></div>
                <div>
                    <h6 class="fw-bold mb-0 text-dark" id="kkmp-import-title">${title}</h6>
                    <small class="text-muted" id="kkmp-import-status">Menyiapkan data...</small>
                </div>
            </div>
            <div class="progress mb-2" style="height: 10px; border-radius: 999px;">
                <div class="progress-bar progress-bar-striped progress-bar-animated bg-danger" id="kkmp-import-bar" role="progressbar" style="width: 0%;"></div>
            </div>
            <div class="d-flex justify-content-between small text-muted">
                <span class="text-truncate me-2" id="kkmp-import-item">Mohon tunggu, jangan tutup halaman...</span>
                <span class="fw-bold text-dark" id="kkmp-import-pct">0%</span>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
}

function updateImportProgress(current, total, itemLabel = '') {
    const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const bar = document.getElementById('kkmp-import-bar');
    const status = document.getElementById('kkmp-import-status');
    const item = document.getElementById('kkmp-import-item');
    const pctEl = document.getElementById('kkmp-import-pct');
    if (bar) bar.style.width = `${pct}%`;
    if (status) status.textContent = `Memproses baris ${current} dari ${total}...`;
    if (item && itemLabel) item.textContent = itemLabel;
    if (pctEl) pctEl.textContent = `${pct}%`;
}

function removeImportProgress() {
    const el = document.getElementById('kkmp-import-progress-overlay');
    if (el) el.remove();
}

async function processImportData(rows, type) {
    if (isImportingData) {
        alert("Proses impor sedang berjalan, mohon tunggu hingga selesai.");
        return;
    }

    const dataRows = rows.slice(1);
    const totalRows = dataRows.length;
    const typeLabel = type === 'anggota' ? 'Anggota' : (type === 'simpanan' ? 'Simpanan' : 'Produk');
    let count = 0;
    const failedRows = [];

    isImportingData = true;
    showImportProgress(`Sedang Mengimpor Data ${typeLabel}`);

    try {
    if (type === 'anggota') {
        let members = [];
        try {
            const res = await window.apiGet('member.php');
            if (res && res.status === 'success') members = res.data;
        } catch (e) { console.error(e); }

        for (let idx = 0; idx < dataRows.length; idx++) {
            const row = dataRows[idx];
            const rowNum = idx + 2;
            const nik = String(row[0] ?? '').replace(/\s+/g, '').trim();
            const nama = String(row[1] ?? '').trim();
            updateImportProgress(idx + 1, totalRows, nama || nik || `Baris ${rowNum}`);

            if (!nik || !nama) {
                if (nik || nama) {
                    failedRows.push(`Baris ${rowNum} (${nama || nik}): NIK atau Nama kosong`);
                }
                continue;
            }

            let gender = 'L';
            if (row.length >= 5 && String(row[2] ?? '').trim() !== '') {
                gender = String(row[2]).trim().toUpperCase().startsWith('P') ? 'P' : 'L';
            }

            const rawTelp = row.length >= 5 ? String(row[3] ?? '').trim() : String(row[2] ?? '').trim();
            const rawAlamat = row.length >= 5 ? String(row[4] ?? '').trim() : String(row[3] ?? '').trim();

            const existing = members.find(m => String(m.nik).replace(/\s+/g, '').trim() === nik);
            let resp;
            if (existing) {
                const telpFinal = (rawTelp && rawTelp !== '-') ? rawTelp : (existing.telp || '-');
                const alamatFinal = (rawAlamat && rawAlamat !== '-') ? rawAlamat : (existing.alamat || '-');
                const genderFinal = (row.length >= 5 && String(row[2] ?? '').trim() !== '') ? gender : (existing.gender || gender);
                resp = await window.apiPut(`member.php?id=${existing.id}`, { nik, nama, gender: genderFinal, telp: telpFinal, alamat: alamatFinal });
            } else {
                const telpFinal = (rawTelp && rawTelp !== '-') ? rawTelp : '-';
                const alamatFinal = (rawAlamat && rawAlamat !== '-') ? rawAlamat : '-';
                resp = await window.apiPost('member.php', { nik, nama, gender, telp: telpFinal, alamat: alamatFinal });
                if (resp && resp.status === 'success') {
                    members.push({ id: resp.data?.id, nik, nama, gender, telp: telpFinal, alamat: alamatFinal });
                }
            }

            if (resp && resp.status === 'success') {
                count++;
            } else {
                failedRows.push(`Baris ${rowNum} (${nama} / NIK: ${nik}): ${(resp && resp.message) || 'Gagal disimpan'}`);
            }
        }
        if (window.renderMembers) await window.renderMembers();
    } else if (type === 'produk') {
        for (let idx = 0; idx < dataRows.length; idx++) {
            const row = dataRows[idx];
            updateImportProgress(idx + 1, totalRows, String(row[1] || `Baris ${idx + 2}`));
            if (row[1]) {
                const barcode = String(row[0] || "");
                const nama = String(row[1]);
                const kategori = row[2] || "Lain-lain";
                const harga_beli = parseInt(row[3]) || 0;
                const harga_jual = parseInt(row[4]) || 0;
                const stok = parseInt(row[5]) || 0;
                const expired_date = row[6] || null;

                await window.apiPost('produk.php', { barcode, nama, kategori, harga_beli, harga_jual, stok, expired_date });
                count++;
            }
        }
        if (window.renderProduk) await window.renderProduk();
    } else if (type === 'simpanan') {
        let members = [];
        try {
            const res = await window.apiGet('member.php');
            if (res && res.status === 'success') members = res.data;
        } catch (e) { console.error(e); }

        for (let idx = 0; idx < dataRows.length; idx++) {
            const row = dataRows[idx];
            updateImportProgress(idx + 1, totalRows, String(row[1] || row[0] || `Baris ${idx + 2}`));
            if (row[0]) {
                const nik = String(row[0]).trim();
                const pokok = parseInt(row[2]) || 0;
                const sukarela = parseInt(row[3]) || 0;
                const tahun = parseInt(row[4]) || new Date().getFullYear();

                const m = members.find(item => String(item.nik).trim() === nik);
                if (m) {
                    // Ambil riwayat mutasi yang sudah ada agar tidak dobel di bulan/tahun yang sama
                    let existingMutasi = [];
                    try {
                        const mutRes = await window.apiGet(`simpanan.php?member_id=${m.id}`);
                        if (mutRes && mutRes.status === 'success' && Array.isArray(mutRes.data)) {
                            existingMutasi = mutRes.data;
                        }
                    } catch (e) { console.error(e); }

                    const hasPokok = parseFloat(m.simpanan_pokok || 0) > 0 || existingMutasi.some(x => x.jenis === 'pokok' && x.aksi === 'setor');
                    if (pokok > 0 && !hasPokok) {
                        await window.apiPost('simpanan.php', {
                            member_id: m.id, aksi: 'setor', jenis: 'pokok', nominal: pokok,
                            bulan: 0, tahun: tahun,
                            keterangan: "Import Saldo Pokok"
                        });
                    }

                    const hasSukarelaSame = existingMutasi.some(x => x.jenis === 'sukarela' && x.aksi === 'setor' && parseFloat(x.nominal) === sukarela && parseInt(x.tahun) === tahun);
                    if (sukarela > 0 && !hasSukarelaSame) {
                        await window.apiPost('simpanan.php', {
                            member_id: m.id, aksi: 'setor', jenis: 'sukarela', nominal: sukarela,
                            bulan: 0, tahun: tahun,
                            keterangan: "Import Saldo Sukarela"
                        });
                    }

                    for (let i = 0; i < 12; i++) {
                        const val = parseInt(row[5 + i]) || 0;
                        const bulanNum = i + 1;
                        if (val > 0) {
                            const alreadyPaid = existingMutasi.some(x =>
                                x.jenis === 'wajib' && x.aksi === 'setor' &&
                                parseInt(x.bulan) === bulanNum && parseInt(x.tahun) === tahun
                            );
                            if (!alreadyPaid) {
                                await window.apiPost('simpanan.php', {
                                    member_id: m.id, aksi: 'setor', jenis: 'wajib', nominal: val,
                                    bulan: bulanNum, tahun: tahun,
                                    keterangan: `Setoran Wajib Periode Bulan ${bulanNum} Tahun ${tahun} (Import)`
                                });
                            }
                        }
                    }
                    count++;
                }
            }
        }
        if (window.renderMembers) await window.renderMembers();
    }
    } finally {
        isImportingData = false;
        removeImportProgress();
    }

    let msg = `Berhasil memproses impor ${count} baris data ke database server.`;
    if (failedRows.length > 0) {
        const preview = failedRows.slice(0, 10).join('\n- ');
        const more = failedRows.length > 10 ? `\n... dan ${failedRows.length - 10} baris lainnya.` : '';
        msg += `\n\nGAGAL / DILEWATI (${failedRows.length} baris):\n- ${preview}${more}`;
    }
    alert(msg);
}
