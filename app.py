import os
from flask import Flask
from core.database import init_db

from routes.auth        import auth_bp
from routes.dashboard   import dashboard_bp
from routes.drivers     import drivers_bp
from routes.vehicles    import vehicles_bp
from routes.maintenance import maintenance_bp
from routes.accidents   import accidents_bp
from routes.users       import users_bp
from routes.reports     import reports_bp
from routes.rental      import rental_bp
from routes.misc        import misc_bp


def create_app():
    app = Flask(__name__)
    app.secret_key = os.environ.get('SECRET_KEY', 'fleet_secret_key_2025_xK9mP')

    upload_folder = os.path.join(os.path.dirname(__file__), 'static', 'uploads')
    os.makedirs(upload_folder, exist_ok=True)
    app.config['UPLOAD_FOLDER']      = upload_folder
    app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

    for bp in [auth_bp, dashboard_bp, drivers_bp, vehicles_bp,
               maintenance_bp, accidents_bp, users_bp, reports_bp, rental_bp, misc_bp]:
        app.register_blueprint(bp)

    return app


if __name__ == '__main__':
    init_db()
    app = create_app()
    print("\n" + "="*50)
    print("  Fleet Management System — PostgreSQL")
    print("="*50)
    print("  Set environment variables before running:")
    print("  DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD")
    print("  or DATABASE_URL=postgresql://user:pass@host/db")
    print()
    print("  http://localhost:5050")
    print("  admin / admin123  |  chief / chief123")
    print("="*50 + "\n")
    app.run(host='127.0.0.1', port=5050, debug=False)
