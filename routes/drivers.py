from flask import Blueprint, request, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.database import days_until
from core.decorators import login_required, license_required, role_required, get_scope_filter

drivers_bp = Blueprint('drivers', __name__)


def _enrich(conn, row):
    d   = dict(row)
    lic = conn.execute(
        "SELECT * FROM licenses WHERE driver_id=%s ORDER BY id DESC LIMIT 1", (d['id'],)
    ).fetchone()
    auth = conn.execute("""
        SELECT a.*, v.plate_number, v.vehicle_type, v.model_year,
               v.chassis_number, v.registration_expiry, v.registration_path,
               v.id AS vehicle_id
        FROM authorizations a JOIN vehicles v ON a.vehicle_id=v.id
        WHERE a.driver_id=%s ORDER BY a.id DESC LIMIT 1
    """, (d['id'],)).fetchone()
    sup = conn.execute(
        "SELECT name FROM users WHERE id=%s", (d['supervisor_id'],)
    ).fetchone() if d.get('supervisor_id') else None

    d['license']         = dict(lic)  if lic  else None
    d['authorization']   = dict(auth) if auth else None
    d['residence_days']  = days_until(d.get('residence_expiry'))
    d['license_days']    = days_until(lic['expiry_date']) if lic else None
    d['supervisor_name'] = sup['name'] if sup else None

    # Convert date objects to ISO strings for JSON
    for k in ('residence_expiry', 'hire_date', 'created_at', 'updated_at'):
        if d.get(k) and hasattr(d[k], 'isoformat'):
            d[k] = d[k].isoformat()
    if d['license']:
        for k in ('issue_date', 'expiry_date'):
            if d['license'].get(k) and hasattr(d['license'][k], 'isoformat'):
                d['license'][k] = d['license'][k].isoformat()
    if d['authorization']:
        for k in ('start_date', 'end_date', 'registration_expiry'):
            if d['authorization'].get(k) and hasattr(d['authorization'][k], 'isoformat'):
                d['authorization'][k] = d['authorization'][k].isoformat()
    return d


@drivers_bp.route('/api/drivers')
@login_required
@license_required
def list_drivers():
    q      = request.args.get('q', '')
    sc, sp = get_scope_filter()
    conn   = get_db()
    if q:
        rows = conn.execute(
            f"SELECT * FROM drivers WHERE 1=1 {sc} AND (name ILIKE %s OR id_number ILIKE %s OR phone ILIKE %s) ORDER BY name",
            sp + [f'%{q}%', f'%{q}%', f'%{q}%']
        ).fetchall()
    else:
        rows = conn.execute(f"SELECT * FROM drivers WHERE 1=1 {sc} ORDER BY name", sp).fetchall()
    result = [_enrich(conn, r) for r in rows]
    conn.close()
    return jsonify(result)


@drivers_bp.route('/api/drivers/<int:did>')
@login_required
@license_required
def get_driver(did):
    sc, sp = get_scope_filter()
    conn   = get_db()
    row    = conn.execute(f"SELECT * FROM drivers WHERE id=%s {sc}", [did]+sp).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'السائق غير موجود'}), 404
    d = _enrich(conn, row)
    maint = conn.execute("""
        SELECT m.*, v.plate_number FROM maintenance m
        JOIN vehicles v ON m.vehicle_id=v.id
        WHERE v.id IN (SELECT vehicle_id FROM authorizations WHERE driver_id=%s)
        ORDER BY m.maintenance_date DESC
    """, (did,)).fetchall()
    accs = conn.execute("""
        SELECT a.*, v.plate_number FROM accidents a
        JOIN vehicles v ON a.vehicle_id=v.id
        WHERE a.driver_id=%s ORDER BY a.accident_date DESC
    """, (did,)).fetchall()

    def _fmt(rows):
        result = []
        for r in rows:
            rd = dict(r)
            for k, v in rd.items():
                if hasattr(v, 'isoformat'):
                    rd[k] = v.isoformat()
            result.append(rd)
        return result

    d['maintenance'] = _fmt(maint)
    d['accidents']   = _fmt(accs)
    conn.close()
    return jsonify(d)


