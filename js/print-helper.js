// Print Helper for Receipt Struk KKMP (MySQL & REST API)

window.printStruk = async (transaksiId, directTxData = null) => {
    let t = directTxData;

    // If data not provided directly, fetch from API
    if (!t && transaksiId) {
        try {
            const res = await window.apiGet(`laporan.php?type=detail_transaksi&id=${transaksiId}`);
            if (res && res.status === 'success' && res.data) {
                t = res.data;
            }
        } catch (e) {
            console.error('Error fetching transaction detail:', e);
        }
    }

    if (!t) {
        alert('Data transaksi tidak ditemukan untuk dicetak!');
        return;
    }

    // Fetch settings for koperasi branding
    let settings = { nama_koperasi: (window.getDefaultCoopName ? window.getDefaultCoopName() : 'Koperasi Konsumen Karyawan APP Abadi'), alamat: '', telepon: '', logo: '' };
    try {
        const sRes = await window.apiGet('settings.php');
        if (sRes && sRes.status === 'success' && sRes.data) {
            settings = { ...settings, ...sRes.data };
        }
    } catch (e) {
        console.warn('Could not load settings for receipt:', e);
    }

    // Create or get print area element
    let printArea = document.getElementById('print-area');
    if (!printArea) {
        printArea = document.createElement('div');
        printArea.id = 'print-area';
        document.body.appendChild(printArea);
    }

    const kopName = settings.nama_koperasi || settings.name || 'Koperasi Konsumen Karyawan APP Abadi';
    const kopAddress = settings.alamat || settings.address || '';
    const kopPhone = settings.telepon || settings.phone || '';
    const kopLogo = settings.logo || 'assets/logo.png?v=21';

    // Format Items HTML
    const items = t.items || [];
    const itemsHtml = items.map(item => {
        const name = item.nama_produk || item.nama || 'Produk';
        const qty = item.qty || 1;
        const price = item.harga_jual || item.harga || (item.subtotal ? item.subtotal / qty : 0);
        const subtotal = item.subtotal || (qty * price);
        const priceFmt = window.formatRupiah ? window.formatRupiah(price) : 'Rp ' + Number(price).toLocaleString('id-ID');
        const subFmt = window.formatRupiah ? window.formatRupiah(subtotal) : 'Rp ' + Number(subtotal).toLocaleString('id-ID');
        return `
            <div class="item-row" style="margin-bottom: 5px; font-family: 'Courier New', monospace;">
                <div style="font-weight: bold; font-size: 11pt;">${name}</div>
                <div style="display: flex; justify-content: space-between; font-size: 10pt;">
                    <span>${qty} x ${priceFmt}</span>
                    <span style="font-weight: bold;">${subFmt}</span>
                </div>
            </div>
        `;
    }).join('');

    const pembeliName = t.member_nama || t.memberNama || (t.member_id ? `MEMBER #${t.member_id}` : 'UMUM (NON-ANGGOTA)');
    const kasirName = t.kasir_username || t.kasir || (sessionStorage.getItem('kkmp_user') || 'Kasir').toUpperCase();
    const tglStr = t.tanggal ? (window.formatTanggal ? window.formatTanggal(t.tanggal) : t.tanggal) : new Date().toLocaleString('id-ID');
    const totalStr = window.formatRupiah ? window.formatRupiah(t.total) : 'Rp ' + Number(t.total).toLocaleString('id-ID');
    const bayarStr = window.formatRupiah ? window.formatRupiah(t.bayar) : 'Rp ' + Number(t.bayar).toLocaleString('id-ID');
    const kembaliStr = window.formatRupiah ? window.formatRupiah(t.kembalian) : 'Rp ' + Number(t.kembalian).toLocaleString('id-ID');

    printArea.innerHTML = `
        <div class="receipt-text" style="width: 100%; max-width: 80mm; margin: 0 auto; color: #000; font-family: 'Courier New', Courier, monospace; font-size: 10pt; line-height: 1.3;">
            <div class="receipt-header" style="text-align: center; margin-bottom: 10px;">
                ${kopLogo ? `<img src="${kopLogo}" style="max-height: 45px; margin-bottom: 6px; filter: grayscale(100%);">` : ''}
                <div style="font-weight: 800; font-size: 13pt; text-transform: uppercase;">${kopName}</div>
                ${kopAddress ? `<div style="font-size: 9pt;">${kopAddress}</div>` : ''}
                ${kopPhone ? `<div style="font-size: 9pt;">Telp: ${kopPhone}</div>` : ''}
            </div>
            
            <div style="font-size: 9pt; margin: 8px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 6px 0;">
                <div style="display: flex; justify-content: space-between;">
                    <span>No. Struk:</span>
                    <span style="font-weight: bold;">#TRS-${t.id || 'NEW'}</span>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Tanggal:</span>
                    <span>${tglStr}</span>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Kasir:</span>
                    <span>${kasirName}</span>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Pelanggan:</span>
                    <span style="font-weight: bold;">${pembeliName}</span>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Metode:</span>
                    <span>${t.metode || 'Tunai'}</span>
                </div>
            </div>
            
            <div style="margin: 8px 0;">
                ${itemsHtml}
            </div>
            
            <div class="total-row" style="border-top: 1px dashed #000; margin-top: 8px; padding-top: 8px;">
                <div style="display: flex; justify-content: space-between; font-weight: 800; font-size: 12pt;">
                    <span>TOTAL</span>
                    <span>${totalStr}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 10pt; margin-top: 3px;">
                    <span>Bayar</span>
                    <span>${bayarStr}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 10pt; font-weight: bold; margin-top: 2px;">
                    <span>Kembali</span>
                    <span>${kembaliStr}</span>
                </div>
            </div>
            
            <div class="receipt-footer" style="margin-top: 14px; border-top: 1px dashed #000; padding-top: 8px; text-align: center; font-size: 8.5pt;">
                <div>Terima Kasih Atas Kunjungan Anda</div>
                <div>Barang yang sudah dibeli tidak dapat ditukar/dikembalikan</div>
                <div style="margin-top: 5px; font-size: 7.5pt; opacity: 0.7;">Powered by <b>KKMP Kasir</b></div>
            </div>
        </div>
    `;

    document.body.classList.add('is-printing-receipt');
    setTimeout(() => {
        window.print();
        setTimeout(() => {
            document.body.classList.remove('is-printing-receipt');
        }, 500);
    }, 250);
};

