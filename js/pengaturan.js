// Settings & Security Logic for KKMP Master

const initSettings = async () => {
    try {
        console.log("KKMP Settings Engine: Initializing...");
        
        // 1. Role Access Verification
        const role = sessionStorage.getItem('kkmp_role');
        const adminSection = document.getElementById('admin-user-management');
        const maintenanceSection = document.getElementById('admin-data-maintenance');
        
        if (role === 'admin') {
            console.log("Access Level: ADMINISTRATIVE");
            if (adminSection) adminSection.classList.remove('d-none');
            if (maintenanceSection) maintenanceSection.classList.remove('d-none');
            await window.renderAccountList();
            await window.renderAuditLogs();
        } else {
            console.log("Access Level: RESTRICTED");
        }

        // 2. Load Branding & Payment Info
        const res = await window.apiGet('settings.php');
        if (res && res.status === 'success') {
            const settings = res.data;
            if (document.getElementById('set-name')) document.getElementById('set-name').value = settings.nama_koperasi || '';
            if (document.getElementById('set-address')) document.getElementById('set-address').value = settings.alamat || '';
            if (document.getElementById('set-phone')) document.getElementById('set-phone').value = settings.telepon || '';
            if (document.getElementById('set-pokok-default')) document.getElementById('set-pokok-default').value = settings.pokok_default || 100000;
            if (document.getElementById('set-wajib-default')) document.getElementById('set-wajib-default').value = settings.wajib_default || 50000;
            if (document.getElementById('set-point-trans')) document.getElementById('set-point-trans').value = settings.point_rate_trans || 1;
            if (document.getElementById('set-point-nominal')) document.getElementById('set-point-nominal').value = settings.point_rate_nominal || 10000;
            if (document.getElementById('set-modal-awal')) document.getElementById('set-modal-awal').value = settings.modal_awal || 0;
            
            if (document.getElementById('preview-logo')) {
                const preview = document.getElementById('preview-logo');
                preview.src = settings.logo || 'assets/logo.png?v=21';
                preview.classList.remove('d-none');
                document.getElementById('preview-icon')?.classList.add('d-none');
            }

            if (document.getElementById('set-bank')) document.getElementById('set-bank').value = settings.bank_name || '';
            if (document.getElementById('set-rekening')) document.getElementById('set-rekening').value = settings.bank_account || '';
            if (document.getElementById('set-atas-nama')) document.getElementById('set-atas-nama').value = settings.bank_holder || '';
            
            const qrisSrc = settings.qris_image || settings.qris || settings.qrisImage;
            if (qrisSrc && document.getElementById('preview-qris')) {
                const previewQris = document.getElementById('preview-qris');
                previewQris.src = qrisSrc;
                previewQris.classList.remove('d-none');
                document.getElementById('qris-preview-icon')?.classList.add('d-none');
            }
        }
        
        try {
            const resLaporan = await window.apiGet('laporan.php?type=dana_operasional');
            if (resLaporan && resLaporan.status === 'success' && document.getElementById('display-total-dana-operasional')) {
                let totalFund = 0;
                resLaporan.data.forEach(item => totalFund += parseFloat(item.dana_operasional || 0));
                document.getElementById('display-total-dana-operasional').innerText = window.formatRupiah(totalFund);
            }
        } catch (e) {}

        console.log("KKMP Settings Engine: Success");
    } catch (err) {
        console.error("KKMP Settings Engine: Failed", err);
    }
};

window.closeAccountForm = () => {
    const container = document.getElementById('account-form-container');
    if (container) container.classList.add('d-none');
};

