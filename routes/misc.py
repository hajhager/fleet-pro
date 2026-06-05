from flask import Blueprint, request, jsonify, send_from_directory, current_app
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, get_scope_filter
from core.uploads import save_upload
from core.alerts import get_alerts

misc_bp = Blueprint('misc', __name__)


@misc_bp.route('/api/upload/<entity>/<int:eid>/<field>', methods=['POST'])
@login_required
@license_required
def upload_file(entity, eid, field):
    file = request.files.get('file')
    url, error = save_upload(file, entity, eid, field)
    if error:
        return jsonify({'error': error}), 400
    return jsonify({'success': True, 'url': url})


@misc_bp.route('/api/alerts')
@login_required
@license_required
def alerts():
    return jsonify(get_alerts())


@misc_bp.route('/api/search')
@login_required
@license_required
def search():
    q      = request.args.get('q', '').strip()
    if not q:
        return jsonify([])
    sc, sp = get_scope_filter()
    conn   = get_db()
    results = []
    for r in conn.execute(
        f"SELECT id,name,id_number FROM drivers WHERE (name ILIKE %s OR id_number ILIKE %s) {sc} LIMIT 5",
        [f'%{q}%', f'%{q}%'] + sp
    ).fetchall():
        results.append({'type':'driver','id':r['id'],'title':r['name'],
                        'subtitle':f"هوية: {r['id_number']}"})
    for r in conn.execute(
        f"SELECT id,plate_number,vehicle_type FROM vehicles WHERE (plate_number ILIKE %s OR vehicle_type ILIKE %s) {sc} LIMIT 5",
        [f'%{q}%', f'%{q}%'] + sp
    ).fetchall():
        results.append({'type':'vehicle','id':r['id'],'title':r['plate_number'],
                        'subtitle':r['vehicle_type'] or ''})
    conn.close()
    return jsonify(results)


@misc_bp.route('/static/uploads/<path:filename>')
def uploaded_file(filename):
    return send_from_directory(current_app.config['UPLOAD_FOLDER'], filename)