@drivers_bp.route('/api/drivers', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def add_driver():
    data   = request.json or {}
    conn   = get_db()
    role   = session.get('role')
    sup_id = session['user_id'] if role == 'supervisor' else (data.get('supervisor_id') or session['user_id'])
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO drivers
                (supervisor_id,name,id_number,phone,residence_expiry,hire_date,salary,notes)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
        """, (sup_id, data['name'], data['id_number'], data.get('phone'),
              data.get('residence_expiry') or None, data.get('hire_date') or None,
              data.get('salary') or None, data.get('notes')))
        did = c.lastrowid

        if data.get('license_number'):
            c.execute("""
                INSERT INTO licenses (driver_id,license_number,license_type,issue_date,expiry_date)
                VALUES (%s,%s,%s,%s,%s)
            """, (did, data['license_number'], data.get('license_type'),
                  data.get('license_issue_date') or None, data.get('license_expiry_date') or None))

        vid = _resolve_vehicle(c, conn, data, sup_id)
        if vid:
            c.execute("""
                INSERT INTO authorizations (driver_id,vehicle_id,start_date,end_date)
                VALUES (%s,%s,%s,%s)
            """, (did, vid, data.get('auth_start') or None, data.get('auth_end') or None))

        conn.commit()
        return jsonify({'success': True, 'id': did})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@drivers_bp.route('/api/drivers/<int:did>', methods=['PUT'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def update_driver(did):
    sc, sp = get_scope_filter()
    data   = request.json or {}
    conn   = get_db()
    if not conn.execute(f"SELECT id FROM drivers WHERE id=%s {sc}", [did]+sp).fetchone():
        conn.close()
        return jsonify({'error': 'غير مسموح'}), 403
    try:
        conn.execute("""
            UPDATE drivers SET name=%s,id_number=%s,phone=%s,residence_expiry=%s,
                hire_date=%s,salary=%s,notes=%s,updated_at=NOW()
            WHERE id=%s
        """, (data['name'], data['id_number'], data.get('phone'),
              data.get('residence_expiry') or None, data.get('hire_date') or None,
              data.get('salary') or None, data.get('notes'), did))

        if data.get('license_number'):
            ex = conn.execute("SELECT id FROM licenses WHERE driver_id=%s", (did,)).fetchone()
            if ex:
                conn.execute("""
                    UPDATE licenses SET license_number=%s,license_type=%s,issue_date=%s,expiry_date=%s
                    WHERE driver_id=%s
                """, (data['license_number'], data.get('license_type'),
                      data.get('license_issue_date') or None, data.get('license_expiry_date') or None, did))
            else:
                conn.execute("""
                    INSERT INTO licenses (driver_id,license_number,license_type,issue_date,expiry_date)
                    VALUES (%s,%s,%s,%s,%s)
                """, (did, data['license_number'], data.get('license_type'),
                      data.get('license_issue_date') or None, data.get('license_expiry_date') or None))

        if data.get('auth_vehicle_id'):
            ex = conn.execute("SELECT id FROM authorizations WHERE driver_id=%s", (did,)).fetchone()
            if ex:
                conn.execute("""
                    UPDATE authorizations SET vehicle_id=%s,start_date=%s,end_date=%s WHERE driver_id=%s
                """, (data['auth_vehicle_id'], data.get('auth_start') or None,
                      data.get('auth_end') or None, did))
            else:
                conn.execute("""
                    INSERT INTO authorizations (driver_id,vehicle_id,start_date,end_date)
                    VALUES (%s,%s,%s,%s)
                """, (did, data['auth_vehicle_id'], data.get('auth_start') or None,
                      data.get('auth_end') or None))

        conn.commit()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@drivers_bp.route('/api/drivers/<int:did>', methods=['DELETE'])
@login_required
@license_required
@role_required('supervisor_manager', 'supervisor')
def delete_driver(did):
    sc, sp = get_scope_filter()
    conn   = get_db()
    if not conn.execute(f"SELECT id FROM drivers WHERE id=%s {sc}", [did]+sp).fetchone():
        conn.close()
        return jsonify({'error': 'غير مسموح'}), 403
    conn.execute("DELETE FROM drivers WHERE id=%s", (did,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})


def _resolve_vehicle(cursor, conn, data, sup_id):
    if data.get('vehicle_id'):
        return data['vehicle_id']
    plate = data.get('plate_number')
    if not plate:
        return None
    cursor.execute("""
        INSERT INTO vehicles
            (supervisor_id,plate_number,vehicle_type,model_year,chassis_number,
             registration_date,registration_expiry,status)
        VALUES (%s,%s,%s,%s,%s,%s,%s,'active')
        ON CONFLICT (plate_number) DO NOTHING
    """, (sup_id, plate, data.get('vehicle_type'), data.get('model_year') or None,
          data.get('chassis_number'), data.get('registration_date') or None,
          data.get('registration_expiry') or None))
    row = conn.execute("SELECT id FROM vehicles WHERE plate_number=%s", (plate,)).fetchone()
    return row['id'] if row else None