// WhatsApp Sharing Feature
window.shareToWhatsApp = async (transaksiId, directTxData = null) => {
    let t = directTxData;
    if (!t && transaksiId) {
        try {
            const res = await window.apiGet(`laporan.php?type=detail_transaksi&id=${transaksiId}`);
            if (res && res.status === 'success' && res.data) {
                t = res.data;
            }
        } catch (e) {
            console.error('Error fetching transaction detail:', e);
        }
    }
    if (!t) return;

    let settings = { nama_koperasi: (window.getDefaultCoopName ? window.getDefaultCoopName() : 'KKMP') };
    try {
        const sRes = await window.apiGet('settings.php');
        if (sRes && sRes.status === 'success' && sRes.data) settings = { ...settings, ...sRes.data };
    } catch (e) {}

    const kopName = (settings.nama_koperasi || 'KKMP').toUpperCase();
    const items = t.items || [];
    
    let msg = `*STRUK DIGITAL ${kopName}*\n`;
    msg += `--------------------------------\n`;
    msg += `No. Struk: #TRS-${t.id || 'NEW'}\n`;
    msg += `Tanggal: ${t.tanggal ? (window.formatTanggal ? window.formatTanggal(t.tanggal) : t.tanggal) : new Date().toLocaleString('id-ID')}\n`;
    msg += `Kasir: ${(t.kasir_username || t.kasir || sessionStorage.getItem('kkmp_user') || 'Admin').toUpperCase()}\n`;
    msg += `Pelanggan: ${t.member_nama || 'UMUM (NON-ANGGOTA)'}\n`;
    msg += `Metode: ${t.metode || 'Tunai'}\n`;
    msg += `--------------------------------\n`;
    
    items.forEach(i => {
        const name = i.nama_produk || i.nama || 'Produk';
        const qty = i.qty || 1;
        const subtotal = i.subtotal || 0;
        const unitPrice = i.harga_jual || (subtotal / qty);
        msg += `${name}\n`;
        msg += `${qty}x @ ${window.formatRupiah ? window.formatRupiah(unitPrice) : unitPrice} = ${window.formatRupiah ? window.formatRupiah(subtotal) : subtotal}\n`;
    });
    
    msg += `--------------------------------\n`;
    msg += `*TOTAL: ${window.formatRupiah ? window.formatRupiah(t.total) : t.total}*\n`;
    msg += `Bayar: ${window.formatRupiah ? window.formatRupiah(t.bayar) : t.bayar}\n`;
    msg += `Kembali: ${window.formatRupiah ? window.formatRupiah(t.kembalian) : t.kembalian}\n`;
    msg += `--------------------------------\n`;
    msg += `_Terima kasih atas kunjungan Anda._\n`;
    msg += `_Dukung Koperasi Kelurahan Kita._`;

    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
};
