from flask import Blueprint, request, jsonify
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, role_required
from datetime import date, timedelta

reports_bp = Blueprint('reports', __name__)


def _fmt(rows):
    result = []
    for r in (rows if isinstance(rows, list) else [rows]):
        if not r:
            continue
        rd = dict(r)
        for k, v in rd.items():
            if hasattr(v, 'isoformat'):
                rd[k] = v.isoformat()
            elif hasattr(v, '__float__') and not isinstance(v, (int, float)):
                try:
                    rd[k] = float(v)
                except Exception:
                    pass
        result.append(rd)
    return result


@reports_bp.route('/api/reports/overview')
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def overview():
    conn = get_db()
    supervisors = conn.execute("""
        SELECT u.id, u.name,
            COUNT(DISTINCT d.id)  AS drivers_count,
            COUNT(DISTINCT v.id)  AS vehicles_count,
            COUNT(DISTINCT CASE WHEN v.status='active'      THEN v.id END) AS active_vehicles,
            COUNT(DISTINCT CASE WHEN v.status='maintenance' THEN v.id END) AS maint_vehicles,
            COUNT(DISTINCT m.id)  AS maintenance_count,
            COALESCE(SUM(DISTINCT m.cost), 0)           AS maintenance_cost,
            COUNT(DISTINCT a.id)  AS accidents_count,
            COUNT(DISTINCT CASE WHEN a.status='open' THEN a.id END) AS open_accidents,
            COALESCE(SUM(a.estimate_amount), 0)         AS accident_cost
        FROM users u
        LEFT JOIN drivers    d ON d.supervisor_id = u.id
        LEFT JOIN vehicles   v ON v.supervisor_id = u.id
        LEFT JOIN maintenance m ON m.supervisor_id = u.id
        LEFT JOIN accidents   a ON a.supervisor_id = u.id
        WHERE u.role = 'supervisor'
        GROUP BY u.id ORDER BY u.name
    """).fetchall()

    totals = conn.execute("""
        SELECT
            COUNT(DISTINCT d.id) AS total_drivers,
            COUNT(DISTINCT v.id) AS total_vehicles,
            COUNT(DISTINCT CASE WHEN v.status='active'      THEN v.id END) AS active_vehicles,
            COUNT(DISTINCT CASE WHEN v.status='maintenance' THEN v.id END) AS maint_vehicles,
            COUNT(DISTINCT m.id) AS total_maintenance,
            COALESCE(SUM(DISTINCT m.cost), 0)           AS total_maint_cost,
            COUNT(DISTINCT a.id) AS total_accidents,
            COUNT(DISTINCT CASE WHEN a.status='open' THEN a.id END) AS open_accidents,
            COALESCE(SUM(a.estimate_amount), 0)         AS total_accident_cost
        FROM users u
        LEFT JOIN drivers    d ON d.supervisor_id = u.id
        LEFT JOIN vehicles   v ON v.supervisor_id = u.id
        LEFT JOIN maintenance m ON m.supervisor_id = u.id
        LEFT JOIN accidents   a ON a.supervisor_id = u.id
        WHERE u.role = 'supervisor'
    """).fetchone()

    expiring = _expiring_counts(conn)
    conn.close()
    return jsonify({
        'supervisors': _fmt(supervisors),
        'totals':      _fmt([totals])[0] if totals else {},
        'expiring':    expiring,
    })


@reports_bp.route('/api/reports/supervisor/<int:sup_id>')
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def supervisor_detail(sup_id):
    conn = get_db()
    sup  = conn.execute(
        "SELECT id, name, username, phone FROM users WHERE id=%s AND role='supervisor'",
        (sup_id,)
    ).fetchone()
    if not sup:
        conn.close()
        return jsonify({'error': 'مشرف غير موجود'}), 404

    drivers = conn.execute("""
        SELECT d.*, l.expiry_date AS lic_expiry, vw.plate_number, vw.vehicle_type
        FROM drivers d
        LEFT JOIN licenses l ON l.driver_id = d.id
        LEFT JOIN (
            SELECT au.driver_id, ve.plate_number, ve.vehicle_type
            FROM authorizations au JOIN vehicles ve ON au.vehicle_id = ve.id
        ) vw ON vw.driver_id = d.id
        WHERE d.supervisor_id = %s ORDER BY d.name
    """, (sup_id,)).fetchall()

    vehicles = conn.execute(
        "SELECT * FROM vehicles WHERE supervisor_id=%s ORDER BY plate_number",
        (sup_id,)
    ).fetchall()

    maintenance = conn.execute("""
        SELECT m.*, v.plate_number FROM maintenance m
        JOIN vehicles v ON m.vehicle_id = v.id
        WHERE m.supervisor_id=%s ORDER BY m.maintenance_date DESC
    """, (sup_id,)).fetchall()

    accidents = conn.execute("""
        SELECT a.*, v.plate_number, d.name AS dn FROM accidents a
        JOIN vehicles v ON a.vehicle_id = v.id
        LEFT JOIN drivers d ON a.driver_id = d.id
        WHERE a.supervisor_id=%s ORDER BY a.accident_date DESC
    """, (sup_id,)).fetchall()

    conn.close()
    return jsonify({
        'supervisor':  dict(sup),
        'drivers':     _fmt(drivers),
        'vehicles':    _fmt(vehicles),
        'maintenance': _fmt(maintenance),
        'accidents':   _fmt(accidents),
    })


def _expiring_counts(conn, days=30):
    limit = (date.today() + timedelta(days=days)).isoformat()
    today = date.today().isoformat()
    return {
        'residence':      conn.execute("SELECT COUNT(*) AS c FROM drivers       WHERE residence_expiry   BETWEEN %s AND %s", (today, limit)).fetchone()['c'],
        'licenses':       conn.execute("SELECT COUNT(*) AS c FROM licenses       WHERE expiry_date         BETWEEN %s AND %s", (today, limit)).fetchone()['c'],
        'registrations':  conn.execute("SELECT COUNT(*) AS c FROM vehicles       WHERE registration_expiry BETWEEN %s AND %s", (today, limit)).fetchone()['c'],
        'authorizations': conn.execute("SELECT COUNT(*) AS c FROM authorizations WHERE end_date            BETWEEN %s AND %s", (today, limit)).fetchone()['c'],
    }
