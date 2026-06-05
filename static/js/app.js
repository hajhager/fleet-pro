const ROLE_LABELS = {
    admin:              'مدير عام',
    supervisor_manager: 'رئيس المشرفين',
    supervisor:         'مشرف',
};

// ── Register page loaders ─────────────────────────────────
Nav.register('dashboard',     () => Dashboard.load());
Nav.register('drivers',       () => Drivers.load());
Nav.register('driver-detail', () => {});
Nav.register('vehicles',      () => Vehicles.load());
Nav.register('maintenance',   () => Maintenance.load());
Nav.register('accidents',     () => Accidents.load());
Nav.register('alerts',        () => Alerts.load());
Nav.register('reports',       () => Reports.load());
Nav.register('users',         () => Users.load());
Nav.register('rental-report', () => RentalReport.load());
Nav.register('companies',     () => RentalCompanies.load());

// ── Apply UI based on role ────────────────────────────────
function applyRoleUI(role) {
    const canWrite     = role === 'admin' || role === 'supervisor_manager' || role === 'supervisor';
    const canSeeAll    = role === 'admin' || role === 'supervisor_manager' || role === 'supervisor';
    const isSuperAdmin = role === 'supervisor_manager';

    // Sidebar sections
    document.getElementById('nav-section-reports').style.display = canSeeAll    ? '' : 'none';
    document.getElementById('nav-section-admin').style.display   = isSuperAdmin ? '' : 'none';
    const rentalSec = document.getElementById('nav-section-rental');
    if (rentalSec) rentalSec.style.display = canSeeAll ? '' : 'none';

    // Write buttons (مدير عام = view only)
    ['btn-add-driver','btn-add-vehicle','btn-add-maint','btn-add-accident'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = canWrite ? '' : 'none';
    });

    // Supervisor column in tables
    ['th-supervisor','th-v-supervisor','th-m-supervisor','th-a-supervisor'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = canSeeAll ? '' : 'none';
    });

    // Edit button in driver detail
    const editBtn = document.getElementById('detail-edit-btn');
    if (editBtn) editBtn.style.display = canWrite ? '' : 'none';
}

// ── Boot ──────────────────────────────────────────────────
(async () => {
    Modal._init();

    const me = await API.get('/api/me');
    if (!me || !me.logged_in) { location.href = '/login'; return; }

    window.APP_ROLE    = me.role;
    window.APP_USER_ID = me.user_id;
    window.APP_NAME    = me.name;

    document.getElementById('user-name').textContent       = me.name || 'مستخدم';
    document.getElementById('user-initial').textContent    = (me.name || 'م')[0];
    document.getElementById('user-role-label').textContent = ROLE_LABELS[me.role] || me.role;

    // Load rental companies cache for vehicle modal
    await RentalCompanies.load();

    applyRoleUI(me.role);
    Nav.show('dashboard');
})();
