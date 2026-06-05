const RentalCompanies = {
    _cache: [],

    async load() {
        this._cache = await API.get('/api/rental-companies') || [];
        const tbody = document.getElementById('companies-table');
        if (!tbody) return;

        if (!this._cache.length) {
            tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-state__icon">🏢</div>لا يوجد شركات إيجار</div></td></tr>';
            return;
        }

        tbody.innerHTML = this._cache.map(c => `
            <tr>
                <td><strong>${c.name}</strong></td>
                <td>${c.phone || '—'}</td>
                <td>${c.email || '—'}</td>
                <td><span class="badge badge--ok">${c.vehicles_count} مركبة</span></td>
                <td><strong>${Utils.fnum(c.total_monthly)} ر.س / شهر</strong></td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn--secondary btn--sm btn--icon"
                                onclick="CompanyModal.open(${c.id})" title="تعديل">✏️</button>
                        <button class="btn btn--danger btn--sm btn--icon"
                                onclick="RentalCompanies.delete(${c.id},'${c.name}')" title="حذف">🗑</button>
                    </div>
                </td>
            </tr>`).join('');
    },

    async save() {
        const id   = document.getElementById('comp-id').value;
        const data = {
            name:    document.getElementById('comp-name').value,
            phone:   document.getElementById('comp-phone').value,
            email:   document.getElementById('comp-email').value,
            address: document.getElementById('comp-address').value,
            notes:   document.getElementById('comp-notes').value,
        };
        if (!data.name) { Toast.show('أدخل اسم الشركة', 'warn'); return; }
        const res = id
            ? await API.put('/api/rental-companies/' + id, data)
            : await API.post('/api/rental-companies', data);
        if (res && (res.success || res.id)) {
            Toast.show(id ? 'تم التحديث ✅' : 'تمت الإضافة ✅');
            Modal.close('modal-company');
            this.load();
        } else {
            Toast.show((res && res.error) || 'حدث خطأ', 'err');
        }
    },

    async delete(id, name) {
        if (!confirm('حذف شركة "' + name + '" ؟\nسيتم إلغاء ربطها بالمركبات.')) return;
        const res = await API.delete('/api/rental-companies/' + id);
        if (res && res.success) { Toast.show('تم الحذف'); this.load(); }
        else Toast.show((res && res.error) || 'حدث خطأ', 'err');
    },

    getOptions() {
        return '<option value="">— بدون إيجار —</option>' +
            this._cache.map(c => '<option value="' + c.id + '">' + c.name + '</option>').join('');
    }
};


const CompanyModal = {
    open(id) {
        id = id || null;
        document.getElementById('comp-id').value = id || '';
        document.getElementById('modal-company-title').textContent = id ? 'تعديل الشركة' : 'إضافة شركة إيجار';
        ['comp-name','comp-phone','comp-email','comp-address','comp-notes'].forEach(function(f) {
            var el = document.getElementById(f); if (el) el.value = '';
        });
        if (id) {
            var c = RentalCompanies._cache.find(function(x) { return x.id === id; });
            if (c) {
                document.getElementById('comp-name').value    = c.name    || '';
                document.getElementById('comp-phone').value   = c.phone   || '';
                document.getElementById('comp-email').value   = c.email   || '';
                document.getElementById('comp-address').value = c.address || '';
                document.getElementById('comp-notes').value   = c.notes   || '';
            }
        }
        Modal.open('modal-company');
    }
};


