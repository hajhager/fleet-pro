import os
from datetime import datetime
from werkzeug.utils import secure_filename
from flask import current_app
from core.db_utils import get_pgconn as get_db

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'pdf', 'webp'}

COLUMN_MAP = {
    'driver':   {'photo': 'photo_path', 'id_card': 'id_card_path', 'license_img': 'license_img_path'},
    'vehicle':  {'registration': 'registration_path', 'njm_report': 'njm_report_path', 'estimates': 'estimates_path'},
    'accident': {'njm_report': 'njm_report_path', 'estimates': 'estimates_path'},
}
TABLE_MAP = {'driver': 'drivers', 'vehicle': 'vehicles', 'accident': 'accidents'}


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def save_upload(file, entity, entity_id, field):
    if not file or not file.filename:
        return None, 'لم يتم اختيار ملف'
    if not allowed_file(file.filename):
        return None, 'نوع الملف غير مدعوم'

    ext      = file.filename.rsplit('.', 1)[1].lower()
    filename = secure_filename(f"{entity}_{entity_id}_{field}_{int(datetime.now().timestamp())}.{ext}")
    filepath = os.path.join(current_app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)
    url = f"/static/uploads/{filename}"

    if entity in COLUMN_MAP and field in COLUMN_MAP[entity]:
        column = COLUMN_MAP[entity][field]
        table  = TABLE_MAP[entity]
        conn   = get_db()
        conn.execute(f"UPDATE {table} SET {column}=%s WHERE id=%s", (url, entity_id))
        conn.commit()
        conn.close()

    return url, None
