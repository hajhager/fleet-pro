import random, string, urllib.request, urllib.parse, os, json
from datetime import datetime, timedelta
from core.db_utils import get_pgconn as get_db


def generate_otp(length=6):
    return ''.join(random.choices(string.digits, k=length))


def create_otp(user_id):
    code    = generate_otp()
    expires = (datetime.now() + timedelta(minutes=10)).strftime('%Y-%m-%d %H:%M:%S')
    conn    = get_db()
    conn.execute("UPDATE users SET otp_code=%s, otp_expires=%s WHERE id=%s", (code, expires, user_id))
    conn.commit()
    conn.close()
    return code


def verify_otp(user_id, code):
    conn = get_db()
    row  = conn.execute("SELECT otp_code, otp_expires FROM users WHERE id=%s", (user_id,)).fetchone()
    conn.close()
    if not row or not row['otp_code']:
        return False
    if row['otp_code'] != code:
        return False
    try:
        exp = row['otp_expires']
        if hasattr(exp, 'replace'):
            exp = datetime.strptime(str(exp)[:19], '%Y-%m-%d %H:%M:%S')
        if datetime.now() > exp:
            return False
    except Exception:
        return False
    conn = get_db()
    conn.execute("UPDATE users SET otp_code=NULL, otp_expires=NULL WHERE id=%s", (user_id,))
    conn.commit()
    conn.close()
    return True


def send_whatsapp_otp(phone, code, name=''):
    api_key = _load_api_key()
    if not api_key:
        return False, 'no_api_key'
    phone_clean = phone.replace(' ','').replace('-','').replace('+','')
    if phone_clean.startswith('0'):
        phone_clean = '966' + phone_clean[1:]
    msg = f"نظام إدارة الأسطول\nمرحباً {name}\nرمز التحقق: {code}\nصالح 10 دقائق"
    try:
        params = urllib.parse.urlencode({'phone': phone_clean, 'text': msg, 'apikey': api_key})
        url    = f"https://api.callmebot.com/whatsapp.php?{params}"
        req    = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = resp.read().decode()
            return ('Message Sent' in body or '200' in body), body[:100]
    except Exception as e:
        return False, str(e)


def _load_api_key():
    cfg_path = os.path.join(os.path.dirname(__file__), '..', 'config.json')
    try:
        with open(cfg_path) as f:
            return json.load(f).get('callmebot_api_key', '')
    except Exception:
        return ''
