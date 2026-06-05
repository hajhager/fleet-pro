from flask import Blueprint, request, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.database import days_until
from core.decorators import login_required, license_required, role_required, get_scope_filter

vehicles_bp = Blueprint('vehicles', __name__)


def _fmt_dates(d):
    for k, v in d.items():
        if hasattr(v, 'isoformat'):
            d[k] = v.isoformat()
    return d


@vehicles_bp.route('/api/vehicles')
@login_required
@license_required
def list_vehicles():
    q      = request.args.get('q', '')
    sc, sp = get_scope_filter()
    conn   = get_db()
    base   = f"""
        SELECT v.*, rc.name AS company_name, rc.phone AS company_phone
        FROM vehicles v
        LEFT JOIN rental_companies rc ON v.rental_company_id = rc.id
        WHERE 1=1 {sc}
    """
    if q:
        rows = conn.execute(
            base + " AND (v.plate_number ILIKE %s OR v.vehicle_type ILIKE %s) ORDER BY v.plate_number",
            sp + [f'%{q}%', f'%{q}%']
        ).fetchall()
    else:
        rows = conn.execute(base + " ORDER BY v.plate_number", sp).fetchall()

    result = []
    for row in rows:
        v    = _fmt_dates(dict(row))
        auth = conn.execute("""
            SELECT a.*, d.name AS dn FROM authorizations a
            JOIN drivers d ON a.driver_id=d.id
            WHERE a.vehicle_id=%s ORDER BY a.id DESC LIMIT 1
        """, (row['id'],)).fetchone()
        sup  = conn.execute(
            "SELECT name FROM users WHERE id=%s", (row['supervisor_id'],)
        ).fetchone() if row.get('supervisor_id') else None
        v['current_driver']    = _fmt_dates(dict(auth)) if auth else None
        v['registration_days'] = days_until(row.get('registration_expiry'))
        v['supervisor_name']   = sup['name'] if sup else None
        v['monthly_rent']      = float(row.get('monthly_rent') or 0)
        result.append(v)
    conn.close()
    return jsonify(result)


@vehicles_bp.route('/api/vehicles', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def add_vehicle():
    data   = request.json or {}
    conn   = get_db()
    role   = session.get('role')
    sup_id = session['user_id'] if role == 'supervisor' else (data.get('supervisor_id') or session['user_id'])
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO vehicles
                (supervisor_id,plate_number,vehicle_type,model_year,chassis_number,
                 registration_date,registration_expiry,status,
                 rental_company_id,monthly_rent,rent_start_date,rent_end_date)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            sup_id, data['plate_number'], data.get('vehicle_type'),
            data.get('model_year') or None, data.get('chassis_number'),
            data.get('registration_date') or None, data.get('registration_expiry') or None,
            data.get('status', 'active'),
            data.get('rental_company_id') or None, data.get('monthly_rent') or 0,
            data.get('rent_start_date') or None, data.get('rent_end_date') or None,
        ))
        conn.commit()
        return jsonify({'success': True, 'id': c.lastrowid})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@vehicles_bp.route('/api/vehicles/<int:vid>', methods=['PUT'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def update_vehicle(vid):
    sc, sp = get_scope_filter()
    data   = request.json or {}
    conn   = get_db()
    if not conn.execute(f"SELECT id FROM vehicles WHERE id=%s {sc}", [vid]+sp).fetchone():
        conn.close()
        return jsonify({'error': 'غير مسموح'}), 403
    try:
        conn.execute("""
            UPDATE vehicles
            SET plate_number=%s,vehicle_type=%s,model_year=%s,chassis_number=%s,
                registration_date=%s,registration_expiry=%s,status=%s,
                rental_company_id=%s,monthly_rent=%s,rent_start_date=%s,rent_end_date=%s
            WHERE id=%s
        """, (
            data['plate_number'], data.get('vehicle_type'),
            data.get('model_year') or None, data.get('chassis_number'),
            data.get('registration_date') or None, data.get('registration_expiry') or None,
            data.get('status', 'active'),
            data.get('rental_company_id') or None, data.get('monthly_rent') or 0,
            data.get('rent_start_date') or None, data.get('rent_end_date') or None,
            vid,
        ))
        conn.commit()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@vehicles_bp.route('/api/vehicles/<int:vid>', methods=['DELETE'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def delete_vehicle(vid):
    sc, sp = get_scope_filter()
    conn   = get_db()
    if not conn.execute(f"SELECT id FROM vehicles WHERE id=%s {sc}", [vid]+sp).fetchone():
        conn.close()
        return jsonify({'error': 'غير مسموح'}), 403
    conn.execute("DELETE FROM vehicles WHERE id=%s", (vid,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})
