const Drivers = {
    _cache: [],

    async load(q = '') {
        this._cache = await API.get(`/api/drivers?q=${encodeURIComponent(q)}`) || [];
        const tbody = document.getElementById('drivers-table');
        document.getElementById('drivers-count').textContent = `${this._cache.length} سائق`;

        if (!this._cache.length) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="empty-state__icon">👤</div>لا يوجد سائقون</div></td></tr>';
            return;
        }

        tbody.innerHTML = this._cache.map(d => {
            const lic = d.license;
            return `
                <tr>
                    <td>
                        <div class="driver-cell" onclick="Drivers.showDetail(${d.id})">
                            <div class="driver-cell__thumb">
                                ${d.photo_path ? `<img src="${d.photo_path}" alt="">` : '👤'}
                            </div>
                            <div>
                                <div class="driver-cell__name">${d.name}</div>
                                <div class="driver-cell__phone">${d.phone || ''}</div>
                            </div>
                        </div>
                    </td>
                    <td><span style="font-family:var(--font-mono);font-size:12px">${d.id_number}</span></td>
                    <td>${d.phone || '—'}</td>
                    <td>${Utils.daysBadge(d.residence_days, d.residence_expiry)}</td>
                    <td>${lic ? Utils.daysBadge(d.license_days, lic.expiry_date) : '<span class="page-sub">—</span>'}</td>
                    <td>${d.authorization ? `<strong>${d.authorization.plate_number}</strong>` : '—'}</td>
                    <td style="display:${window.APP_ROLE==='supervisor'?'none':''}" class="sup-col">${d.supervisor_name || '—'}</td>
                    <td>
                        <div class="btn-group">
                            <button class="btn btn--secondary btn--sm btn--icon"
                                    onclick="Drivers.showDetail(${d.id})" title="عرض">👁</button>
                            <button class="btn btn--secondary btn--sm btn--icon"
                                    onclick="DriverModal.open(${d.id})" title="تعديل">✏️</button>
                            <button class="btn btn--danger btn--sm btn--icon"
                                    onclick="Drivers.delete(${d.id}, '${d.name}')" title="حذف">🗑</button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    async showDetail(id) {
        const d = await API.get(`/api/drivers/${id}`);
        if (!d) return;

        document.getElementById('detail-driver-name').textContent = d.name;
        document.getElementById('detail-edit-btn').onclick = () => DriverModal.open(id);

        const lic  = d.license;
        const auth = d.authorization;

        const docs = [
            { label: 'الصورة الشخصية', icon: '👤', path: d.photo_path,          entity: 'driver',  eid: id,                  field: 'photo'        },
            { label: 'الهوية / الإقامة', icon: '🪪', path: d.id_card_path,       entity: 'driver',  eid: id,                  field: 'id_card'      },
            { label: 'رخصة القيادة',    icon: '📄', path: d.license_img_path,    entity: 'driver',  eid: id,                  field: 'license_img'  },
            { label: 'استمارة السيارة', icon: '📋', path: auth?.registration_path || null,
              entity: 'vehicle', eid: auth?.vehicle_id || 0, field: 'registration' },
        ];

        const docsHTML = `
            <div class="docs-row">
                ${docs.map(doc => {
                    const isImg = doc.path && !doc.path.endsWith('.pdf');
                    const isPdf = doc.path && doc.path.endsWith('.pdf');
                    return `
                        <div class="doc-card ${doc.path ? '' : 'doc-card--empty'}">
                            ${isImg
                                ? `<img class="doc-card__img" src="${doc.path}" onclick="Lightbox.open('${doc.path}')">`
                                : isPdf
                                    ? `<div class="doc-card__thumb" onclick="Lightbox.open('${doc.path}')">📄</div>`
                                    : `<div class="doc-card__thumb">${doc.icon}</div>`
                            }
                            <div class="doc-card__footer">
                                <span class="doc-card__label">${doc.label}</span>
                                <label>
                                    <span class="doc-card__action">${doc.path ? '🔄' : '⬆ رفع'}</span>
                                    <input type="file" style="display:none" accept="image/*,application/pdf"
                                           onchange="Drivers._uploadDoc(this,'${doc.entity}',${doc.eid},'${doc.field}',${id})">
                                </label>
                            </div>
                        </div>`;
                }).join('')}
            </div>`;

        const summaryHTML = `
            <div class="driver-summary">
                <div class="driver-summary__top">
                    <div class="driver-summary__photo">
                        ${d.photo_path ? `<img src="${d.photo_path}" alt="">` : '👤'}
                    </div>
                    <div>
                        <div class="driver-summary__name">${d.name}</div>
                        <div class="driver-summary__id">${d.id_number}</div>
                        <div class="driver-summary__pills">
                            <span class="badge ${d.residence_days <= 7 ? 'badge--danger' : d.residence_days <= 30 ? 'badge--warning' : 'badge--ok'}">
                                الإقامة: ${Utils.fdate(d.residence_expiry)}
                            </span>
                            ${lic ? `<span class="badge ${d.license_days <= 7 ? 'badge--danger' : d.license_days <= 30 ? 'badge--warning' : 'badge--ok'}">
                                الرخصة: ${Utils.fdate(lic.expiry_date)}
                            </span>` : ''}
                            ${auth ? `<span class="badge badge--ok">🚗 ${auth.plate_number}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="info-grid">
                    ${this._infoRow('الاسم الكامل',      d.name)}
                    ${this._infoRow('الهوية / الإقامة',  d.id_number, 'mono')}
                    ${this._infoRow('الجوال',             d.phone || '—')}
                    ${this._infoRow('تاريخ التوظيف',      Utils.fdate(d.hire_date))}
                    ${this._infoRow('الراتب',             d.salary ? Utils.fnum(d.salary) + ' ر.س' : '—', 'mono')}
                    ${this._infoRow('انتهاء الإقامة',     Utils.expiryText(d.residence_expiry, d.residence_days), Utils.expiryClass(d.residence_days))}
                    ${lic ? `
                        ${this._infoRow('رقم الرخصة',    lic.license_number || '—', 'mono')}
                        ${this._infoRow('نوع الرخصة',    lic.license_type   || '—')}
                        ${this._infoRow('إصدار الرخصة',  Utils.fdate(lic.issue_date))}
                        ${this._infoRow('انتهاء الرخصة', Utils.expiryText(lic.expiry_date, d.license_days), Utils.expiryClass(d.license_days))}
                    ` : ''}
                </div>
            </div>`;

        const vehicleHTML = auth ? `
            <div class="card" style="margin-bottom:16px">
                <div class="card__header"><div class="card__title">🚗 المركبة والتفويض</div></div>
                <div class="card__body">
                    <div class="vehicle-block">
                        <span class="vehicle-block__icon">🚗</span>
                        <div>
                            <div class="vehicle-block__plate">${auth.plate_number}</div>
                            <div class="vehicle-block__sub">${auth.vehicle_type || ''} ${auth.model_year || ''}</div>
                        </div>
                    </div>
                    <div class="info-grid">
                        ${this._infoRow('رقم الهيكل',      auth.chassis_number || '—', 'mono')}
                        ${this._infoRow('انتهاء الاستمارة', Utils.fdate(auth.registration_expiry))}
                        ${this._infoRow('بداية التفويض',    Utils.fdate(auth.start_date))}
                        ${this._infoRow('نهاية التفويض',    Utils.fdate(auth.end_date))}
                    </div>
                </div>
            </div>` : '';

        const maintRows = (d.maintenance || []).length
            ? d.maintenance.map(m => `
                <div class="list-row">
                    <div class="list-row__dot" style="background:var(--success)"></div>
                    <div style="flex:1">
                        <div>${m.maintenance_type}</div>
                        <div class="page-sub">${Utils.fdate(m.maintenance_date)} ${m.kilometers ? '| ' + Utils.fnum(m.kilometers) + ' كم' : ''}</div>
                    </div>
                    <div class="page-sub">${m.cost ? Utils.fnum(m.cost) + ' ر.س' : ''}</div>
                </div>`).join('')
            : '<div class="page-sub" style="padding:10px 0">لا يوجد صيانة</div>';

        const accRows = (d.accidents || []).length
            ? d.accidents.map(a => `
                <div class="accident-card">
                    <div class="accident-card__header">
                        <strong>${Utils.fdate(a.accident_date)} — ${a.plate_number}</strong>
                        <span class="badge badge--${a.status === 'open' ? 'open' : 'closed'}">${a.status === 'open' ? 'مفتوح' : 'مغلق'}</span>
                    </div>
                    <div class="page-sub">${a.description || ''}</div>
                    <div class="page-sub">خطأ: ${a.fault_percentage}% ${a.estimate_amount ? '| ' + Utils.fnum(a.estimate_amount) + ' ر.س' : ''}</div>
                    <div class="accident-card__actions">
                        ${a.njm_report_path ? `<a href="${a.njm_report_path}" target="_blank" class="btn btn--secondary btn--sm">⭐ تقرير نجم</a>` : ''}
                        ${a.estimates_path  ? `<a href="${a.estimates_path}"  target="_blank" class="btn btn--secondary btn--sm">📊 التقديرات</a>` : ''}
                        <button class="btn btn--secondary btn--sm" onclick="AccidentModal.open(${a.id})">✏️ تعديل</button>
                    </div>
                </div>`).join('')
            : '<div class="page-sub">لا يوجد حوادث</div>';

        const tabsHTML = `
            <div class="card">
                <div class="card__header">
                    <div class="tabs" style="border:none;margin:0">
                        <button class="tab-btn active" onclick="Drivers._switchTab(this,'tab-maint')">
                            🔧 الصيانة (${(d.maintenance || []).length})
                        </button>
                        <button class="tab-btn" onclick="Drivers._switchTab(this,'tab-acc')">
                            🚨 الحوادث (${(d.accidents || []).length})
                        </button>
                    </div>
                </div>
                <div class="card__body">
                    <div class="tab-pane active" id="tab-maint">${maintRows}</div>
                    <div class="tab-pane"        id="tab-acc">${accRows}</div>
                </div>
            </div>`;

        document.getElementById('driver-detail-content').innerHTML =
            docsHTML + summaryHTML + vehicleHTML + tabsHTML;

        Nav.show('driver-detail');
    },

    _infoRow(label, value, modifier = '') {
        const cls = modifier ? ` info-row__value--${modifier}` : '';
        return `
            <div class="info-row">
                <span class="info-row__label">${label}</span>
                <span class="info-row__value${cls}">${value}</span>
            </div>`;
    },

    _switchTab(btn, paneId) {
        const card = btn.closest('.card');
        card.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        card.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(paneId)?.classList.add('active');
    },

    async _uploadDoc(input, entity, eid, field, driverId) {
        if (!eid) { Toast.show('لا توجد مركبة مرتبطة', 'err'); return; }
        const file = input.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch(`/api/upload/${entity}/${eid}/${field}`, { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) { Toast.show('تم الرفع ✅'); this.showDetail(driverId); }
        else Toast.show(data.error || 'فشل الرفع', 'err');
    },

    async save() {
        const id   = document.getElementById('d-id').value;
        const mode = document.querySelector('input[name="veh-mode"]:checked')?.value || 'none';

        const payload = {
            name:                 document.getElementById('d-name').value,
            id_number:            document.getElementById('d-idnum').value,
            phone:                document.getElementById('d-phone').value,
            residence_expiry:     document.getElementById('d-res').value    || null,
            hire_date:            document.getElementById('d-hire').value   || null,
            salary:               document.getElementById('d-salary').value || null,
            notes:                document.getElementById('d-notes').value,
            license_number:       document.getElementById('d-licnum').value,
            license_type:         document.getElementById('d-lictype').value,
            license_issue_date:   document.getElementById('d-liciss').value || null,
            license_expiry_date:  document.getElementById('d-licexp').value || null,
            auth_start:           document.getElementById('d-auth-start').value || null,
            auth_end:             document.getElementById('d-auth-end').value   || null,
        };

        if (!payload.name || !payload.id_number) {
            Toast.show('أدخل الاسم ورقم الهوية', 'warn');
            return;
        }

        if (mode === 'existing') {
            payload.vehicle_id = document.getElementById('d-vid').value || null;
        }
        if (mode === 'new') {
            payload.plate_number        = document.getElementById('nv-plate').value;
            payload.vehicle_type        = document.getElementById('nv-type').value;
            payload.model_year          = document.getElementById('nv-year').value    || null;
            payload.chassis_number      = document.getElementById('nv-chassis').value;
            payload.registration_date   = document.getElementById('nv-regdate').value || null;
            payload.registration_expiry = document.getElementById('nv-regexp').value  || null;
            if (!payload.plate_number) { Toast.show('أدخل رقم اللوحة', 'warn'); return; }
        }
        if (id) payload.auth_vehicle_id = payload.vehicle_id || null;

        const res = id
            ? await API.put(`/api/drivers/${id}`, payload)
            : await API.post('/api/drivers', payload);

        if (!res) return;
        if (res.success || res.id) {
            const driverId = res.id || parseInt(id);
            await Upload.send('upfile-photo',  'driver',  driverId, 'photo');
            await Upload.send('upfile-idcard', 'driver',  driverId, 'id_card');
            await Upload.send('upfile-licimg', 'driver',  driverId, 'license_img');

            if (mode !== 'none') {
                const vid = payload.vehicle_id || await this._getVehicleId(driverId);
                if (vid) await Upload.send('upfile-vreg', 'vehicle', vid, 'registration');
            }

            Toast.show(id ? 'تم التحديث ✅' : 'تمت الإضافة ✅');
            Modal.close('modal-driver');
            this.load();
        } else {
            Toast.show(res.error || 'حدث خطأ', 'err');
        }
    },

    async _getVehicleId(driverId) {
        const d = await API.get(`/api/drivers/${driverId}`);
        return d?.authorization?.vehicle_id || null;
    },

    async delete(id, name) {
        if (!confirm(`حذف السائق "${name}" ؟`)) return;
        await API.delete(`/api/drivers/${id}`);
        Toast.show('تم الحذف');
        this.load();
    }
};


const DriverModal = {
    async open(id = null) {
        const vehicles = await API.get('/api/vehicles') || [];
        const sel = document.getElementById('d-vid');
        sel.innerHTML = '<option value="">— اختر مركبة —</option>' +
            vehicles.map(v => `<option value="${v.id}">${v.plate_number} — ${v.vehicle_type || ''}</option>`).join('');

        document.getElementById('d-id').value = id || '';
        document.getElementById('modal-driver-title').textContent = id ? 'تعديل بيانات السائق' : 'إضافة سائق جديد';

        const fields = ['d-name','d-idnum','d-phone','d-res','d-hire','d-salary','d-notes',
                        'd-licnum','d-liciss','d-licexp','nv-plate','nv-type','nv-year',
                        'nv-chassis','nv-regdate','nv-regexp','d-auth-start','d-auth-end'];
        fields.forEach(f => { const el = document.getElementById(f); if (el) el.value = ''; });
        document.getElementById('d-lictype').value = 'خاصة';

        ['upbtn-photo','upbtn-idcard','upbtn-licimg','upbtn-vreg'].forEach((id, i) => {
            Upload.resetBtn(id, ['📷','🪪','📄','📋'][i]);
        });

        document.querySelector('input[name="veh-mode"][value="existing"]').checked = true;
        this.toggleVehicleMode();

        if (id) {
            const d = await API.get(`/api/drivers/${id}`);
            if (!d) return;
            document.getElementById('d-name').value   = d.name           || '';
            document.getElementById('d-idnum').value  = d.id_number      || '';
            document.getElementById('d-phone').value  = d.phone          || '';
            document.getElementById('d-res').value    = d.residence_expiry || '';
            document.getElementById('d-hire').value   = d.hire_date      || '';
            document.getElementById('d-salary').value = d.salary         || '';
            document.getElementById('d-notes').value  = d.notes          || '';
            if (d.license) {
                document.getElementById('d-licnum').value  = d.license.license_number || '';
                document.getElementById('d-lictype').value = d.license.license_type   || 'خاصة';
                document.getElementById('d-liciss').value  = d.license.issue_date     || '';
                document.getElementById('d-licexp').value  = d.license.expiry_date    || '';
            }
            if (d.authorization) {
                document.getElementById('d-vid').value        = d.authorization.vehicle_id || '';
                document.getElementById('d-auth-start').value = d.authorization.start_date || '';
                document.getElementById('d-auth-end').value   = d.authorization.end_date   || '';
            }
            if (d.photo_path)        Upload.markUploaded('upbtn-photo',  d.photo_path);
            if (d.id_card_path)      Upload.markUploaded('upbtn-idcard', d.id_card_path);
            if (d.license_img_path)  Upload.markUploaded('upbtn-licimg', d.license_img_path);
            if (d.authorization?.registration_path) Upload.markUploaded('upbtn-vreg', d.authorization.registration_path);
        }

        Modal.open('modal-driver');
    },

    toggleVehicleMode() {
        const mode = document.querySelector('input[name="veh-mode"]:checked')?.value || 'existing';
        document.getElementById('veh-existing-sec').style.display = mode === 'existing' ? '' : 'none';
        document.getElementById('veh-new-sec').style.display      = mode === 'new'      ? '' : 'none';
        document.getElementById('auth-dates-sec').style.display   = mode === 'none'     ? 'none' : '';
    }
};
