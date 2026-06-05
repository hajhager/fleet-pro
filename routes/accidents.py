from flask import Blueprint, request, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, role_required, get_scope_filter

accidents_bp = Blueprint('accidents', __name__)

_BASE = """
    SELECT a.*, v.plate_number, v.vehicle_type, d.name AS dn, u.name AS supervisor_name
    FROM accidents a
    JOIN  vehicles v ON a.vehicle_id    = v.id
    LEFT JOIN drivers d ON a.driver_id  = d.id
    LEFT JOIN users   u ON a.supervisor_id = u.id
"""

def _fmt(rows):
    result = []
    for r in (rows if isinstance(rows, list) else [rows]):
        if r is None:
            continue
        rd = dict(r)
        for k, v in rd.items():
            if hasattr(v, 'isoformat'):
                rd[k] = v.isoformat()
            elif hasattr(v, '__float__'):
                try:
                    rd[k] = float(v)
                except Exception:
                    pass
        result.append(rd)
    return result


@accidents_bp.route('/api/accidents')
@login_required
@license_required
def list_accidents():
    sc, sp = get_scope_filter('a')
    conn   = get_db()
    rows   = conn.execute(_BASE + f"WHERE 1=1 {sc} ORDER BY a.accident_date DESC", sp).fetchall()
    conn.close()
    return jsonify(_fmt(rows))


@accidents_bp.route('/api/accidents/<int:aid>')
@login_required
@license_required
def get_accident(aid):
    sc, sp = get_scope_filter('a')
    conn   = get_db()
    row    = conn.execute(_BASE + f"WHERE a.id=%s {sc}", [aid]+sp).fetchone()
    conn.close()
    if not row:
        return jsonify({'error': 'غير موجود'}), 404
    return jsonify(_fmt([row])[0])


@accidents_bp.route('/api/accidents', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def add_accident():
    data   = request.json or {}
    conn   = get_db()
    sup_id = session['user_id']
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO accidents
                (supervisor_id,vehicle_id,driver_id,accident_date,description,
                 fault_percentage,estimate_amount,status)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
        """, (sup_id, data['vehicle_id'], data.get('driver_id') or None,
              data['accident_date'], data.get('description'),
              data.get('fault_percentage', 0), data.get('estimate_amount') or None,
              data.get('status', 'open')))
        conn.commit()
        return jsonify({'success': True, 'id': c.lastrowid})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@accidents_bp.route('/api/accidents/<int:aid>', methods=['PUT'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def update_accident(aid):
    sc, sp = get_scope_filter('a')
    data   = request.json or {}
    conn   = get_db()
    if not conn.execute(f"SELECT id FROM accidents a WHERE a.id=%s {sc}", [aid]+sp).fetchone():
        conn.close()
        return jsonify({'error': 'غير مسموح'}), 403
    fields, vals = [], []
    for k in ('status', 'description', 'fault_percentage', 'estimate_amount'):
        if k in data:
            fields.append(f"{k}=%s")
            vals.append(data[k])
    if fields:
        vals.append(aid)
        conn.execute(f"UPDATE accidents SET {', '.join(fields)} WHERE id=%s", vals)
        conn.commit()
    conn.close()
    return jsonify({'success': True})
