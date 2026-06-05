const Accidents = {
    async load() {
        const data  = await API.get('/api/accidents') || [];
        const tbody = document.getElementById('accidents-table');

        if (!data.length) {
            tbody.innerHTML = '<tr><td colspan="10"><div class="empty-state"><div class="empty-state__icon">🚨</div>لا يوجد حوادث</div></td></tr>';
            return;
        }

        tbody.innerHTML = data.map(a => `
            <tr>
                <td><strong>${a.plate_number}</strong></td>
                <td>${a.dn || '—'}</td>
                <td>${Utils.fdate(a.accident_date)}</td>
                <td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${a.description || '—'}
                </td>
                <td>
                    <strong style="color:${a.fault_percentage > 50 ? 'var(--danger)' : 'var(--text-2)'}">
                        ${a.fault_percentage}%
                    </strong>
                </td>
                <td>${a.estimate_amount ? Utils.fnum(a.estimate_amount) + ' ر.س' : '—'}</td>
                <td>
                    ${a.njm_report_path
                        ? `<a href="${a.njm_report_path}" target="_blank" class="btn btn--secondary btn--sm">⭐ عرض</a>`
                        : '<span class="page-sub">—</span>'}
                </td>
                <td>
                    ${a.estimates_path
                        ? `<a href="${a.estimates_path}" target="_blank" class="btn btn--secondary btn--sm">📊 عرض</a>`
                        : `<button class="btn btn--secondary btn--sm" onclick="AccidentModal.open(${a.id})">⬆ رفع</button>`}
                </td>
                <td>
                    <span class="badge badge--${a.status === 'open' ? 'open' : 'closed'}">
                        ${a.status === 'open' ? 'مفتوح' : 'مغلق'}
                    </span>
                </td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn--secondary btn--sm btn--icon"
                                onclick="AccidentModal.open(${a.id})" title="تعديل">✏️</button>
                        ${a.status === 'open'
                            ? `<button class="btn btn--success btn--sm" onclick="Accidents.close(${a.id})">إغلاق</button>`
                            : ''}
                    </div>
                </td>
            </tr>`).join('');
    },

    async save() {
        const id = document.getElementById('a-id').value;
        const payload = {
            vehicle_id:       document.getElementById('a-vehicle').value,
            driver_id:        document.getElementById('a-driver').value  || null,
            accident_date:    document.getElementById('a-date').value,
            description:      document.getElementById('a-desc').value,
            fault_percentage: document.getElementById('a-fault').value   || 0,
            estimate_amount:  document.getElementById('a-estimate').value || null,
            status:           document.getElementById('a-status').value,
        };

        if (!payload.vehicle_id || !payload.accident_date) {
            Toast.show('اختر المركبة والتاريخ', 'warn');
            return;
        }

        let accidentId = id ? parseInt(id) : null;

        if (id) {
            const res = await API.put(`/api/accidents/${id}`, payload);
            if (!res?.success) { Toast.show(res?.error || 'حدث خطأ', 'err'); return; }
        } else {
            const res = await API.post('/api/accidents', payload);
            if (!res?.id)      { Toast.show(res?.error || 'حدث خطأ', 'err'); return; }
            accidentId = res.id;
        }

        await Upload.send('upfile-anjm', 'accident', accidentId, 'njm_report');
        await Upload.send('upfile-aest', 'accident', accidentId, 'estimates');

        Toast.show(id ? 'تم التحديث ✅' : 'تم تسجيل الحادث ✅');
        Modal.close('modal-accident');
        this.load();
    },

    async close(id) {
        await API.put(`/api/accidents/${id}`, { status: 'closed' });
        Toast.show('تم إغلاق ملف الحادث');
        this.load();
    }
};


const AccidentModal = {
    async open(editId = null) {
        const vehicles = await API.get('/api/vehicles') || [];
        const drivers  = await API.get('/api/drivers')  || [];

        document.getElementById('a-vehicle').innerHTML =
            vehicles.map(v => `<option value="${v.id}">${v.plate_number}</option>`).join('');

        document.getElementById('a-driver').innerHTML =
            '<option value="">— بلا سائق —</option>' +
            drivers.map(d => `<option value="${d.id}">${d.name}</option>`).join('');

        document.getElementById('a-id').value = editId || '';
        document.getElementById('modal-accident-title').textContent = editId ? 'تعديل بيانات الحادث' : 'تسجيل حادث جديد';

        ['a-date','a-fault','a-estimate','a-desc'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        document.getElementById('a-status').value = 'open';
        if (!editId) document.getElementById('a-date').value = Utils.today();

        Upload.resetBtn('upbtn-anjm', '⭐');
        Upload.resetBtn('upbtn-aest', '📊');
        document.getElementById('link-anjm').style.display = 'none';
        document.getElementById('link-aest').style.display = 'none';

        if (editId) {
            const a = await API.get(`/api/accidents/${editId}`);
            if (!a) return;
            document.getElementById('a-vehicle').value  = a.vehicle_id       || '';
            document.getElementById('a-driver').value   = a.driver_id        || '';
            document.getElementById('a-date').value     = a.accident_date    || '';
            document.getElementById('a-fault').value    = a.fault_percentage || 0;
            document.getElementById('a-estimate').value = a.estimate_amount  || '';
            document.getElementById('a-status').value   = a.status           || 'open';
            document.getElementById('a-desc').value     = a.description      || '';

            if (a.njm_report_path) {
                Upload.markUploaded('upbtn-anjm', a.njm_report_path);
                const link = document.getElementById('link-anjm');
                link.href = a.njm_report_path;
                link.style.display = '';
            }
            if (a.estimates_path) {
                Upload.markUploaded('upbtn-aest', a.estimates_path);
                const link = document.getElementById('link-aest');
                link.href = a.estimates_path;
                link.style.display = '';
            }
        }

        Modal.open('modal-accident');
    }
};
