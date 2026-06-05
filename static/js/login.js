// ── Login page JS ────────────────────────────────────────────
let _resetUserId = null;

async function checkLicense() {
    const res = await fetch('/api/license/check').then(r => r.json()).catch(() => ({ status: 'ok' }));
    if (res.status === 'expired') {
        document.getElementById('license-overlay').classList.add('show');
        return;
    }
    if (res.status === 'ok' && res.mode === 'trial' && res.days_left <= 14) {
        const b = document.getElementById('trial-banner');
        b.style.display = 'block';
        b.innerHTML = `⚠️ فترة التجربة: تبقّى <strong>${res.days_left} يوم</strong>`;
    }
}

async function doActivate() {
    const code  = document.getElementById('license-code').value.trim();
    const errEl = document.getElementById('license-error');
    if (!code) return;
    const res = await fetch('/api/license/activate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
    }).then(r => r.json());
    if (res.success) {
        document.getElementById('license-overlay').classList.remove('show');
        alert('✅ ' + res.message);
    } else {
        errEl.style.display = '';
        setTimeout(() => errEl.style.display = 'none', 3000);
    }
}

async function doLogin() {
    const btn  = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    btn.disabled = true; btn.textContent = 'جاري التحقق...';
    errEl.style.display = 'none';
    try {
        const res = await fetch('/api/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: document.getElementById('username').value,
                password: document.getElementById('password').value,
            })
        }).then(r => r.json());
        if (res.success)                         { location.href = '/'; }
        else if (res.error === 'license_expired') { document.getElementById('license-overlay').classList.add('show'); }
        else { errEl.textContent = res.message || 'خطأ في بيانات الدخول'; errEl.style.display = ''; }
    } catch {
        errEl.textContent = 'تعذر الاتصال بالخادم'; errEl.style.display = '';
    }
    btn.disabled = false; btn.textContent = 'دخول إلى النظام';
}

// ── Forgot password flow ─────────────────────────────────────

function showForgotPassword() {
    _resetUserId = null;
    document.getElementById('fp-step1').style.display = '';
    document.getElementById('fp-step2').style.display = 'none';
    document.getElementById('fp-step3').style.display = 'none';
    document.getElementById('fp-msg').style.display    = 'none';
    document.getElementById('fp-username').value = '';
    Modal.open('modal-forgot');
}

async function requestOtp() {
    const username = document.getElementById('fp-username').value.trim();
    const msgEl    = document.getElementById('fp-msg');
    if (!username) { msgEl.textContent = 'أدخل اسم المستخدم'; msgEl.className = 'login-card__error'; msgEl.style.display = ''; return; }

    const res = await fetch('/api/auth/forgot-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username })
    }).then(r => r.json());

    if (res.success) {
        _resetUserId = res.user_id;
        document.getElementById('fp-step1').style.display = 'none';
        document.getElementById('fp-step2').style.display = '';
        msgEl.textContent  = res.message;
        msgEl.className    = 'fp-success';
        msgEl.style.display = '';
        // If OTP returned directly (no WhatsApp key), show it
        if (res.otp_code) {
            document.getElementById('fp-otp-hint').textContent = `الرمز: ${res.otp_code}`;
            document.getElementById('fp-otp-hint').style.display = '';
        }
    } else {
        msgEl.textContent  = res.error || 'حدث خطأ';
        msgEl.className    = 'login-card__error';
        msgEl.style.display = '';
    }
}

async function verifyOtp() {
    const code  = document.getElementById('fp-otp').value.trim();
    const msgEl = document.getElementById('fp-msg');
    if (!code) { msgEl.textContent = 'أدخل رمز التحقق'; msgEl.style.display = ''; return; }
    document.getElementById('fp-step2').style.display = 'none';
    document.getElementById('fp-step3').style.display = '';
    document.getElementById('fp-otp-val').value = code;
}

async function doResetPassword() {
    const newPass  = document.getElementById('fp-new-pass').value;
    const confirm  = document.getElementById('fp-confirm-pass').value;
    const otpCode  = document.getElementById('fp-otp-val').value;
    const msgEl    = document.getElementById('fp-msg');

    msgEl.style.display = 'none';
    if (!newPass || newPass.length < 4) { msgEl.textContent = 'كلمة المرور قصيرة جداً'; msgEl.style.display = ''; return; }
    if (newPass !== confirm)            { msgEl.textContent = 'كلمة المرور غير متطابقة'; msgEl.style.display = ''; return; }

    const res = await fetch('/api/auth/reset-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: _resetUserId, otp_code: otpCode, new_password: newPass })
    }).then(r => r.json());

    if (res.success) {
        msgEl.textContent  = res.message;
        msgEl.className    = 'fp-success';
        msgEl.style.display = '';
        document.getElementById('fp-step3').style.display = 'none';
        setTimeout(() => Modal.close('modal-forgot'), 2000);
    } else {
        msgEl.textContent  = res.error || 'حدث خطأ';
        msgEl.className    = 'login-card__error';
        msgEl.style.display = '';
    }
}

const Modal = {
    open(id)  { document.getElementById(id)?.classList.add('open'); },
    close(id) { document.getElementById(id)?.classList.remove('open'); }
};

document.getElementById('password').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
document.getElementById('license-code').addEventListener('keydown', e => { if (e.key === 'Enter') doActivate(); });
checkLicense();