const RentalReport = {

    async load() {
        const el = document.getElementById('rental-report-content');
        if (!el) return;

        const now     = new Date();
        const y       = now.getFullYear();
        const m       = String(now.getMonth() + 1).padStart(2, '0');
        const from    = y + '-' + m + '-01';
        const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
        const to      = y + '-' + m + '-' + String(lastDay).padStart(2, '0');

        el.innerHTML =
            '<div class="card" style="margin-bottom:20px">' +
            '  <div class="card__header"><div class="card__title">🗓️ تحديد الفترة الزمنية</div></div>' +
            '  <div class="card__body">' +
            '    <div class="form-grid" style="max-width:600px">' +
            '      <div class="form-group"><label class="form-label">من تاريخ</label>' +
            '        <input type="date" class="form-control" id="rent-from" value="' + from + '"></div>' +
            '      <div class="form-group"><label class="form-label">إلى تاريخ</label>' +
            '        <input type="date" class="form-control" id="rent-to" value="' + to + '"></div>' +
            '    </div>' +
            '    <button class="btn btn--primary" style="margin-top:8px" onclick="RentalReport.fetch()">📊 عرض التقرير</button>' +
            '  </div>' +
            '</div>' +
            '<div id="rental-report-result"></div>';
    },

    async fetch() {
        var from  = (document.getElementById('rent-from') || {}).value || '';
        var to    = (document.getElementById('rent-to')   || {}).value || '';
        var resEl = document.getElementById('rental-report-result');
        if (!resEl) return;

        resEl.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-3)">⏳ جاري تحميل التقرير...</div>';

        var data = await API.get('/api/reports/rental?date_from=' + from + '&date_to=' + to);
        if (!data) {
            resEl.innerHTML = '<div class="empty-state"><div class="empty-state__icon">❌</div>فشل تحميل البيانات</div>';
            return;
        }

        resEl.innerHTML = this._buildReport(data, from, to);
    },

    _buildReport(data, from, to) {
        var t         = data.totals;
        var companies = data.companies || [];
        var vehicles  = data.vehicles  || [];

        // ── KPI row ──────────────────────────────────────────
        var kpiHtml =
            '<div class="kpi-grid" style="margin-bottom:20px">' +
            this._kpi('kpi-card__icon--blue',   '🏢', t.total_companies, 'شركة إيجار') +
            this._kpi('kpi-card__icon--green',  '🚗', t.total_vehicles,  'مركبة مستأجرة') +
            this._kpi('kpi-card__icon--yellow', '📅', t.effective_months, 'شهر (' + Utils.fdate(from) + ' — ' + Utils.fdate(to) + ')') +
            this._kpi('kpi-card__icon--red',    '💰', Utils.fnum(t.period_total) + ' ر.س', 'إجمالي الإيجار') +
            '</div>';

        // ── Per company table ─────────────────────────────────
        var compRows = companies.map(function(c) {
            var pct = t.period_total > 0 ? ((c.period_total / t.period_total) * 100).toFixed(1) : 0;
            return '<tr>' +
                '<td><strong>' + c.company_name + '</strong></td>' +
                '<td><span class="badge badge--ok">' + c.vehicles_count + '</span></td>' +
                '<td>' + Utils.fnum(c.monthly_total) + ' ر.س</td>' +
                '<td><strong style="color:var(--primary)">' + Utils.fnum(c.period_total) + ' ر.س</strong></td>' +
                '<td>' +
                '  <div style="display:flex;align-items:center;gap:8px">' +
                '    <div style="flex:1;height:8px;background:var(--surface-3);border-radius:4px;overflow:hidden">' +
                '      <div style="height:100%;background:var(--primary);width:' + pct + '%;border-radius:4px"></div>' +
                '    </div>' +
                '    <span class="page-sub" style="width:38px;text-align:left">' + pct + '%</span>' +
                '  </div>' +
                '</td>' +
                '</tr>';
        }).join('');

        var compFooter =
            '<tr style="background:var(--surface-2);font-weight:700">' +
            '<td>الإجمالي</td>' +
            '<td>' + t.total_vehicles + '</td>' +
            '<td>' + Utils.fnum(t.total_monthly) + ' ر.س</td>' +
            '<td style="color:var(--danger)">' + Utils.fnum(t.period_total) + ' ر.س</td>' +
            '<td>100%</td>' +
            '</tr>';

        var compTable =
            '<div class="card" style="margin-bottom:20px">' +
            '  <div class="card__header">' +
            '    <div class="card__title">🏢 تفصيل حسب شركة الإيجار</div>' +
            '    <div class="page-sub">مرتبة من الأعلى تكلفة</div>' +
            '  </div>' +
            '  <div class="table-wrap"><table>' +
            '    <thead><tr>' +
            '      <th>الشركة</th><th>عدد المركبات</th><th>الإيجار الشهري</th>' +
            '      <th>إجمالي الفترة (' + t.effective_months + ' شهر)</th><th>النسبة</th>' +
            '    </tr></thead>' +
            '    <tbody>' + compRows + compFooter + '</tbody>' +
            '  </table></div>' +
            '</div>';

        // ── Per vehicle table ─────────────────────────────────
        var vehRows = vehicles.map(function(v) {
            return '<tr>' +
                '<td><strong style="color:var(--primary)">' + v.plate_number + '</strong></td>' +
                '<td>' + (v.vehicle_type || '—') + (v.model_year ? ' (' + v.model_year + ')' : '') + '</td>' +
                '<td>' + (v.company_name || '—') + '</td>' +
                '<td>' + (v.supervisor_name || '—') + '</td>' +
                '<td>' + Utils.fnum(v.monthly_rent) + ' ر.س</td>' +
                '<td style="text-align:center">' + v.effective_months + '</td>' +
                '<td><strong>' + Utils.fnum(v.total_rent) + ' ر.س</strong></td>' +
                '<td>' + Utils.fdate(v.rent_start_date) + '</td>' +
                '<td>' + Utils.fdate(v.rent_end_date) + '</td>' +
                '</tr>';
        }).join('');

        var vehTable =
            '<div class="card">' +
            '  <div class="card__header">' +
            '    <div class="card__title">🚗 تفصيل كل مركبة</div>' +
            '    <div class="page-sub">الفترة: ' + Utils.fdate(from) + ' — ' + Utils.fdate(to) + '</div>' +
            '  </div>' +
            '  <div class="table-wrap"><table>' +
            '    <thead><tr>' +
            '      <th>رقم اللوحة</th><th>النوع</th><th>شركة الإيجار</th><th>المشرف</th>' +
            '      <th>الإيجار الشهري</th><th>الأشهر</th><th>إجمالي الفترة</th>' +
            '      <th>بداية العقد</th><th>نهاية العقد</th>' +
            '    </tr></thead>' +
            '    <tbody>' + (vehRows || '<tr><td colspan="9" class="empty-state">لا توجد مركبات مرتبطة بإيجار</td></tr>') + '</tbody>' +
            '  </table></div>' +
            '</div>';

        return kpiHtml + compTable + vehTable;
    },

    _kpi(iconClass, icon, value, label) {
        var colorClass = {
            'kpi-card__icon--blue':   'kpi-card__value--blue',
            'kpi-card__icon--green':  'kpi-card__value--green',
            'kpi-card__icon--yellow': 'kpi-card__value--yellow',
            'kpi-card__icon--red':    'kpi-card__value--red',
        }[iconClass] || '';
        return '<div class="kpi-card">' +
            '<div class="kpi-card__icon ' + iconClass + '">' + icon + '</div>' +
            '<div>' +
            '  <div class="kpi-card__value ' + colorClass + '">' + value + '</div>' +
            '  <div class="kpi-card__label">' + label + '</div>' +
            '</div></div>';
    }
};
