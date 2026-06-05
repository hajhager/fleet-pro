from functools import wraps
from flask import jsonify, session
from core.license import check_license


def login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'غير مصرح'}), 401
        return f(*args, **kwargs)
    return wrapper


def license_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if check_license()['status'] == 'expired':
            return jsonify({'error': 'license_expired'}), 403
        return f(*args, **kwargs)
    return wrapper


def role_required(*allowed_roles):
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            if 'user_id' not in session:
                return jsonify({'error': 'غير مصرح'}), 401
            if session.get('role') not in allowed_roles:
                return jsonify({'error': 'ليس لديك صلاحية لهذه العملية'}), 403
            return f(*args, **kwargs)
        return wrapper
    return decorator


def can_write():
    return session.get('role') in ('supervisor_manager', 'supervisor')


def is_super_admin():
    return session.get('role') == 'supervisor_manager'


def can_view_all():
    return session.get('role') in ('supervisor_manager', 'admin')


def get_scope_filter(alias=''):
    role = session.get('role')
    uid  = session.get('user_id')
    col  = f"{alias}.supervisor_id" if alias else "supervisor_id"
    if role in ('supervisor_manager', 'admin'):
        return "", []
    return f"AND {col} = %s", [uid]
