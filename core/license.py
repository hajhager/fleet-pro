import os
import json
from datetime import datetime, timedelta

LICENSE_FILE = os.path.join(os.path.dirname(__file__), '..', 'license.dat')

TRIAL_DAYS  = 60
UNLOCK_CODE = "FLEET2025"


def _read():
    try:
        with open(LICENSE_FILE, 'r') as f:
            return json.load(f)
    except Exception:
        return None


def _write(data):
    with open(LICENSE_FILE, 'w') as f:
        json.dump(data, f)


def _initialize():
    if _read() is None:
        _write({
            "install_date":    datetime.now().strftime("%Y-%m-%d"),
            "activated":       False,
            "activation_date": None
        })


def check_license():
    _initialize()
    data = _read()

    if data.get("activated"):
        return {"status": "ok", "mode": "activated"}

    try:
        install = datetime.strptime(data["install_date"], "%Y-%m-%d")
    except Exception:
        install = datetime.now()
        data["install_date"] = install.strftime("%Y-%m-%d")
        _write(data)

    elapsed   = (datetime.now() - install).days
    remaining = TRIAL_DAYS - elapsed

    if remaining > 0:
        return {"status": "ok", "mode": "trial", "days_left": remaining}

    return {"status": "expired", "days": abs(remaining)}


def activate(code):
    if code.strip().upper() == UNLOCK_CODE:
        data = _read() or {}
        data["activated"]       = True
        data["activation_date"] = datetime.now().strftime("%Y-%m-%d")
        _write(data)
        return True
    return False


def get_info():
    _initialize()
    data   = _read()
    result = check_license()
    result["install_date"] = data.get("install_date", "—")
    result["activated"]    = data.get("activated", False)
    return result
