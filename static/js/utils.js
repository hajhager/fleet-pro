const Utils = {
    fdate(str) {
        if (!str) return '—';
        try {
            return new Date(str + 'T00:00:00').toLocaleDateString('ar-SA', {
                year: 'numeric', month: 'short', day: 'numeric'
            });
        } catch {
            return str;
        }
    },

    fnum(n) {
        return (n == null || n === '') ? '—' : Number(n).toLocaleString('ar-SA');
    },

    today() {
        return new Date().toISOString().split('T')[0];
    },

    daysBadge(days, dateStr) {
        if (!dateStr) return '<span class="page-sub">—</span>';
        if (days == null)  return `<span class="badge badge--ok">${this.fdate(dateStr)}</span>`;
        if (days < 0)      return `<span class="badge badge--danger">منتهية</span>`;
        if (days === 0)    return `<span class="badge badge--danger">ينتهي اليوم</span>`;
        if (days <= 7)     return `<span class="badge badge--danger">${days} أيام</span>`;
        if (days <= 30)    return `<span class="badge badge--warning">${days} يوم</span>`;
        return `<span class="badge badge--ok">${this.fdate(dateStr)}</span>`;
    },

    expiryClass(days) {
        if (days == null || days > 30) return '';
        return days <= 7 ? 'info-row__value--expired' : 'info-row__value--near';
    },

    expiryText(dateStr, days) {
        if (!dateStr) return '—';
        const label = days == null ? '' : days >= 0 ? ` (${days} يوم)` : ' (منتهية)';
        return Utils.fdate(dateStr) + label;
    }
};


const Toast = {
    show(msg, type = 'ok') {
        const el = document.createElement('div');
        el.className = `toast toast--${type}`;
        el.textContent = msg;
        document.getElementById('toast-container').appendChild(el);
        setTimeout(() => el.remove(), 3500);
    }
};


const Modal = {
    open(id)  { document.getElementById(id)?.classList.add('open'); },
    close(id) { document.getElementById(id)?.classList.remove('open'); },

    _init() {
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', e => {
                if (e.target === overlay) overlay.classList.remove('open');
            });
        });
    }
};


const Lightbox = {
    open(path) {
        const img = document.getElementById('lightbox-img');
        const pdf = document.getElementById('lightbox-pdf');
        const lb  = document.getElementById('lightbox');

        if (path.endsWith('.pdf')) {
            pdf.src = path; pdf.style.display = 'block';
            img.style.display = 'none';
        } else {
            img.src = path; img.style.display = 'block';
            pdf.src = '';   pdf.style.display = 'none';
        }
        lb.classList.add('open');
    },

    close() {
        const lb = document.getElementById('lightbox');
        lb.classList.remove('open');
        document.getElementById('lightbox-img').src = '';
        document.getElementById('lightbox-pdf').src = '';
    }
};


const Nav = {
    _loaders: {},

    register(name, fn) { this._loaders[name] = fn; },

    show(name) {
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.getElementById(`page-${name}`)?.classList.add('active');
        document.getElementById(`nav-${name}`)?.classList.add('active');
        this._loaders[name]?.();
    }
};


const Upload = {
    preview(input, btnId) {
        const file = input.files[0];
        if (!file) return;
        const btn    = document.getElementById(btnId);
        const key    = btnId.replace('upbtn-', '');
        const statEl = document.getElementById(`upstat-${key}`);

        btn.classList.add('has-file');
        if (statEl) statEl.textContent = '✅ ' + file.name.substring(0, 18) + (file.name.length > 18 ? '…' : '');

        btn.querySelectorAll('img.upload-btn__preview').forEach(i => i.remove());

        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = e => {
                const img = document.createElement('img');
                img.src = e.target.result;
                img.className = 'upload-btn__preview';
                btn.insertBefore(img, btn.firstChild);
                const icon = btn.querySelector('.upload-btn__icon');
                if (icon) icon.style.display = 'none';
            };
            reader.readAsDataURL(file);
        } else {
            const icon = btn.querySelector('.upload-btn__icon');
            if (icon) { icon.style.display = ''; icon.textContent = '📄'; }
        }
    },

    markUploaded(btnId, path) {
        const btn    = document.getElementById(btnId);
        if (!btn) return;
        const key    = btnId.replace('upbtn-', '');
        const statEl = document.getElementById(`upstat-${key}`);
        const icon   = btn.querySelector('.upload-btn__icon');

        btn.classList.add('has-file');
        if (statEl) statEl.textContent = '✅ تم الرفع';
        btn.querySelectorAll('img.upload-btn__preview').forEach(i => i.remove());

        if (path && !path.endsWith('.pdf')) {
            const img = document.createElement('img');
            img.src = path; img.className = 'upload-btn__preview';
            btn.insertBefore(img, btn.firstChild);
            if (icon) icon.style.display = 'none';
        } else {
            if (icon) { icon.style.display = ''; icon.textContent = '📄'; }
        }
    },

    resetBtn(btnId, defaultIcon) {
        const btn    = document.getElementById(btnId);
        if (!btn) return;
        const key    = btnId.replace('upbtn-', '');
        const statEl = document.getElementById(`upstat-${key}`);
        const icon   = btn.querySelector('.upload-btn__icon');
        const fileEl = btn.querySelector('input[type=file]');

        btn.classList.remove('has-file');
        btn.querySelectorAll('img.upload-btn__preview').forEach(i => i.remove());
        if (statEl) statEl.textContent = '';
        if (icon)   { icon.style.display = ''; icon.textContent = defaultIcon; }
        if (fileEl) fileEl.value = '';
    },

    async send(inputId, entity, entityId, field) {
        const input = document.getElementById(inputId);
        if (!input?.files[0]) return;
        const fd = new FormData();
        fd.append('file', input.files[0]);
        await fetch(`/api/upload/${entity}/${entityId}/${field}`, { method: 'POST', body: fd });
    }
};


const Search = {
    _timer: null,

    query(q) {
        clearTimeout(this._timer);
        const el = document.getElementById('search-results');
        if (!q.trim()) { el.style.display = 'none'; return; }

        this._timer = setTimeout(async () => {
            const data = await API.get(`/api/search?q=${encodeURIComponent(q)}`) || [];
            if (!data.length) { el.style.display = 'none'; return; }

            el.style.display = 'block';
            el.innerHTML = data.map(r => `
                <div class="search-results__item" onclick="Search.select('${r.type}', ${r.id})">
                    <span class="tag--${r.type}">${r.type === 'driver' ? 'سائق' : 'مركبة'}</span>
                    <div>
                        <div class="search-results__title">${r.title}</div>
                        <div class="search-results__sub">${r.subtitle}</div>
                    </div>
                </div>`).join('');
        }, 280);
    },

    select(type, id) {
        document.getElementById('search-results').style.display = 'none';
        document.getElementById('search-input').value = '';
        if (type === 'driver') Drivers.showDetail(id);
        else Nav.show('vehicles');
    }
};

document.addEventListener('click', e => {
    if (!e.target.closest('.topbar__search')) {
        document.getElementById('search-results').style.display = 'none';
    }
});
