from flask import Blueprint, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.alerts import get_alerts
from core.decorators import login_required, license_required, get_scope_filter

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.route('/api/dashboard')
@login_required
@license_required
def dashboard():
    conn   = get_db()
    sc, sp = get_scope_filter()
    stats  = {
        'total_drivers':        conn.execute(f"SELECT COUNT(*) AS c FROM drivers   WHERE 1=1 {sc}", sp).fetchone()['c'],
        'total_vehicles':       conn.execute(f"SELECT COUNT(*) AS c FROM vehicles  WHERE 1=1 {sc}", sp).fetchone()['c'],
        'active_vehicles':      conn.execute(f"SELECT COUNT(*) AS c FROM vehicles  WHERE status='active' {sc}", sp).fetchone()['c'],
        'maintenance_vehicles': conn.execute(f"SELECT COUNT(*) AS c FROM vehicles  WHERE status='maintenance' {sc}", sp).fetchone()['c'],
        'open_accidents':       conn.execute(f"SELECT COUNT(*) AS c FROM accidents WHERE status='open' {sc}", sp).fetchone()['c'],
        'total_maint_cost':     float(conn.execute(f"SELECT COALESCE(SUM(cost),0) AS s FROM maintenance WHERE 1=1 {sc}", sp).fetchone()['s']),
        'total_accident_cost':  float(conn.execute(f"SELECT COALESCE(SUM(estimate_amount),0) AS s FROM accidents WHERE 1=1 {sc}", sp).fetchone()['s']),
    }
    conn.close()
    alerts = get_alerts()
    stats.update({'alerts': alerts[:8], 'alerts_count': len(alerts),
                  'expiring_soon': len([a for a in alerts if a['days'] is not None and 0 <= a['days'] <= 30]),
                  'role': session.get('role')})
    return jsonify(stats)
