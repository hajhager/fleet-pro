const Vehicles = {
    _cache: [],

    async load(q = '') {
        this._cache = await API.get(`/api/vehicles?q=${encodeURIComponent(q)}`) || [];
        const tbody = document.getElementById('vehicles-table');

        if (!this._cache.length) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="empty-state__icon">🚗</div>لا يوجد مركبات</div></td></tr>';
            return;
        }

        const statusMap = {
            active:      ['badge--active', 'نشطة'],
            maintenance: ['badge--maint',  'صيانة'],
            inactive:    ['badge--off',    'متوقفة'],
        };

        tbody.innerHTML = this._cache.map(v => {
            const [cls, label] = statusMap[v.status] || ['badge--off', v.status];
            return `
                <tr>
                    <td><strong style="color:var(--primary)">${v.plate_number}</strong></td>
                    <td>${v.vehicle_type || '—'} <span class="page-sub">${v.model_year ? `(${v.model_year})` : ''}</span></td>
                    <td><span style="font-family:var(--font-mono);font-size:12px">${v.chassis_number || '—'}</span></td>
                    <td>${Utils.daysBadge(v.registration_days, v.registration_expiry)}</td>
                    <td><span class="badge ${cls}">${label}</span></td>
                    <td>${v.current_driver?.dn || '—'}</td>
                    <td>${v.company_name ? `<span class="badge badge--off">${v.company_name}</span>` : '—'}</td>
                    <td>${v.monthly_rent ? Utils.fnum(v.monthly_rent) + ' ر.س' : '—'}</td>
                    <td class="sup-col" style="display:${window.APP_ROLE==='supervisor'?'none':''}">${v.supervisor_name || '—'}</td>
                    <td>
                        <div class="btn-group">
                            <button class="btn btn--secondary btn--sm btn--icon"
                                    onclick="VehicleModal.open(${v.id})" title="تعديل">✏️</button>
                            <button class="btn btn--danger btn--sm btn--icon"
                                    onclick="Vehicles.delete(${v.id}, '${v.plate_number}')" title="حذف">🗑</button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    async save() {
        const id = document.getElementById('v-id').value;
        const payload = {
            plate_number:        document.getElementById('v-plate').value,
            vehicle_type:        document.getElementById('v-type').value,
            model_year:          document.getElementById('v-year').value         || null,
            chassis_number:      document.getElementById('v-chassis').value,
            registration_date:   document.getElementById('v-regd').value         || null,
            registration_expiry: document.getElementById('v-rege').value         || null,
            status:              document.getElementById('v-status').value,
            rental_company_id:   document.getElementById('v-rental-company')?.value || null,
            monthly_rent:        document.getElementById('v-monthly-rent')?.value   || 0,
            rent_start_date:     document.getElementById('v-rent-start')?.value     || null,
            rent_end_date:       document.getElementById('v-rent-end')?.value       || null,
        };

        if (!payload.plate_number) { Toast.show('أدخل رقم اللوحة', 'warn'); return; }

        const res = id
            ? await API.put(`/api/vehicles/${id}`, payload)
            : await API.post('/api/vehicles', payload);

        if (res && (res.success || res.id)) {
            Toast.show('تم الحفظ ✅');
            Modal.close('modal-vehicle');
            this.load();
        } else {
            Toast.show(res?.error || 'حدث خطأ', 'err');
        }
    },

    async delete(id, plate) {
        if (!confirm(`حذف المركبة "${plate}" ؟`)) return;
        await API.delete(`/api/vehicles/${id}`);
        Toast.show('تم الحذف');
        this.load();
    }
};


const VehicleModal = {
    async open(id = null) {
        document.getElementById('v-id').value = id || '';
        document.getElementById('modal-vehicle-title').textContent = id ? 'تعديل المركبة' : 'إضافة مركبة';

        // Load rental companies into selector
        if (!RentalCompanies._cache.length) await RentalCompanies.load();
        const sel = document.getElementById('v-rental-company');
        if (sel) sel.innerHTML = RentalCompanies.getOptions();

        const v = id ? (Vehicles._cache.find(x => x.id === id) || {}) : {};
        document.getElementById('v-plate').value   = v.plate_number        || '';
        document.getElementById('v-type').value    = v.vehicle_type        || '';
        document.getElementById('v-year').value    = v.model_year          || '';
        document.getElementById('v-chassis').value = v.chassis_number      || '';
        document.getElementById('v-regd').value    = v.registration_date   || '';
        document.getElementById('v-rege').value    = v.registration_expiry || '';
        document.getElementById('v-status').value  = v.status              || 'active';

        // Rental fields
        const rcSel = document.getElementById('v-rental-company');
        if (rcSel) rcSel.value = v.rental_company_id || '';
        const rentEl = document.getElementById('v-monthly-rent');
        if (rentEl) rentEl.value = v.monthly_rent || '';
        const rsEl = document.getElementById('v-rent-start');
        if (rsEl) rsEl.value = v.rent_start_date || '';
        const reEl = document.getElementById('v-rent-end');
        if (reEl) reEl.value = v.rent_end_date || '';

        Modal.open('modal-vehicle');
    }
};