window.renderAccountList = async () => {
    try {
        const res = await window.apiGet('users.php');
        const auth = res && res.status === 'success' ? res.data : [];
        window.usersData = auth; // save globally to be used in openAccountModal
        const userTableBody = document.getElementById('user-table-body');
        if (!userTableBody) return;

        userTableBody.innerHTML = auth.map((u, i) => `
            <tr class="align-middle">
                <td class="ps-3 py-3">
                    <div class="fw-bold text-dark">${u.username}</div>
                    <div class="badge ${u.role === 'admin' ? 'bg-danger' : 'bg-primary'} x-small" style="font-size: 0.65rem; letter-spacing: 0.5px;">${u.role.toUpperCase()}</div>
                </td>
                <td class="text-end pe-3">
                    <div class="action-container justify-content-end">
                        <button class="btn-action-table btn-edit" onclick="window.openAccountModal(${i})" title="Edit Akun">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn-action-table btn-delete" onclick="window.deleteAccount(${u.id})" title="Hapus">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="2" class="text-center p-3 text-muted">Belum ada akun tambahan.</td></tr>';
    } catch (e) { console.error("renderAccountList Error:", e); }
};

window.openAccountModal = (index = -1) => {
    try {
        const auth = window.usersData || [];
        const form = document.getElementById('form-account');
        const container = document.getElementById('account-form-container');
        if (!container) return;
        
        if (form) form.reset();
        
        const accountIndexEl = document.getElementById('account-index');
        const accountIdEl = document.getElementById('account-id');
        const usernameInput = document.getElementById('acc-username');
        const passwordInput = document.getElementById('acc-password');
        const roleInput = document.getElementById('acc-role');
        const title = document.getElementById('inlineFormTitle');
        
        if (accountIndexEl) accountIndexEl.value = index;
        if (usernameInput) usernameInput.readOnly = false;
        
        if (index !== -1 && auth[index]) {
            const acc = auth[index];
            if (accountIdEl) accountIdEl.value = acc.id;
            if (usernameInput) usernameInput.value = acc.username;
            if (passwordInput) {
                passwordInput.value = '';
                passwordInput.placeholder = '(Kosongkan jika password tidak diubah)';
            }
            if (roleInput) roleInput.value = acc.role;
            if (title) title.innerText = 'Edit Akun: ' + acc.username;
            if (acc.username === 'admin' && usernameInput) usernameInput.readOnly = true;
        } else {
            if (accountIdEl) accountIdEl.value = '';
            if (usernameInput) usernameInput.value = '';
            if (passwordInput) {
                passwordInput.value = '';
                passwordInput.placeholder = 'Masukkan password akun';
            }
            if (title) title.innerText = 'Tambah Akun Baru';
        }
        
        container.classList.remove('d-none');
        container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
        console.error("KKMP Error openAccountModal:", err);
    }
};

window.deleteAccount = async (id) => {
    const auth = window.usersData || [];
    const acc = auth.find(u => u.id == id);
    if (acc && acc.username === 'admin') return alert("Akun Admin Utama tidak bisa dihapus!");
    if (confirm(`Hapus akun ini?`)) {
        try {
            const res = await window.apiDelete(`users.php?id=${id}`);
            if (res && res.status === 'success') {
                await window.renderAccountList();
            } else {
                alert(res.message || 'Gagal menghapus akun.');
            }
        } catch (e) {
            alert('Terjadi kesalahan saat menghapus akun.');
        }
    }
};

const initPengaturanPage = () => {
    initSettings();

    let logoBase64 = '';
    let qrisBase64 = '';

    const logoInput = document.getElementById('set-logo');
    if (logoInput) {
        logoInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(event) {
                const img = new Image();
                img.onload = function() {
                    const canvas = document.createElement('canvas');
                    const MAX_SIZE = 300;
                    let width = img.width, height = img.height;
                    if (width > height) { if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; } } 
                    else { if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; } }
                    canvas.width = width; canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.clearRect(0, 0, width, height);
                    ctx.drawImage(img, 0, 0, width, height);
                    logoBase64 = canvas.toDataURL('image/png');
                    const preview = document.getElementById('preview-logo');
                    if (preview) {
                        preview.src = logoBase64;
                        preview.classList.remove('d-none');
                        document.getElementById('preview-icon')?.classList.add('d-none');
                    }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    const qrisInput = document.getElementById('set-qris');
    if (qrisInput) {
        qrisInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(event) {
                const img = new Image();
                img.onload = function() {
                    const canvas = document.createElement('canvas');
                    const MAX_SIZE = 400;
                    let width = img.width, height = img.height;
                    if (width > height) { if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; } } 
                    else { if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; } }
                    canvas.width = width; canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    qrisBase64 = canvas.toDataURL('image/jpeg', 0.8);
                    const preview = document.getElementById('preview-qris');
                    if (preview) {
                        preview.src = qrisBase64;
                        preview.classList.remove('d-none');
                        document.getElementById('qris-preview-icon')?.classList.add('d-none');
                    }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    const formAcc = document.getElementById('form-account');
    if (formAcc) {
        formAcc.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('account-id')?.value;
            const payload = {
                username: document.getElementById('acc-username').value.trim().toLowerCase(),
                role: document.getElementById('acc-role').value
            };
            
            const pwd = document.getElementById('acc-password').value;
            if (pwd) payload.password = pwd;

            try {
                if (id) {
                    const res = await window.apiPut(`users.php?id=${id}`, payload);
                    if (res && res.status === 'success') {
                        alert("Akun berhasil diperbarui!");
                    } else {
                        alert(res.message || 'Gagal mengubah akun.');
                        return;
                    }
                } else {
                    if (!pwd) return alert("Password diperlukan untuk akun baru.");
                    const res = await window.apiPost('users.php', payload);
                    if (res && res.status === 'success') {
                        alert("Akun berhasil ditambahkan!");
                    } else {
                        alert(res.message || 'Gagal menambah akun.');
                        return;
                    }
                }
                window.closeAccountForm(); 
                await window.renderAccountList();
            } catch (err) {
                alert('Terjadi kesalahan.');
            }
        });
    }

    const formBrand = document.getElementById('form-branding');
    if (formBrand) {
        formBrand.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                nama_koperasi: document.getElementById('set-name').value,
                alamat: document.getElementById('set-address').value,
                telepon: document.getElementById('set-phone').value,
                pokok_default: parseInt(document.getElementById('set-pokok-default').value),
                wajib_default: parseInt(document.getElementById('set-wajib-default').value),
                point_rate_trans: parseInt(document.getElementById('set-point-trans').value),
                point_rate_nominal: parseInt(document.getElementById('set-point-nominal').value),
                modal_awal: parseInt(document.getElementById('set-modal-awal').value) || 0
            };
            if (logoBase64) payload.logo = logoBase64;
            
            try {
                const res = await window.apiPost('settings.php', payload);
                if (res && res.status === 'success') {
                    alert("Identitas Koperasi Berhasil Diperbarui!");
                    location.reload();
                } else alert("Gagal menyimpan.");
            } catch (err) { alert("Error"); }
        });
    }

    const formPayment = document.getElementById('form-payment');
    if (formPayment) {
        formPayment.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                bank_name: document.getElementById('set-bank').value.toUpperCase(),
                bank_account: document.getElementById('set-rekening').value,
                bank_holder: document.getElementById('set-atas-nama').value
            };
            if (qrisBase64) payload.qris_image = qrisBase64;

            try {
                const res = await window.apiPost('settings.php', payload);
                if (res && res.status === 'success') {
                    alert("Informasi Pembayaran Berhasil Diperbarui!");
                    location.reload();
                } else alert("Gagal menyimpan.");
            } catch (err) { alert("Error"); }
        });
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPengaturanPage);
} else {
    initPengaturanPage();
}

window.importSystemData = async (input) => {
    const file = input.files[0];
    if (!file || !confirm("PENTING: Seluruh data saat ini akan digantikan oleh data dari file backup.\\n\\nLanjutkan pemulihan database?")) return;

    const label = input.parentElement; 
    const oldHtml = label.innerHTML;
    
    label.style.pointerEvents = 'none';
    label.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>MEMULIHKAN...';

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const warehouse = JSON.parse(e.target.result);
            const res = await window.apiPost('system.php?action=import', warehouse);
            if (res && res.status === 'success') {
                window.writeLog("IMPOR_DATA", `Berhasil memulihkan basis data.`);
                label.innerHTML = '<i class="fas fa-check-circle me-2"></i>BERHASIL!';
                label.className = label.className.replace('btn-outline-dark', 'btn-success');
                setTimeout(() => location.reload(), 1000);
            } else {
                throw new Error(res.message || "Gagal memulihkan.");
            }
        } catch (err) { 
            console.error("Restore Error:", err);
            alert("GAGAL MEMULIHKAN DATABASE: " + err.message); 
            label.innerHTML = oldHtml;
            label.style.pointerEvents = 'auto';
        }
    };
    reader.readAsText(file);
};

window.renderAuditLogs = async () => {
    try {
        const list = document.getElementById('audit-log-body');
        if (!list) return;
        const res = await window.apiGet('audit.php');
        const logs = res && res.status === 'success' ? res.data : [];
        list.innerHTML = logs.map(log => `
            <tr>
                <td class="ps-4 py-3">
                    <div class="fw-bold text-dark">${new Date(log.created_at).toLocaleDateString('id-ID')}</div>
                    <div class="x-small text-muted">${new Date(log.created_at).toLocaleTimeString('id-ID')}</div>
                </td>
                <td><span class="badge bg-light text-dark border fw-normal px-2">${log.username}</span></td>
                <td><span class="fw-bold text-kkmp" style="font-size: 0.85rem;">${log.action}</span></td>
                <td class="text-muted small">${log.details}</td>
            </tr>
        `).join('') || '<tr><td colspan="4" class="text-center py-5 text-muted italic">Belum ada log aktivitas.</td></tr>';
    } catch (e) { console.error("renderAuditLogs Error:", e); }
};

window.factoryResetSystem = async () => {
    try {
        if (!confirm("⚠️ PERINGATAN: SELURUH DATA AKAN DIHAPUS TOTAL!\\n\\nApakah Anda yakin ingin mengembalikan sistem ke status MASTER TEMPLATE?")) return;
        
        const confirmStr = prompt("Ketik 'RESET' untuk konfirmasi pembersihan total:");
        if (confirmStr === "RESET") {
            const btn = document.activeElement;
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>MENCUCI DATA...'; }
            
            console.log("KKMP Maintenance: Starting Factory Reset...");
            
            const res = await window.apiPost('system.php?action=factory_reset', {});
            if (res && res.status === 'success') {
                sessionStorage.removeItem('kkmp_user');
                sessionStorage.removeItem('kkmp_role');
                sessionStorage.removeItem('kkmp_user_id');
                sessionStorage.removeItem('kkmp_is_login');
                alert("BERHASIL! Sistem telah menjadi MASTER TEMPLATE murni.\\n\\nKlik OK untuk memuat ulang sistem.");
                window.location.href = 'login.html';
            } else {
                alert("Gagal melakukan reset: " + (res.message || 'Unknown error'));
            }
        } else {
            console.log("Konfirmasi Reset Gagal atau Dibatalkan oleh User.");
        }
    } catch (e) { 
        console.error("Gagal Reset:", e);
        alert("Gagal Reset: " + e.message); 
        location.reload();
    }
};

window.toggleSidebar = () => {
    document.getElementById('sidebarMenu')?.classList.toggle('show-mobile');
    document.querySelector('.sidebar-overlay')?.classList.toggle('show');
};
