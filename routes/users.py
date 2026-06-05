from flask import Blueprint, request, jsonify, session
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, role_required
from core.otp import create_otp, verify_otp, send_whatsapp_otp

users_bp = Blueprint('users', __name__)


def _fmt(rows):
    result = []
    for r in (rows if isinstance(rows, list) else [rows]):
        if r is None:
            continue
        rd = dict(r)
        for k, v in rd.items():
            if hasattr(v, 'isoformat'):
                rd[k] = v.isoformat()
        result.append(rd)
    return result


@users_bp.route('/api/users')
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def list_users():
    conn = get_db()
    rows = conn.execute("""
        SELECT u.id, u.username, u.role, u.name, u.phone, u.email, u.created_at,
               COUNT(DISTINCT d.id) AS drivers_count,
               COUNT(DISTINCT v.id) AS vehicles_count
        FROM users u
        LEFT JOIN drivers  d ON d.supervisor_id = u.id
        LEFT JOIN vehicles v ON v.supervisor_id = u.id
        WHERE u.role = 'supervisor'
        GROUP BY u.id ORDER BY u.name
    """).fetchall()
    conn.close()
    return jsonify(_fmt(rows))


@users_bp.route('/api/users', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager')
def add_user():
    data = request.json or {}
    conn = get_db()
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO users (username, password, role, name, phone, email)
            VALUES (%s,%s,%s,%s,%s,%s)
        """, (data['username'], data['password'],
              data.get('role', 'supervisor'), data.get('name'),
              data.get('phone'), data.get('email')))
        conn.commit()
        return jsonify({'success': True, 'id': c.lastrowid})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@users_bp.route('/api/users/<int:uid>', methods=['PUT'])
@login_required
@license_required
@role_required('supervisor_manager')
def update_user(uid):
    data = request.json or {}
    conn = get_db()
    try:
        if data.get('password'):
            conn.execute("""
                UPDATE users SET name=%s,phone=%s,email=%s,role=%s,password=%s WHERE id=%s
            """, (data.get('name'), data.get('phone'), data.get('email'),
                  data.get('role', 'supervisor'), data['password'], uid))
        else:
            conn.execute("""
                UPDATE users SET name=%s,phone=%s,email=%s,role=%s WHERE id=%s
            """, (data.get('name'), data.get('phone'), data.get('email'),
                  data.get('role', 'supervisor'), uid))
        conn.commit()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@users_bp.route('/api/users/<int:uid>', methods=['DELETE'])
@login_required
@license_required
@role_required('supervisor_manager')
def delete_user(uid):
    conn = get_db()
    for tbl in ('drivers', 'vehicles', 'maintenance', 'accidents'):
        conn.execute(f"UPDATE {tbl} SET supervisor_id=NULL WHERE supervisor_id=%s", (uid,))
    conn.execute("DELETE FROM users WHERE id=%s AND role='supervisor'", (uid,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})


@users_bp.route('/api/users/transfer', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager')
def transfer_assignments():
    data    = request.json or {}
    from_id = data.get('from_id')
    to_id   = data.get('to_id')
    what    = data.get('transfer', 'all')
    if not from_id or not to_id:
        return jsonify({'error': 'يجب تحديد المشرف المصدر والمستهدف'}), 400
    if from_id == to_id:
        return jsonify({'error': 'المشرف المصدر والمستهدف متطابقان'}), 400
    conn = get_db()
    transferred = {}
    try:
        if what in ('drivers', 'all'):
            r = conn.execute("UPDATE drivers    SET supervisor_id=%s WHERE supervisor_id=%s", (to_id, from_id))
            transferred['drivers'] = r.rowcount
            conn.execute("UPDATE maintenance SET supervisor_id=%s WHERE supervisor_id=%s", (to_id, from_id))
            conn.execute("UPDATE accidents   SET supervisor_id=%s WHERE supervisor_id=%s", (to_id, from_id))
        if what in ('vehicles', 'all'):
            r = conn.execute("UPDATE vehicles SET supervisor_id=%s WHERE supervisor_id=%s", (to_id, from_id))
            transferred['vehicles'] = r.rowcount
        conn.commit()
        target = conn.execute("SELECT name FROM users WHERE id=%s", (to_id,)).fetchone()
        return jsonify({'success': True, 'transferred': transferred,
                        'to_name': target['name'] if target else str(to_id)})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@users_bp.route('/api/users/me/change-password', methods=['POST'])
@login_required
def change_own_password():
    data     = request.json or {}
    old_pass = data.get('old_password', '')
    new_pass = data.get('new_password', '')
    uid      = session['user_id']
    if not new_pass or len(new_pass) < 4:
        return jsonify({'error': 'كلمة المرور الجديدة قصيرة جداً'}), 400
    conn = get_db()
    user = conn.execute("SELECT password FROM users WHERE id=%s", (uid,)).fetchone()
    if not user or user['password'] != old_pass:
        conn.close()
        return jsonify({'error': 'كلمة المرور الحالية غير صحيحة'}), 401
    conn.execute("UPDATE users SET password=%s WHERE id=%s", (new_pass, uid))
    conn.commit()
    conn.close()
    return jsonify({'success': True})


@users_bp.route('/api/auth/forgot-password', methods=['POST'])
def forgot_password():
    data     = request.json or {}
    username = data.get('username', '').strip()
    conn     = get_db()
    user     = conn.execute(
        "SELECT id, name, phone FROM users WHERE username=%s", (username,)
    ).fetchone()
    conn.close()
    if not user:
        return jsonify({'success': True, 'message': 'إذا كان الحساب موجوداً سيصلك الرمز'})
    if not user['phone']:
        return jsonify({'error': 'لا يوجد رقم جوال مسجل، تواصل مع رئيس المشرفين'}), 400
    code    = create_otp(user['id'])
    success, msg = send_whatsapp_otp(user['phone'], code, user['name'])
    if success:
        return jsonify({'success': True, 'user_id': user['id'],
                        'message': 'تم إرسال رمز التحقق على واتساب'})
    if msg == 'no_api_key':
        return jsonify({'success': True, 'user_id': user['id'], 'otp_code': code,
                        'message': 'واتساب غير مفعّل — الرمز يظهر مباشرة'})
    return jsonify({'error': f'فشل الإرسال: {msg}'}), 500


@users_bp.route('/api/auth/reset-password', methods=['POST'])
def reset_password():
    data     = request.json or {}
    user_id  = data.get('user_id')
    code     = data.get('otp_code', '')
    new_pass = data.get('new_password', '')
    if not user_id or not code or not new_pass:
        return jsonify({'error': 'بيانات ناقصة'}), 400
    if len(new_pass) < 4:
        return jsonify({'error': 'كلمة المرور قصيرة جداً'}), 400
    if not verify_otp(user_id, code):
        return jsonify({'error': 'رمز التحقق غير صحيح أو منتهي الصلاحية'}), 400
    conn = get_db()
    conn.execute("UPDATE users SET password=%s WHERE id=%s", (new_pass, user_id))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': 'تم تغيير كلمة المرور بنجاح ✅'})


@users_bp.route('/api/config/whatsapp', methods=['GET'])
@login_required
@license_required
@role_required('supervisor_manager')
def get_whatsapp_config():
    import json, os
    cfg_path = os.path.join(os.path.dirname(__file__), '..', 'config.json')
    try:
        with open(cfg_path) as f:
            cfg = json.load(f)
        return jsonify({'api_key': cfg.get('callmebot_api_key', ''), 'configured': bool(cfg.get('callmebot_api_key'))})
    except Exception:
        return jsonify({'api_key': '', 'configured': False})


@users_bp.route('/api/config/whatsapp', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager')
def save_whatsapp_config():
    import json, os
    data     = request.json or {}
    api_key  = data.get('api_key', '').strip()
    cfg_path = os.path.join(os.path.dirname(__file__), '..', 'config.json')
    try:
        try:
            with open(cfg_path) as f:
                cfg = json.load(f)
        except Exception:
            cfg = {}
        cfg['callmebot_api_key'] = api_key
        with open(cfg_path, 'w') as f:
            json.dump(cfg, f, indent=2)
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500
