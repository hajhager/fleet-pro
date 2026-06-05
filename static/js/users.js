const Users = {
    _cache: [],

    async load() {
        this._cache = await API.get('/api/users') || [];
        const tbody = document.getElementById('users-table');
        if (!this._cache.length) {
            tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><div class="empty-state__icon">👥</div>لا يوجد مشرفون</div></td></tr>';
            return;
        }
        tbody.innerHTML = this._cache.map(u => `
            <tr>
                <td><strong>${u.name || '—'}</strong></td>
                <td><span style="font-family:var(--font-mono);font-size:12px">${u.username}</span></td>
                <td>${u.phone || '—'}</td>
                <td>${u.email || '—'}</td>
                <td><span class="badge badge--ok">${u.drivers_count} سائق</span></td>
                <td><span class="badge badge--ok">${u.vehicles_count} مركبة</span></td>
                <td class="page-sub">${Utils.fdate(u.created_at?.split('T')[0])}</td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn--secondary btn--sm btn--icon" onclick="UserModal.open(${u.id})" title="تعديل">✏️</button>
                        <button class="btn btn--secondary btn--sm" onclick="TransferModal.open(${u.id},'${u.name}')" title="نقل الصلاحيات">🔄</button>
                        <button class="btn btn--danger btn--sm btn--icon" onclick="Users.delete(${u.id},'${u.name}')" title="حذف">🗑</button>
                    </div>
                </td>
            </tr>`).join('');
    },

    async save() {
        const id   = document.getElementById('u-id').value;
        const data = {
            name:     document.getElementById('u-name').value,
            username: document.getElementById('u-username').value,
            password: document.getElementById('u-password').value,
            phone:    document.getElementById('u-phone').value,
            email:    document.getElementById('u-email').value,
            role:     'supervisor',
        };
        if (!data.name || !data.username) { Toast.show('أدخل الاسم واسم المستخدم', 'warn'); return; }
        if (!id && !data.password)        { Toast.show('كلمة المرور مطلوبة', 'warn'); return; }

        const res = id
            ? await API.put(`/api/users/${id}`, data)
            : await API.post('/api/users', data);

        if (res && (res.success || res.id)) {
            Toast.show(id ? 'تم التحديث ✅' : 'تمت الإضافة ✅');
            Modal.close('modal-user');
            this.load();
        } else {
            Toast.show(res?.error || 'حدث خطأ', 'err');
        }
    },

    async delete(id, name) {
        if (!confirm(`حذف المشرف "${name}" ؟\nسيتم إلغاء ربط جميع سائقيه ومركباته.`)) return;
        const res = await API.delete(`/api/users/${id}`);
        if (res?.success) { Toast.show('تم الحذف'); this.load(); }
        else Toast.show(res?.error || 'حدث خطأ', 'err');
    }
};

const UserModal = {
    open(id = null) {
        document.getElementById('u-id').value = id || '';
        document.getElementById('modal-user-title').textContent = id ? 'تعديل المشرف' : 'إضافة مشرف جديد';
        ['u-name','u-username','u-password','u-phone','u-email'].forEach(f => {
            const el = document.getElementById(f); if (el) el.value = '';
        });
        const pwdHint = document.getElementById('u-pwd-hint');
        if (pwdHint) pwdHint.style.display = id ? '' : 'none';

        if (id) {
            const u = Users._cache.find(x => x.id === id);
            if (u) {
                document.getElementById('u-name').value     = u.name     || '';
                document.getElementById('u-username').value = u.username || '';
                document.getElementById('u-phone').value    = u.phone    || '';
                document.getElementById('u-email').value    = u.email    || '';
            }
        }
        Modal.open('modal-user');
    }
};

const TransferModal = {
    _fromId:   null,
    _fromName: '',

    open(fromId, fromName) {
        this._fromId   = fromId;
        this._fromName = fromName;

        document.getElementById('transfer-from-name').textContent = fromName;

        const sel = document.getElementById('transfer-to-id');
        sel.innerHTML = '<option value="">— اختر المشرف المستهدف —</option>' +
            Users._cache
                .filter(u => u.id !== fromId)
                .map(u => `<option value="${u.id}">${u.name} (${u.drivers_count} سائق، ${u.vehicles_count} مركبة)</option>`)
                .join('');

        document.getElementById('transfer-what').value = 'all';
        document.getElementById('transfer-result').style.display = 'none';
        Modal.open('modal-transfer');
    },

    async execute() {
        const toId = document.getElementById('transfer-to-id').value;
        const what = document.getElementById('transfer-what').value;

        if (!toId) { Toast.show('اختر المشرف المستهدف', 'warn'); return; }

        const labels = { drivers: 'السائقون فقط', vehicles: 'المركبات فقط', all: 'كل شيء' };
        if (!confirm(`نقل (${labels[what]}) من "${this._fromName}" إلى المشرف المختار؟`)) return;

        const res = await API.post('/api/users/transfer', {
            from_id:  this._fromId,
            to_id:    parseInt(toId),
            transfer: what,
        });

        if (res?.success) {
            const t   = res.transferred;
            const msg = `تم النقل إلى ${res.to_name}: ${t.drivers ?? 0} سائق، ${t.vehicles ?? 0} مركبة`;
            document.getElementById('transfer-result').textContent = msg;
            document.getElementById('transfer-result').style.display = '';
            Toast.show('تم النقل بنجاح ✅');
            Users.load();
        } else {
            Toast.show(res?.error || 'حدث خطأ', 'err');
        }
    }
};

const ChangePassword = {
    open() {
        ['cp-old','cp-new','cp-confirm'].forEach(id => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
        document.getElementById('cp-error').style.display = 'none';
        Modal.open('modal-change-password');
    },

    async save() {
        const oldPass = document.getElementById('cp-old').value;
        const newPass = document.getElementById('cp-new').value;
        const confirm = document.getElementById('cp-confirm').value;
        const errEl   = document.getElementById('cp-error');

        errEl.style.display = 'none';
        if (!oldPass || !newPass) { errEl.textContent = 'أدخل كلمة المرور الحالية والجديدة'; errEl.style.display = ''; return; }
        if (newPass !== confirm)  { errEl.textContent = 'كلمة المرور الجديدة غير متطابقة';  errEl.style.display = ''; return; }
        if (newPass.length < 4)   { errEl.textContent = 'كلمة المرور قصيرة جداً';           errEl.style.display = ''; return; }

        const res = await API.post('/api/users/me/change-password', {
            old_password: oldPass,
            new_password: newPass,
        });

        if (res?.success) {
            Toast.show('تم تغيير كلمة المرور ✅');
            Modal.close('modal-change-password');
        } else {
            errEl.textContent   = res?.error || 'حدث خطأ';
            errEl.style.display = '';
        }
    }
};
