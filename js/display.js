// Customer Display Logic for KKMP
// Uses BroadcastChannel API for real-time tab sync

const bc = new BroadcastChannel('kkmp_customer_display');

const screenIdle = document.getElementById('screen-idle');
const screenActive = document.getElementById('screen-active');
const screenFinish = document.getElementById('screen-finish');

const cartListDisplay = document.getElementById('customer-cart-list');
const totalDisplay = document.getElementById('customer-total');
const itemCountDisplay = document.getElementById('active-item-count');

const lastNameDisplay = document.getElementById('last-item-name');
const lastPriceDisplay = document.getElementById('last-item-price');

const finishKembali = document.getElementById('finish-kembali');

bc.onmessage = (event) => {
    const { type, data } = event.data;
    console.log("Display Received Event:", type, data);

    switch (type) {
        case 'UPDATE_CART':
            handleUpdateCart(data);
            break;
        case 'IDLE':
            showScreen('idle');
            break;
        case 'FINISH_TRANSACTION':
            handleFinish(data);
            break;
    }
};

function showScreen(screenId) {
    [screenIdle, screenActive, screenFinish].forEach(s => s.classList.add('d-none'));
    
    if (screenId === 'idle') screenIdle.classList.remove('d-none');
    if (screenId === 'active') screenActive.classList.remove('d-none');
    if (screenId === 'finish') screenFinish.classList.remove('d-none');
}

function handleUpdateCart(data) {
    const { cart, total, memberName } = data;

    if (!cart || cart.length === 0) {
        showScreen('idle');
        return;
    }

    showScreen('active');
    
    // Update Member Name
    const memberDisplay = document.getElementById('customer-member-name');
    if (memberDisplay) {
        memberDisplay.innerText = memberName || "Bukan Anggota";
    }

    // Update List
    cartListDisplay.innerHTML = '';
    cart.forEach(item => {
        const div = document.createElement('div');
        div.className = 'item-row';
        div.innerHTML = `
            <div class="item-info">
                <h4>${item.nama}</h4>
                <span>${item.qty} x ${formatRupiah(item.harga)}</span>
            </div>
            <div class="item-price">
                ${formatRupiah(item.subtotal)}
            </div>
        `;
        cartListDisplay.appendChild(div);
    });

    // Update Totals
    totalDisplay.innerText = formatRupiah(total);
    itemCountDisplay.innerText = `${cart.length} ITEMS`;

    // Update Last Item Card
    const lastItem = cart[cart.length - 1];
    lastNameDisplay.innerText = lastItem.nama.toUpperCase();
    lastPriceDisplay.innerText = formatRupiah(lastItem.harga);

    // Auto scroll to bottom
    cartListDisplay.scrollTo({ top: cartListDisplay.scrollHeight, behavior: 'smooth' });
}

function handleFinish(data) {
    const { kembalian } = data;
    finishKembali.innerText = formatRupiah(kembalian || 0);
    showScreen('finish');

    // Return to idle after 10 seconds
    setTimeout(() => {
        showScreen('idle');
    }, 10000);
}

// Initial State
document.addEventListener('DOMContentLoaded', () => {
    initBranding();
    showScreen('idle');
});

async function initBranding() {
    const defaultName = (typeof window.getDefaultCoopName === 'function') ? window.getDefaultCoopName() : 'KKMP';
    const escapeHtml = (str) => String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const applyDisplayBrand = (brandName, brandLogo) => {
        const cleanName = (brandName || defaultName).trim();
        const upperName = cleanName.toUpperCase();

        const idleBrandName = document.getElementById('idle-brand-name');
        if (idleBrandName) {
            idleBrandName.textContent = upperName;
        }

        const footerBrandName = document.getElementById('footer-brand-name');
        if (footerBrandName) {
            footerBrandName.textContent = upperName;
        }

        document.title = `${upperName} - Layar Pelanggan`;

        const activeLogo = brandLogo || 'assets/logo.png?v=21';
        if (brandLogo && typeof window.applyDynamicFavicon === 'function') {
            window.applyDynamicFavicon(brandLogo);
        }

        const headerBrand = document.getElementById('display-header-brand');
        if (headerBrand) {
            const logoHtml = `<img src="${escapeHtml(activeLogo)}" alt="${escapeHtml(upperName)}" style="height:36px;max-width:52px;object-fit:contain;" class="rounded-1 border p-1 bg-white">`;
            const nameHtml = upperName.startsWith('KKMP ')
                ? `KKMP <span>${escapeHtml(upperName.slice(5))}</span>`
                : `<span>${escapeHtml(upperName)}</span>`;
            headerBrand.innerHTML = `${logoHtml}${nameHtml}`;
        }

        const idleLogoContainer = document.getElementById('idle-logo-container');
        if (idleLogoContainer) {
            idleLogoContainer.innerHTML = `<div class="bg-white rounded-4 p-4 shadow-lg d-inline-flex align-items-center justify-content-center" style="max-width:260px;max-height:220px;"><img src="${escapeHtml(activeLogo)}" alt="${escapeHtml(upperName)}" style="max-height:170px;max-width:210px;object-fit:contain;"></div>`;
        }

        const footerLogoContainer = document.getElementById('footer-logo-container');
        if (footerLogoContainer) {
            footerLogoContainer.innerHTML = `
                <img src="${escapeHtml(activeLogo)}" alt="${escapeHtml(upperName)}" style="height: 40px; margin-right: 15px; background: white; border-radius: 5px; padding: 2px; object-fit: contain;">
                <span class="fs-4" id="footer-brand-name">${escapeHtml(upperName)}</span>
            `;
        }
    };

    try {
        applyDisplayBrand(defaultName, '');

        let apiApplied = false;
        if (typeof window.apiGet === 'function') {
            try {
                const res = await window.apiGet('settings.php?action=branding');
                if (res && res.status === 'success' && res.data && (res.data.nama_koperasi || res.data.logo)) {
                    applyDisplayBrand(res.data.nama_koperasi || defaultName, res.data.logo || '');
                    apiApplied = true;
                }
            } catch (apiErr) {
                console.warn("Display Branding API Error:", apiErr);
            }
        }

        if (!apiApplied && typeof window.getData === 'function' && window.STORAGE_KEYS) {
            const settings = window.getData(window.STORAGE_KEYS.SETTINGS) || {};
            if (settings.nama_koperasi || settings.name || settings.logo) {
                applyDisplayBrand(settings.nama_koperasi || settings.name || defaultName, settings.logo || '');
            }
        }
    } catch (err) {
        console.error("Display Branding Error:", err);
    }
}
