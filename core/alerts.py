from core.db_utils import get_pgconn as get_db
from core.database import days_until
from core.decorators import get_scope_filter

WARN_DAYS = 30


def get_alerts():
    conn   = get_db()
    alerts = []
    sc, sp = get_scope_filter()
    sc_d   = sc.replace("supervisor_id", "d.supervisor_id") if sc else sc

    for d in conn.execute(
        f"SELECT id, name, residence_expiry FROM drivers WHERE residence_expiry IS NOT NULL {sc}", sp
    ).fetchall():
        dy = days_until(d['residence_expiry'])
        if dy is not None and dy <= WARN_DAYS:
            alerts.append({'type': 'residence',
                           'level': 'danger' if dy <= 7 else 'warning',
                           'message': f"إقامة {d['name']} {'منتهية' if dy < 0 else f'تنتهي بعد {dy} يوم'}",
                           'days': dy, 'driver_id': d['id']})

    for l in conn.execute(f"""
        SELECT l.expiry_date, l.driver_id AS did, d.name AS dn
        FROM licenses l JOIN drivers d ON l.driver_id = d.id
        WHERE l.expiry_date IS NOT NULL {sc_d}
    """, sp).fetchall():
        dy = days_until(l['expiry_date'])
        if dy is not None and dy <= WARN_DAYS:
            alerts.append({'type': 'license',
                           'level': 'danger' if dy <= 7 else 'warning',
                           'message': f"رخصة {l['dn']} {'منتهية' if dy < 0 else f'تنتهي بعد {dy} يوم'}",
                           'days': dy, 'driver_id': l['did']})

    for v in conn.execute(
        f"SELECT id, plate_number, registration_expiry FROM vehicles WHERE registration_expiry IS NOT NULL {sc}", sp
    ).fetchall():
        dy = days_until(v['registration_expiry'])
        if dy is not None and dy <= WARN_DAYS:
            alerts.append({'type': 'registration',
                           'level': 'danger' if dy <= 7 else 'warning',
                           'message': f"استمارة ({v['plate_number']}) {'منتهية' if dy < 0 else f'تنتهي بعد {dy} يوم'}",
                           'days': dy, 'vehicle_id': v['id']})

    for a in conn.execute(f"""
        SELECT a.end_date, d.name AS dn, v.plate_number AS pn
        FROM authorizations a
        JOIN drivers  d ON a.driver_id  = d.id
        JOIN vehicles v ON a.vehicle_id = v.id
        WHERE a.end_date IS NOT NULL {sc_d}
    """, sp).fetchall():
        dy = days_until(a['end_date'])
        if dy is not None and dy <= WARN_DAYS:
            alerts.append({'type': 'authorization',
                           'level': 'danger' if dy <= 7 else 'warning',
                           'message': f"تفويض {a['dn']} على ({a['pn']}) {'منتهي' if dy < 0 else f'ينتهي بعد {dy} يوم'}",
                           'days': dy})

    conn.close()
    return sorted(alerts, key=lambda x: x['days'] if x['days'] is not None else 9999)
