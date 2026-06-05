from flask import Blueprint, request, jsonify
from core.db_utils import get_pgconn as get_db
from core.decorators import login_required, license_required, role_required
from datetime import datetime

rental_bp = Blueprint('rental', __name__)


def _fmt(rows):
    result = []
    for r in (rows if isinstance(rows, list) else [rows]):
        if not r:
            continue
        rd = dict(r)
        for k, v in rd.items():
            if hasattr(v, 'isoformat'):
                rd[k] = v.isoformat()
            elif hasattr(v, '__float__') and not isinstance(v, (int, float, bool)):
                try:
                    rd[k] = float(v)
                except Exception:
                    pass
        result.append(rd)
    return result


@rental_bp.route('/api/rental-companies')
@login_required
@license_required
def list_companies():
    conn = get_db()
    rows = conn.execute("""
        SELECT rc.*,
               COUNT(v.id)                      AS vehicles_count,
               COALESCE(SUM(v.monthly_rent), 0) AS total_monthly
        FROM rental_companies rc
        LEFT JOIN vehicles v ON v.rental_company_id = rc.id
        GROUP BY rc.id ORDER BY rc.name
    """).fetchall()
    conn.close()
    return jsonify(_fmt(rows))


@rental_bp.route('/api/rental-companies', methods=['POST'])
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def add_company():
    data = request.json or {}
    conn = get_db()
    try:
        c = conn.cursor()
        c.execute("""
            INSERT INTO rental_companies (name, phone, email, address, notes)
            VALUES (%s,%s,%s,%s,%s)
        """, (data['name'], data.get('phone'), data.get('email'),
              data.get('address'), data.get('notes')))
        conn.commit()
        return jsonify({'success': True, 'id': c.lastrowid})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@rental_bp.route('/api/rental-companies/<int:cid>', methods=['PUT'])
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def update_company(cid):
    data = request.json or {}
    conn = get_db()
    try:
        conn.execute("""
            UPDATE rental_companies
            SET name=%s, phone=%s, email=%s, address=%s, notes=%s
            WHERE id=%s
        """, (data['name'], data.get('phone'), data.get('email'),
              data.get('address'), data.get('notes'), cid))
        conn.commit()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 400
    finally:
        conn.close()


@rental_bp.route('/api/rental-companies/<int:cid>', methods=['DELETE'])
@login_required
@license_required
@role_required('supervisor_manager')
def delete_company(cid):
    conn = get_db()
    conn.execute("UPDATE vehicles SET rental_company_id=NULL WHERE rental_company_id=%s", (cid,))
    conn.execute("DELETE FROM rental_companies WHERE id=%s", (cid,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})


@rental_bp.route('/api/reports/rental')
@login_required
@license_required
@role_required('supervisor_manager', 'admin')
def rental_report():
    date_from = request.args.get('date_from', '')
    date_to   = request.args.get('date_to',   '')
    months    = _calc_months(date_from, date_to)
    conn      = get_db()

    vehicles = conn.execute("""
        SELECT v.id, v.plate_number, v.vehicle_type, v.model_year,
               v.monthly_rent, v.rent_start_date, v.rent_end_date, v.status,
               rc.id   AS company_id,
               rc.name AS company_name,
               u.name  AS supervisor_name
        FROM vehicles v
        LEFT JOIN rental_companies rc ON v.rental_company_id = rc.id
        LEFT JOIN users u ON v.supervisor_id = u.id
        WHERE v.rental_company_id IS NOT NULL
        ORDER BY rc.name, v.plate_number
    """).fetchall()

    vehicles_list = []
    for v in vehicles:
        vd             = _fmt([v])[0]
        monthly        = float(v['monthly_rent'] or 0)
        vd['monthly_rent']      = monthly
        vd['effective_months']  = months
        vd['total_rent']        = round(monthly * months, 2)
        vehicles_list.append(vd)

    companies_map = {}
    for v in vehicles_list:
        cid   = v['company_id']
        cname = v['company_name'] or 'غير محدد'
        if cid not in companies_map:
            companies_map[cid] = {
                'company_id':    cid,
                'company_name':  cname,
                'vehicles_count': 0,
                'monthly_total': 0.0,
                'period_total':  0.0,
            }
        companies_map[cid]['vehicles_count'] += 1
        companies_map[cid]['monthly_total']  += v['monthly_rent']
        companies_map[cid]['period_total']   += v['total_rent']

    companies_list = sorted(companies_map.values(), key=lambda x: x['period_total'], reverse=True)

    totals_row = conn.execute("""
        SELECT COUNT(v.id)                         AS total_vehicles,
               COALESCE(SUM(v.monthly_rent), 0)    AS total_monthly,
               COUNT(DISTINCT v.rental_company_id) AS total_companies
        FROM vehicles v
        WHERE v.rental_company_id IS NOT NULL
    """).fetchone()

    totals = dict(totals_row)
    totals['total_monthly']    = float(totals['total_monthly'])
    totals['period_total']     = round(totals['total_monthly'] * months, 2)
    totals['effective_months'] = months
    totals['date_from']        = date_from
    totals['date_to']          = date_to

    conn.close()
    return jsonify({'totals': totals, 'companies': companies_list, 'vehicles': vehicles_list})


def _calc_months(date_from, date_to):
    if not date_from or not date_to:
        return 1
    try:
        d1 = datetime.strptime(date_from, '%Y-%m-%d')
        d2 = datetime.strptime(date_to,   '%Y-%m-%d')
        return max(1, (d2.year - d1.year) * 12 + (d2.month - d1.month) + 1)
    except Exception:
        return 1
