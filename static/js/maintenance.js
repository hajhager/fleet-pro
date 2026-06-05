const Maintenance = {
    async load() {
        const data  = await API.get('/api/maintenance') || [];
        const tbody = document.getElementById('maintenance-table');

        if (!data.length) {
            tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-state__icon">🔧</div>لا يوجد سجل صيانة</div></td></tr>';
            return;
        }

        const dotColor = { 'تغيير زيت': 'var(--success)', 'فحص دوري': 'var(--primary)', 'إصلاح': 'var(--danger)' };

        tbody.innerHTML = data.map(m => `
            <tr>
                <td>
                    <strong>${m.plate_number}</strong>
                    <br><span class="page-sub">${m.vehicle_type || ''}</span>
                </td>
                <td>
                    <span style="display:inline-flex;align-items:center;gap:5px">
                        <span style="width:8px;height:8px;border-radius:50%;background:${dotColor[m.maintenance_type] || '#888'};display:inline-block"></span>
                        ${m.maintenance_type}
                    </span>
                </td>
                <td>${Utils.fdate(m.maintenance_date)}</td>
                <td>${m.kilometers ? Utils.fnum(m.kilometers) + ' كم' : '—'}</td>
                <td>${m.cost       ? Utils.fnum(m.cost)       + ' ر.س' : '—'}</td>
                <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${m.description || '—'}
                </td>
                <td class="sup-col" style="display:${window.APP_ROLE==='supervisor'?'none':''}">${m.supervisor_name || '—'}</td>
            </tr>`).join('');
    },

    async save() {
        const payload = {
            vehicle_id:       document.getElementById('m-vehicle').value,
            maintenance_type: document.getElementById('m-type').value,
            maintenance_date: document.getElementById('m-date').value,
            kilometers:       document.getElementById('m-km').value   || null,
            cost:             document.getElementById('m-cost').value || null,
            description:      document.getElementById('m-desc').value,
        };

        const res = await API.post('/api/maintenance', payload);
        if (res && (res.success || res.id)) {
            Toast.show('تم التسجيل ✅');
            Modal.close('modal-maintenance');
            this.load();
        } else {
            Toast.show(res?.error || 'حدث خطأ', 'err');
        }
    }
};


const MaintModal = {
    async open() {
        const vehicles = await API.get('/api/vehicles') || [];
        document.getElementById('m-vehicle').innerHTML =
            vehicles.map(v => `<option value="${v.id}">${v.plate_number} — ${v.vehicle_type || ''}</option>`).join('');

        document.getElementById('m-date').value = Utils.today();
        ['m-km', 'm-cost', 'm-desc'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });

        Modal.open('modal-maintenance');
    }
};
