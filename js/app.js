// ============================================================
// 🚀 KKMP KASIR - CORE ENGINE (v2.0 Client-Server PHP/MySQL)
// ============================================================
// Menggantikan seluruh lapisan Firebase & LocalStorage
// dengan REST API fetch() ke backend PHP.
// ============================================================

const API = window.API_BASE_URL || '/api';

// Global Kopabadi Royal Blue & Amber Gold theme override (wins over inline <style> in all pages)
(function injectKopabadiTheme() {
    if (document.getElementById('kopabadi-theme-override')) return;
    const style = document.createElement('style');
    style.id = 'kopabadi-theme-override';
    style.textContent = `
        :root {
            --kkmp-red: #1e3a8a !important;
            --kkmp-red-dark: #172554 !important;
            --kkmp-red-light: #dbeafe !important;
        }
        .sidebar .nav-link:hover,
        aside#sidebarMenu .nav-link:hover {
            color: #1e3a8a !important;
            background: #eff6ff !important;
        }
        .sidebar .nav-link.active,
        aside#sidebarMenu .nav-link.active {
            color: #1e3a8a !important;
            background: #dbeafe !important;
            border-left: 3px solid #f59e0b !important;
        }
        .sidebar .nav-link.active i,
        aside#sidebarMenu .nav-link.active i,
        aside#sidebarMenu ul.nav .nav-link.active i,
        .sidebar .nav-link.active:hover i,
        .sidebar .nav-link.active:focus i {
            color: #1e3a8a !important;
        }
        .sidebar-brand,
        .sidebar-brand i,
        .sidebar-brand .text-danger,
        .mobile-header .text-danger,
        .main-content h1 .text-danger,
        .main-content h2 .text-danger,
        .main-content h3 .text-danger,
        .main-content h4 .text-danger,
        .main-content h5 .text-danger,
        .main-content .text-danger:not(.badge):not(.alert):not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="void"]):not([onclick*="reject"]) {
            color: #1e3a8a !important;
        }
        .bg-danger:not(.badge):not(.alert) {
            background-color: #1e3a8a !important;
        }
        .bg-danger-subtle {
            background-color: #dbeafe !important;
        }
        .border-danger {
            border-color: #1e3a8a !important;
        }
        .sidebar-footer .btn-danger,
        .btn-action-primary,
        .btn-danger:not(.btn-sm):not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="reject"]):not([onclick*="void"]) {
            background: #1e3a8a !important;
            border-color: #1e3a8a !important;
            color: #ffffff !important;
        }
        .sidebar-footer .btn-danger:hover,
        .btn-action-primary:hover,
        .btn-danger:not(.btn-sm):not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="reject"]):not([onclick*="void"]):hover {
            background: #172554 !important;
            border-color: #172554 !important;
        }
        .btn-outline-danger:not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="reject"]):not([onclick*="void"]) {
            color: #1e3a8a !important;
            border-color: #1e3a8a !important;
        }
        .btn-outline-danger:not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="reject"]):not([onclick*="void"]):hover,
        .btn-outline-danger:not([onclick*="delete"]):not([onclick*="hapus"]):not([onclick*="reject"]):not([onclick*="void"]).active {
            background: #1e3a8a !important;
            border-color: #1e3a8a !important;
            color: #ffffff !important;
        }
        .nav-pills .nav-link.active {
            background-color: #1e3a8a !important;
            color: #ffffff !important;
        }
        .btn-pos-amber {
            background: #f59e0b !important;
            border-color: #f59e0b !important;
            color: #ffffff !important;
        }
        .btn-pos-amber:hover {
            background: #d97706 !important;
            border-color: #d97706 !important;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
})();

// Auto unhide page
const revealPage = () => {
    if (document.body) {
        document.body.style.opacity = '1';
        document.body.classList.add('page-ready');
        const shield = document.getElementById('flicker-shield');
        if (shield) shield.remove();
    }
};
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', revealPage);
} else {
    revealPage();
}

// Fallback safety timer
setTimeout(revealPage, 500);

// ==========================================
// Backward Compatibility Stubs
// (Agar file legacy yang belum di-migrate tidak crash)
// ==========================================
window.STORAGE_KEYS = window.STORAGE_KEYS || {
    PRODUK: 'kkmp_produk', TRANSAKSI: 'kkmp_transaksi', MEMBERS: 'kkmp_members',
    KATEGORI: 'kkmp_kategori', AUTH: 'kkmp_auth', MODAL: 'kkmp_modal',
    SETTINGS: 'kkmp_branding', SAVINGS: 'kkmp_savings', BEBAN: 'kkmp_beban',
    SHU_HISTORY: 'kkmp_shu_history', AUDIT_LOG: 'kkmp_audit_log',
    VOID_LOG: 'kkmp_void_log', CLOSING_HISTORY: 'kkmp_closing_history',
    SUPPLIERS: 'kkmp_suppliers', PURCHASES: 'kkmp_purchases', SETUP_DONE: 'kkmp_setup_done'
};
var STORAGE_KEYS = window.STORAGE_KEYS;
window.getData = window.getData || ((key) => { try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : null; } catch(e) { return null; } });
window.saveData = window.saveData || ((key, data) => { localStorage.setItem(key, JSON.stringify(data)); return Promise.resolve(); });
var getData = window.getData;
var saveData = window.saveData;

// ==========================================
// Single-Tenant Config (Koperasi Konsumen Karyawan APP Abadi)
// ==========================================
window.getDefaultCoopName = () => 'Koperasi Konsumen Karyawan APP Abadi';

// ==========================================
// API Helper Functions (Terpusat & Single-Tenant)
// ==========================================
const getApiHeaders = () => {
    return {
        'Content-Type': 'application/json',
        'X-User-Name': sessionStorage.getItem('kkmp_user') || 'admin',
        'X-User-Role': sessionStorage.getItem('kkmp_role') || 'admin'
    };
};

const buildApiUrl = (endpoint) => {
    return `${API}/${endpoint}`;
};

const apiRequest = async (method, endpoint, data = null) => {
    try {
        const opts = {
            method,
            headers: getApiHeaders(),
            credentials: 'include'
        };
        if (data !== null) {
            opts.body = JSON.stringify(data);
        }
        const res = await fetch(buildApiUrl(endpoint), opts);
        const rawText = await res.text();
        try {
            return JSON.parse(rawText);
        } catch (parseErr) {
            const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
            console.error(`API ${method} Invalid JSON [${endpoint}] HTTP ${res.status}:`, rawText);
            return {
                status: 'error',
                message: `Respons server tidak valid (HTTP ${res.status})${snippet ? ': ' + snippet : ''}`
            };
        }
    } catch (err) {
        console.error(`API ${method} Error [${endpoint}]:`, err);
        return { status: 'error', message: `Gagal terhubung ke server (${err.message || 'koneksi terputus'}).` };
    }
};

window.apiGet = (endpoint) => apiRequest('GET', endpoint);
window.apiPost = (endpoint, data = {}) => apiRequest('POST', endpoint, data);
window.apiPut = (endpoint, data = {}) => apiRequest('PUT', endpoint, data);
window.apiDelete = (endpoint) => apiRequest('DELETE', endpoint);

var apiGet = window.apiGet;
var apiPost = window.apiPost;
var apiPut = window.apiPut;
var apiDelete = window.apiDelete;

// ==========================================
// RBAC: Access Control Security Settings
// ==========================================
const ADMIN_ONLY_PAGES = [
    'produk.html', 'supplier.html', 'belanja.html', 'laporan.html', 
    'pengeluaran.html', 'neraca.html', 'pengaturan.html', 'opname.html',
    'pinjaman.html', 'payroll.html'
];
const VIEW_ONLY_ROLES = ['pengurus', 'pengawas'];

// ==========================================
// Customer Display Channel
// ==========================================
let customerChannel;
try {
    customerChannel = new BroadcastChannel('kkmp_customer_display');
} catch(e) {
    console.warn('BroadcastChannel not supported');
}

window.syncToDisplay = (cart, total, memberName = "Bukan Anggota") => {
    if (customerChannel) {
        customerChannel.postMessage({
            type: 'UPDATE_CART',
            data: { cart, total, memberName }
        });
    }
};

// ==========================================
// Audit Log (Server-side)
// ==========================================
window.writeLog = async (action, details) => {
    const currentUser = sessionStorage.getItem('kkmp_user') || 'System';
    try {
        await window.apiPost('audit.php', {
            user: currentUser.toUpperCase(),
            action: action,
            details: details
        });
    } catch (err) {
        console.warn('Audit log failed:', err);
    }
};

// ==========================================
// Auth Check (Server-side Session)
// ==========================================
window.checkAuth = async () => {
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    
    // Halaman publik tidak perlu auth
    if (currentPath === 'login.html' || currentPath === 'cek-saldo.html') {
        // Untuk login page, load branding
        if (currentPath === 'login.html') {
            try {
                const res = await window.apiGet('settings.php?action=branding');
                if (res.status === 'success' && res.data) {
                    const logoEl = document.getElementById('login-logo');
                    if (logoEl && res.data.logo) {
                        logoEl.src = res.data.logo;
                    }
                    const nameEl = document.getElementById('login-koperasi-name');
                    if (nameEl && res.data.nama_koperasi) {
                        nameEl.textContent = res.data.nama_koperasi;
                    }
                }
            } catch(e) { /* ignore */ }
        }
        return;
    }
    
    // Cek session di server
    const isLogin = sessionStorage.getItem('kkmp_is_login') === 'true';
    const userRole = (sessionStorage.getItem('kkmp_role') || '').toLowerCase();

    if (!isLogin) {
        window.location.href = 'login.html';
        return;
    }

    // Role Security Guard
    if (userRole === 'kasir' && ADMIN_ONLY_PAGES.includes(currentPath)) {
        alert("🔒 AKSES DIBATASI\nAnda tidak memiliki izin untuk mengakses halaman ini.");
        window.location.href = 'app.html';
        return;
    }

    // Dynamic UI Hiding
    const applyHiding = async () => {
        // Branding Sidebar - ambil dari API
        try {
            const res = await window.apiGet('settings.php?action=branding');
            if (res.status === 'success' && res.data) {
                window.KKMP_BRANDING = res.data;
                const sidebarBrand = document.querySelector('.sidebar-brand');
                if (sidebarBrand) {
                    if (res.data.logo) {
                        sidebarBrand.innerHTML = `<img src="${res.data.logo}" height="35" class="me-2 bg-white rounded-1 p-1 shadow-sm border" style="max-width: 50px; object-fit: contain;"> <span>${(res.data.nama_koperasi || 'KKMP').toUpperCase()}</span>`;
                    } else {
                        sidebarBrand.innerHTML = `<i class="fas fa-store text-danger"></i> <span class="text-dark">${(res.data.nama_koperasi || 'KKMP').toUpperCase()}</span>`;
                    }
                }
                if (res.data.nama_koperasi) {
                    if (typeof window.applyCoopBrandElements === 'function') {
                        window.applyCoopBrandElements(res.data.nama_koperasi);
                    }
                    if (document.title && document.title.includes(' - ')) {
                        const lastDash = document.title.lastIndexOf(' - ');
                        const pageLabel = document.title.slice(lastDash + 3).trim();
                        document.title = `${res.data.nama_koperasi.toUpperCase()} - ${pageLabel}`;
                    }
                }
            }
        } catch(e) { /* ignore */ }

        // Powered By Footer
        const sidebar = document.querySelector('.sidebar');
        if (sidebar && !document.getElementById('branding-footer')) {
            const footer = document.createElement('div');
            footer.id = 'branding-footer';
            footer.className = 'text-center mt-3 pb-3';
            footer.style.cssText = 'font-size: 10px; opacity: 0.7; letter-spacing: 1px; color: #666; font-family: "Outfit", sans-serif;';
            footer.innerHTML = `Powered by <a href="https://digitalforapp.com/" target="_blank" class="fw-bold text-danger text-decoration-none">DigitalForApp</a>`;
            const sidebarFooter = document.querySelector('.sidebar-footer');
            if (sidebarFooter) sidebarFooter.after(footer);
            else sidebar.appendChild(footer);
        }

        if (userRole === 'admin') return;

        // READ-ONLY MODE (Pengurus & Pengawas)
        if (VIEW_ONLY_ROLES.includes(userRole)) {
            const selectorsToHide = [
                'button.btn-success:not([onclick*="render"]):not([onclick*="show"])', 
                'button.btn-primary:not(.nav-link):not([onclick*="render"]):not([onclick*="show"])', 
                'button.btn-danger:not([onclick*="logout"]):not([onclick*="render"]):not(.btn-sm)', 
                'button[onclick*="showAdd"]', 'button[onclick*="save"]', 'button[onclick*="delete"]',
                'button[onclick*="edit"]', '.floating-btn', '.action-buttons', '.add-btn-container',
                '.admin-only'
            ];
            selectorsToHide.forEach(sel => {
                document.querySelectorAll(sel).forEach(el => {
                    if (!el.classList.contains('nav-link')) {
                        el.style.setProperty('display', 'none', 'important');
                    }
                });
            });
            document.querySelectorAll('input, select, textarea').forEach(el => {
                el.disabled = true;
                el.style.opacity = "1";
                el.style.cursor = "default";
            });
            if (!document.getElementById('view-only-badge')) {
                const badge = document.createElement('div');
                badge.id = 'view-only-badge';
                badge.style.cssText = 'position:fixed; top:70px; right:20px; z-index:9999; background:#ffc107; color:#000; padding:5px 15px; border-radius:50px; font-weight:bold; font-size:12px; box-shadow:0 4px 10px rgba(0,0,0,0.1); border:2px solid #fff;';
                badge.innerHTML = `<i class="fas fa-eye me-2"></i>MODE MONITORING (${userRole.toUpperCase()})`;
                document.body.appendChild(badge);
            }
            return;
        }

        // KASIR MODE - Hide admin nav
        const navLinks = document.querySelectorAll('.nav-link');
        navLinks.forEach(link => {
            const href = link.getAttribute('href');
            if (ADMIN_ONLY_PAGES.includes(href)) {
                const item = link.closest('.nav-item');
                if (item) item.style.setProperty('display', 'none', 'important');
            }
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyHiding);
    } else {
        applyHiding();
    }
};

// ==========================================
// Logout (Server + Client)
// ==========================================
window.logoutUser = async () => {
    try {
        await window.apiPost('auth.php?action=logout');
    } catch(e) { /* ignore */ }
    sessionStorage.removeItem('kkmp_is_login');
    sessionStorage.removeItem('kkmp_user');
    sessionStorage.removeItem('kkmp_role');
    window.location.href = 'login.html';
};

// ==========================================
// Format Utilities (Tetap Client-Side)
// ==========================================
window.formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(number || 0);
};

window.formatRibuan = (stringNum) => {
    return String(stringNum).replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

window.formatTanggal = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

window.capitalizeText = (str) => {
    if (!str) return '-';
    return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

// ==========================================
// Toast Notification
// ==========================================
window.showToast = (message) => {
    let container = document.getElementById('kkmp-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'kkmp-toast-container';
        container.style.cssText = 'position: fixed; bottom: 85px; left: 50%; transform: translateX(-50%); z-index: 10000; text-align: center;';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'animate-fade bg-dark text-white rounded-pill px-4 py-2 mb-2 shadow-lg small fw-bold';
    toast.style.cssText = 'border: 1px solid rgba(255,255,255,0.1); opacity: 0; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); display: inline-block;';
    toast.innerHTML = message;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '1'; toast.style.transform = 'translateY(-10px)'; }, 100);
    setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateY(10px)'; }, 3500);
    setTimeout(() => { toast.remove(); }, 4000);
};

// ==========================================
// Global Database Export (via API)
// ==========================================
window.exportSystemData = async () => {
    try {
        const res = await window.apiGet('system.php?action=export');
        if (res.status === 'success') {
            const jsonString = JSON.stringify(res.data, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const dateStr = new Date().toISOString().split('T')[0];
            const fileName = `BACKUP_KKMP_${dateStr}.json`;

            if (window.showSaveFilePicker) {
                const fileHandle = await window.showSaveFilePicker({
                    suggestedName: fileName,
                    types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }]
                });
                const writable = await fileHandle.createWritable();
                await writable.write(blob);
                await writable.close();
            } else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(a.href);
            }
            window.writeLog("EKSPOR_DATA", "Berhasil mengekspor basis data.");
            window.showToast("<i class='fas fa-file-export me-2'></i>Database Berhasil Diekspor!");
        } else {
            alert('Gagal mengekspor: ' + (res.message || 'Unknown error'));
        }
    } catch (err) {
        console.warn("Ekspor batal/gagal:", err);
    }
};

// ==========================================
// VOID Purchase (via API)
// ==========================================
window.voidPurchaseData = async (purchaseId) => {
    try {
        const res = await window.apiPost(`belanja.php?action=void&id=${purchaseId}`);
        if (res.status === 'success') {
            window.writeLog('VOID_BELANJA', `Membatalkan belanja ID: ${purchaseId}. Stok dikembalikan.`);
            return true;
        }
        alert('Gagal void belanja: ' + (res.message || ''));
        return false;
    } catch (err) {
        console.error('Void purchase error:', err);
        return false;
    }
};

// ==========================================
// WhatsApp Receipt Sharing (via API)
// ==========================================
window.shareToWhatsApp = async (id) => {
    try {
        const res = await window.apiGet(`laporan.php?type=detail_transaksi&id=${id}`);
        if (res.status !== 'success' || !res.data) return;
        const t = res.data;

        let phone = "";
        let namaUser = "Pelanggan";

        if (t.member_nama) {
            namaUser = t.member_nama;
            // Coba ambil telp dari member
            if (t.member_id) {
                const mRes = await window.apiGet(`member.php?id=${t.member_id}`);
                if (mRes.status === 'success' && mRes.data) {
                    phone = mRes.data.telp || "";
                }
            }
        }

        if (!phone) {
            phone = prompt("Masukkan nomor WhatsApp pelanggan (contoh: 0812...):");
            if (!phone) return;
        }

        phone = phone.replace(/[^0-9]/g, '');
        if (phone.startsWith('0')) phone = '62' + phone.substring(1);
        if (!phone.startsWith('62')) phone = '62' + phone;

        let itemsText = "";
        if (t.items && Array.isArray(t.items)) {
            t.items.forEach(it => {
                itemsText += `- ${it.nama_produk} (x${it.qty}): ${formatRupiah(it.subtotal)}\n`;
            });
        }

        // Ambil nama koperasi
        let kopName = "KKMP KASIR";
        try {
            const sRes = await window.apiGet('settings.php?action=branding');
            if (sRes.status === 'success' && sRes.data) {
                kopName = (sRes.data.nama_koperasi || kopName).toUpperCase();
            }
        } catch(e) {}

        const msg = `*STRUK DIGITAL ${kopName}*\n` +
                    `--------------------------\n` +
                    `No. Struk: #${t.id}\n` +
                    `Tanggal: ${new Date(t.tanggal).toLocaleString('id-ID')}\n` +
                    `Kasir: ${(t.kasir_username || 'Admin').toUpperCase()}\n` +
                    `Pembeli: ${namaUser.toUpperCase()}\n` +
                    `--------------------------\n` +
                    `${itemsText}` +
                    `--------------------------\n` +
                    `*TOTAL: ${formatRupiah(t.total)}*\n` +
                    `Bayar: ${formatRupiah(t.bayar)}\n` +
                    `Kembali: ${formatRupiah(t.kembalian)}\n` +
                    `Metode: ${t.metode}\n` +
                    `--------------------------\n` +
                    `Terimakasih telah berbelanja di ${kopName}!\n\n` +
                    `_Simpan struk ini sebagai bukti transaksi resmi._`;

        const waUrl = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`;
        window.open(waUrl, '_blank');
    } catch (err) {
        console.error('WhatsApp share error:', err);
    }
};

// ==========================================
// Navigation Engine & Network Status
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('page-ready');

    // Network Status Indicator
    const netStatus = document.createElement('div');
    netStatus.id = 'kkmp-net-status';
    netStatus.style.cssText = 'position: fixed; top: -50px; left: 50%; transform: translateX(-50%); z-index: 9999; padding: 6px 20px; border-bottom-left-radius: 12px; border-bottom-right-radius: 12px; font-weight: bold; font-family: "Outfit", sans-serif; font-size: 0.85rem; color: white; transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); text-align: center; box-shadow: 0 4px 15px rgba(0,0,0,0.1);';
    document.body.appendChild(netStatus);

    const updateOnlineStatus = () => {
        if (navigator.onLine) {
            netStatus.style.backgroundColor = '#10b981';
            netStatus.innerHTML = '<i class="fas fa-wifi me-2"></i>Sistem Online (Live)';
            netStatus.style.top = '0';
            setTimeout(() => { netStatus.style.top = '-50px'; }, 3000);
        } else {
            netStatus.style.backgroundColor = '#dc3545';
            netStatus.innerHTML = '<i class="fas fa-plane-slash me-2"></i>Koneksi Terputus';
            netStatus.style.top = '0';
        }
    };
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    if (!navigator.onLine) updateOnlineStatus();

    // Top Progress Bar
    const progressBar = document.createElement('div');
    progressBar.id = 'nav-progress-bar';
    document.body.appendChild(progressBar);

    // Intercept internal navigation
    document.addEventListener('click', (e) => {
        const anchor = e.target.closest('a');
        if (anchor && anchor.href &&
            anchor.href.includes('.html') &&
            !anchor.getAttribute('target') &&
            !anchor.href.includes('#') &&
            anchor.origin === window.location.origin) {

            const currentPath = window.location.pathname.split('/').pop() || 'index.html';
            const targetPath = anchor.getAttribute('href').split('/').pop() || 'index.html';
            if (currentPath === targetPath) return;

            e.preventDefault();
            const targetHref = anchor.href;
            progressBar.style.width = '30%';
            setTimeout(() => { progressBar.style.width = '75%'; }, 150);

            const main = document.querySelector('.main-content');
            if (main) main.classList.add('fade-out');

            setTimeout(() => {
                progressBar.style.width = '100%';
                window.location.href = targetHref;
            }, 250);
        }
    });

    // Smooth Logout Enhancement
    const oldLogout = window.logoutUser;
    window.logoutUser = async () => {
        const main = document.querySelector('.main-content');
        if (main) main.classList.add('fade-out');
        progressBar.style.width = '100%';
        setTimeout(async () => {
            if (typeof oldLogout === 'function') await oldLogout();
            else {
                sessionStorage.clear();
                window.location.href = 'login.html';
            }
        }, 300);
    };
});

// ==========================================
// Init: Run Auth Check
// ==========================================
try {
    window.checkAuth();
} catch (e) {
    console.error("KKMP App Error: Auth check failed", e);
}


// ==========================================
// Dynamic Branding & Document Title Updater
// ==========================================
(function initDynamicBranding() {
    const defaultCoopName = 'Koperasi Konsumen Karyawan APP Abadi';
    window.getDefaultCoopName = () => defaultCoopName;

    window.applyCoopBrandElements = (brandName) => {
        if (!brandName || !String(brandName).trim()) return;
        const clean = String(brandName).trim();
        document.querySelectorAll('[data-brand-name]').forEach(el => {
            el.textContent = (el.getAttribute('data-brand-uppercase') === 'true')
                ? clean.toUpperCase()
                : clean;
        });
    };
    
    // Update Page Title if it contains KKMP
    if (document.title && document.title.includes('KKMP')) {
        const parts = document.title.split('-');
        const pageName = parts.length > 1 ? parts[parts.length - 1].trim() : document.title;
        document.title = `${defaultCoopName} - ${pageName}`;
    }

    // Update Sidebar Brand text & dynamic brand placeholders
    const applySidebarBrand = () => {
        const liveName = window.KKMP_BRANDING && window.KKMP_BRANDING.nama_koperasi;
        const brandSpan = document.querySelector('.sidebar-brand span');
        if (brandSpan && !liveName) {
            brandSpan.innerHTML = `KOPKAR <span class="text-danger">APP ABADI</span>`;
        }
        window.applyCoopBrandElements(liveName || window.getDefaultCoopName());

        // Inject Pinjaman & Potong Gaji links if missing from page sidebar
        const navList = document.querySelector('#sidebarMenu ul.nav, .sidebar ul.nav');
        if (navList && !navList.querySelector('a[href="pinjaman.html"]')) {
            const currentPath = window.location.pathname.split('/').pop() || 'index.html';
            const memberAnchor = navList.querySelector('a[href="member.html"]');
            const pinjamanLi = document.createElement('li');
            pinjamanLi.className = 'nav-item';
            pinjamanLi.innerHTML = `<a class="nav-link ${currentPath === 'pinjaman.html' ? 'active' : ''}" href="pinjaman.html"><i class="fas fa-hand-holding-usd"></i> Pinjaman</a>`;
            const payrollLi = document.createElement('li');
            payrollLi.className = 'nav-item';
            payrollLi.innerHTML = `<a class="nav-link ${currentPath === 'payroll.html' ? 'active' : ''}" href="payroll.html"><i class="fas fa-file-invoice"></i> Potong Gaji</a>`;
            if (memberAnchor && memberAnchor.closest('.nav-item')) {
                const memberLi = memberAnchor.closest('.nav-item');
                memberLi.after(payrollLi);
                memberLi.after(pinjamanLi);
            } else {
                navList.appendChild(pinjamanLi);
                navList.appendChild(payrollLi);
            }
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applySidebarBrand);
    } else {
        applySidebarBrand();
    }
})();

// ==========================================
// Global Mobile Sidebar Toggle
// ==========================================
window.toggleSidebar = () => {
    document.getElementById('sidebarMenu')?.classList.toggle('show-mobile');
    document.querySelector('.sidebar-overlay')?.classList.toggle('show');
};