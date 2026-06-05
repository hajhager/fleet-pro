const Reports = {
    async load() {
        const data = await API.get('/api/reports/overview');
        if (!data) return;
        const el = document.getElementById('reports-content');

        // ── Totals row ───────────────────────────────────────────────
        const t = data.totals;
        const exp = data.expiring;
        el.innerHTML = `
            <div class="kpi-grid" style="margin-bottom:20px">
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--blue">👤</div>
                    <div><div class="kpi-card__value kpi-card__value--blue">${t.total_drivers}</div><div class="kpi-card__label">إجمالي السائقين</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--green">🚗</div>
                    <div><div class="kpi-card__value kpi-card__value--green">${t.total_vehicles}</div><div class="kpi-card__label">إجمالي المركبات</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--yellow">🔧</div>
                    <div><div class="kpi-card__value kpi-card__value--yellow">${Utils.fnum(t.total_maint_cost)} ر.س</div><div class="kpi-card__label">تكلفة الصيانة</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--red">🚨</div>
                    <div><div class="kpi-card__value kpi-card__value--red">${t.open_accidents}</div><div class="kpi-card__label">حوادث مفتوحة</div></div></div>
            </div>

            <div class="card" style="margin-bottom:16px">
                <div class="card__header"><div class="card__title">⚠️ وثائق تنتهي خلال 30 يوم</div></div>
                <div class="card__body">
                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">
                        ${this._expiryBadge('إقامات', exp.residence)}
                        ${this._expiryBadge('رخص قيادة', exp.licenses)}
                        ${this._expiryBadge('استمارات', exp.registrations)}
                        ${this._expiryBadge('تفويضات', exp.authorizations)}
                    </div>
                </div>
            </div>

            <div class="card">
                <div class="card__header"><div class="card__title">📊 أداء المشرفين</div></div>
                <div class="table-wrap">
                    <table>
                        <thead><tr>
                            <th>المشرف</th><th>السائقون</th><th>المركبات</th>
                            <th>تحت الصيانة</th><th>عمليات الصيانة</th><th>تكلفة الصيانة</th>
                            <th>الحوادث</th><th>حوادث مفتوحة</th><th>تفاصيل</th>
                        </tr></thead>
                        <tbody>
                            ${(data.supervisors || []).map(s => `
                                <tr>
                                    <td><strong>${s.name}</strong></td>
                                    <td><span class="badge badge--ok">${s.drivers_count}</span></td>
                                    <td><span class="badge badge--ok">${s.vehicles_count}</span></td>
                                    <td>${s.maint_vehicles > 0 ? `<span class="badge badge--warning">${s.maint_vehicles}</span>` : '<span class="page-sub">—</span>'}</td>
                                    <td>${s.maintenance_count}</td>
                                    <td>${Utils.fnum(s.maintenance_cost)} ر.س</td>
                                    <td>${s.accidents_count}</td>
                                    <td>${s.open_accidents > 0 ? `<span class="badge badge--danger">${s.open_accidents}</span>` : '<span class="page-sub">—</span>'}</td>
                                    <td><button class="btn btn--secondary btn--sm" onclick="Reports.showDetail(${s.id},'${s.name}')">عرض</button></td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div>`;
    },

    async showDetail(supId, supName) {
        const data = await API.get(`/api/reports/supervisor/${supId}`);
        if (!data) return;

        const el = document.getElementById('reports-content');
        const d  = data;

        el.innerHTML = `
            <div class="page-header" style="margin-bottom:16px">
                <div class="btn-group">
                    <button class="btn btn--secondary btn--sm" onclick="Reports.load()">← رجوع</button>
                    <h2 class="page-title">تقرير المشرف: ${supName}</h2>
                </div>
            </div>

            <div class="kpi-grid" style="margin-bottom:20px">
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--blue">👤</div>
                    <div><div class="kpi-card__value kpi-card__value--blue">${d.drivers.length}</div><div class="kpi-card__label">السائقون</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--green">🚗</div>
                    <div><div class="kpi-card__value kpi-card__value--green">${d.vehicles.length}</div><div class="kpi-card__label">المركبات</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--yellow">🔧</div>
                    <div><div class="kpi-card__value kpi-card__value--yellow">${d.maintenance.length}</div><div class="kpi-card__label">عمليات الصيانة</div></div></div>
                <div class="kpi-card"><div class="kpi-card__icon kpi-card__icon--red">🚨</div>
                    <div><div class="kpi-card__value kpi-card__value--red">${d.accidents.length}</div><div class="kpi-card__label">الحوادث</div></div></div>
            </div>

            <div class="dash-grid" style="margin-bottom:16px">
                <div class="card">
                    <div class="card__header"><div class="card__title">👤 السائقون</div></div>
                    <div class="table-wrap"><table>
                        <thead><tr><th>الاسم</th><th>الهوية</th><th>انتهاء الإقامة</th><th>انتهاء الرخصة</th><th>المركبة</th></tr></thead>
                        <tbody>${d.drivers.map(dr => `
                            <tr>
                                <td><strong>${dr.name}</strong></td>
                                <td><span style="font-family:var(--font-mono);font-size:12px">${dr.id_number}</span></td>
                                <td>${Utils.daysBadge(null, dr.residence_expiry)}</td>
                                <td>${Utils.daysBadge(null, dr.lic_expiry)}</td>
                                <td>${dr.plate_number || '—'}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table></div>
                </div>
                <div class="card">
                    <div class="card__header"><div class="card__title">🚗 المركبات</div></div>
                    <div class="table-wrap"><table>
                        <thead><tr><th>اللوحة</th><th>النوع</th><th>انتهاء الاستمارة</th><th>الحالة</th></tr></thead>
                        <tbody>${d.vehicles.map(v => {
                            const sm = {active:['badge--active','نشطة'],maintenance:['badge--maint','صيانة'],inactive:['badge--off','متوقفة']};
                            const [cls,lbl] = sm[v.status] || ['badge--off',v.status];
                            return `<tr>
                                <td><strong>${v.plate_number}</strong></td>
                                <td>${v.vehicle_type || '—'}</td>
                                <td>${Utils.daysBadge(null, v.registration_expiry)}</td>
                                <td><span class="badge ${cls}">${lbl}</span></td>
                            </tr>`;}).join('')}
                        </tbody>
                    </table></div>
                </div>
            </div>

            <div class="dash-grid">
                <div class="card">
                    <div class="card__header"><div class="card__title">🔧 آخر الصيانات</div></div>
                    <div class="table-wrap"><table>
                        <thead><tr><th>المركبة</th><th>النوع</th><th>التاريخ</th><th>التكلفة</th></tr></thead>
                        <tbody>${d.maintenance.map(m => `
                            <tr>
                                <td>${m.plate_number}</td>
                                <td>${m.maintenance_type}</td>
                                <td>${Utils.fdate(m.maintenance_date)}</td>
                                <td>${m.cost ? Utils.fnum(m.cost)+' ر.س' : '—'}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table></div>
                </div>
                <div class="card">
                    <div class="card__header"><div class="card__title">🚨 الحوادث</div></div>
                    <div class="table-wrap"><table>
                        <thead><tr><th>المركبة</th><th>السائق</th><th>التاريخ</th><th>الخطأ</th><th>التقدير</th><th>الحالة</th></tr></thead>
                        <tbody>${d.accidents.map(a => `
                            <tr>
                                <td>${a.plate_number}</td>
                                <td>${a.dn || '—'}</td>
                                <td>${Utils.fdate(a.accident_date)}</td>
                                <td>${a.fault_percentage}%</td>
                                <td>${a.estimate_amount ? Utils.fnum(a.estimate_amount)+' ر.س' : '—'}</td>
                                <td><span class="badge badge--${a.status==='open'?'open':'closed'}">${a.status==='open'?'مفتوح':'مغلق'}</span></td>
                            </tr>`).join('')}
                        </tbody>
                    </table></div>
                </div>
            </div>`;
    },

    _expiryBadge(label, count) {
        const cls = count > 0 ? 'badge--danger' : 'badge--ok';
        return `<div style="text-align:center;padding:14px;background:var(--surface-2);border-radius:var(--radius);border:1px solid var(--border)">
            <div style="font-size:22px;font-weight:700;margin-bottom:4px" class="${cls.replace('badge--','')}">${count}</div>
            <div class="page-sub">${label}</div>
        </div>`;
    }
};
