from flask import Blueprint, request, jsonify, session, render_template
from core.db_utils import get_pgconn as get_db
from core.license import check_license, activate

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/')
def index():
    if 'user_id' not in session:
        return render_template('login.html')
    return render_template('index.html')

@auth_bp.route('/login')
def login_page():
    return render_template('login.html')

@auth_bp.route('/api/login', methods=['POST'])
def login():
    if check_license()['status'] == 'expired':
        return jsonify({'error': 'license_expired'}), 403
    data = request.json or {}
    conn = get_db()
    user = conn.execute(
        "SELECT * FROM users WHERE username=%s AND password=%s",
        (data.get('username',''), data.get('password',''))
    ).fetchone()
    conn.close()
    if user:
        session['user_id'] = user['id']
        session['role']    = user['role']
        session['name']    = user['name']
        return jsonify({'success': True, 'role': user['role'], 'name': user['name']})
    return jsonify({'success': False, 'message': 'اسم المستخدم أو كلمة المرور غير صحيحة'}), 401

@auth_bp.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True})

@auth_bp.route('/api/me')
def me():
    if 'user_id' in session:
        return jsonify({'logged_in': True, 'role': session.get('role'),
                        'name': session.get('name'), 'user_id': session.get('user_id')})
    return jsonify({'logged_in': False})

@auth_bp.route('/api/license/check')
def license_check():
    return jsonify(check_license())

@auth_bp.route('/api/license/activate', methods=['POST'])
def license_activate():
    code = (request.json or {}).get('code', '')
    if activate(code):
        return jsonify({'success': True, 'message': 'تم تفعيل البرنامج بنجاح'})
    return jsonify({'success': False, 'message': 'رمز التفعيل غير صحيح'}), 400
