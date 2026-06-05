const Dashboard = {
    async load() {
        const data = await API.get('/api/dashboard');
        if (!data) return;

        document.getElementById('kpi-drivers').textContent   = data.total_drivers;
        document.getElementById('kpi-vehicles').textContent  = data.total_vehicles;
        document.getElementById('kpi-expiring').textContent  = data.expiring_soon;
        document.getElementById('kpi-accidents').textContent = data.open_accidents;
        document.getElementById('notif-count').textContent   = data.alerts_count;
        document.getElementById('date-display').textContent  = new Date().toLocaleDateString('ar-SA', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
        });

        const ba = document.getElementById('badge-alerts');
        const bc = document.getElementById('badge-accidents');
        if (data.alerts_count > 0)  { ba.style.display = ''; ba.textContent = data.alerts_count; }
        if (data.open_accidents > 0) { bc.style.display = ''; bc.textContent = data.open_accidents; }

        if (data.alerts?.length) {
            document.getElementById('dash-alerts-panel').style.display = '';
            document.getElementById('dash-alerts-list').innerHTML = data.alerts.slice(0, 5).map(a => `
                <div class="alert-item alert-item--${a.level}">
                    <span>${a.level === 'danger' ? '🔴' : '🟡'}</span>
                    <span>${a.message}</span>
                    <span class="alert-item__days">${a.days >= 0 ? 'بعد ' + a.days + ' يوم' : 'منتهية'}</span>
                </div>`).join('');
        }

        await this._recentMaintenance();
        await this._openAccidents();
    },

    async _recentMaintenance() {
        const data = await API.get('/api/maintenance') || [];
        const el   = document.getElementById('dash-maintenance');
        if (!data.length) { el.innerHTML = '<div class="empty-state"><div class="empty-state__icon">🔧</div>لا يوجد صيانة</div>'; return; }
        const colors = { 'تغيير زيت':'var(--success)', 'فحص دوري':'var(--primary)', 'إصلاح':'var(--danger)' };
        el.innerHTML = data.slice(0, 5).map(m => `
            <div class="list-row">
                <div class="list-row__dot" style="background:${colors[m.maintenance_type] || 'var(--warning)'}"></div>
                <div style="flex:1">
                    <div style="font-size:13px;font-weight:500">${m.plate_number} — ${m.maintenance_type}</div>
                    <div class="page-sub">${Utils.fdate(m.maintenance_date)} ${m.kilometers ? '| ' + Utils.fnum(m.kilometers) + ' كم' : ''}
                    ${m.supervisor_name ? `<span class="badge badge--off" style="font-size:10px;margin-right:6px">${m.supervisor_name}</span>` : ''}</div>
                </div>
                <div class="page-sub">${m.cost ? Utils.fnum(m.cost) + ' ر.س' : ''}</div>
            </div>`).join('');
    },

    async _openAccidents() {
        const data = await API.get('/api/accidents') || [];
        const open = data.filter(a => a.status === 'open');
        const el   = document.getElementById('dash-accidents');
        if (!open.length) { el.innerHTML = '<div class="empty-state"><div class="empty-state__icon">✅</div>لا توجد حوادث مفتوحة</div>'; return; }
        el.innerHTML = open.slice(0, 5).map(a => `
            <div class="list-row" style="flex-direction:column;align-items:flex-start;gap:4px">
                <div style="display:flex;justify-content:space-between;width:100%;align-items:center">
                    <span style="font-size:13px;font-weight:500">${a.plate_number} ${a.dn ? '— ' + a.dn : ''}
                    ${a.supervisor_name ? `<span class="badge badge--off" style="font-size:10px;margin-right:6px">${a.supervisor_name}</span>` : ''}</span>
                    <span class="badge badge--open">مفتوح</span>
                </div>
                <div class="page-sub">${Utils.fdate(a.accident_date)} | خطأ: ${a.fault_percentage}% ${a.estimate_amount ? '| ' + Utils.fnum(a.estimate_amount) + ' ر.س' : ''}</div>
            </div>`).join('');
    }
};

const Alerts = {
    async load() {
        const data = await API.get('/api/alerts') || [];
        const el   = document.getElementById('alerts-content');
        if (!data.length) {
            el.innerHTML = '<div class="card"><div class="card__body" style="text-align:center;padding:40px"><div class="empty-state"><div class="empty-state__icon">✅</div>لا يوجد تنبيهات</div></div></div>';
            return;
        }
        const sec = (title, items, level) => !items.length ? '' : `
            <div class="card" style="margin-bottom:14px">
                <div class="card__header"><div class="card__title">${title} (${items.length})</div></div>
                <div class="card__body" style="padding:10px 18px">
                    ${items.map(a => `
                        <div class="alert-item alert-item--${level}" style="margin-bottom:6px">
                            <span>${level === 'danger' ? '🔴' : '🟡'}</span>
                            <span style="flex:1">${a.message}</span>
                            <span class="alert-item__days">${a.days >= 0 ? 'بعد ' + a.days + ' يوم' : 'منتهية'}</span>
                        </div>`).join('')}
                </div>
            </div>`;
        el.innerHTML = sec('🔴 حرجة', data.filter(a => a.level==='danger'),  'danger')
                     + sec('🟡 تحذيرية', data.filter(a => a.level==='warning'), 'warning');
    }
};
