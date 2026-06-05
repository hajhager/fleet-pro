from flask import Blueprint, request, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, role_required, get_scope_filter

maintenance_bp = Blueprint('maintenance', __name__)


@maintenance_bp.route('/api/maintenance')
@login_required
@license_required
def list_maintenance():
    sc, sp = get_scope_filter()
    conn   = get_db()
    rows   = conn.execute(f"""
        SELECT m.*, v.plate_number, v.vehicle_type, u.name AS supervisor_name
        FROM maintenance m
        JOIN vehicles v ON m.vehicle_id=v.id
        LEFT JOIN users u ON m.supervisor_id=u.id
        WHERE 1=1 {sc}
        ORDER BY m.maintenance_date DESC
    """, sp).fetchall()
    result = []
    for r in rows:
        rd = dict(r)
        for k, v in rd.items():
            if hasattr(v, 'isoformat'):
                rd[k] = v.isoformat()
        result.append(rd)
    conn.close()
    return jsonify(result)


@maintenance_bp.route('/api/maintenance', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def add_maintenance():
    data   = request.json or {}
    conn   = get_db()
    sup_id = session['user_id']
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO maintenance
                (supervisor_id,vehicle_id,maintenance_type,maintenance_date,
                 kilometers,description,cost)
            VALUES (%s,%s,%s,%s,%s,%s,%s)
        """, (sup_id, data['vehicle_id'], data['maintenance_type'], data['maintenance_date'],
              data.get('kilometers') or None, data.get('description'), data.get('cost') or None))
        conn.commit()
        return jsonify({'success': True, 'id': c.lastrowid})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()
