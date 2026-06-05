import os
from datetime import date, datetime

import psycopg2
import psycopg2.extras


def _get_dsn():
    url = os.environ.get('DATABASE_URL', '')
    if url:
        return url.replace('postgres://', 'postgresql://', 1)
    return (
        f"host={os.environ.get('DB_HOST', 'localhost')} "
        f"port={os.environ.get('DB_PORT', '5432')} "
        f"dbname={os.environ.get('DB_NAME', 'fleet_db')} "
        f"user={os.environ.get('DB_USER', 'postgres')} "
        f"password={os.environ.get('DB_PASSWORD', 'postgres')}"
    )


def get_db():
    conn = psycopg2.connect(_get_dsn())
    conn.autocommit = False
    return conn


def get_cursor(conn):
    return conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)


def days_until(date_str):
    if not date_str:
        return None
    try:
        if isinstance(date_str, (date, datetime)):
            d = date_str if isinstance(date_str, date) else date_str.date()
        else:
            d = datetime.strptime(str(date_str), '%Y-%m-%d').date()
        return (d - date.today()).days
    except (ValueError, TypeError):
        return None


def init_db():
    conn = get_db()
    c    = get_cursor(conn)
    _create_tables(c)
    _seed_data(c)
    conn.commit()
    conn.close()
    print("PostgreSQL database ready.")


def _create_tables(c):
    c.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id          SERIAL PRIMARY KEY,
            username    TEXT UNIQUE NOT NULL,
            password    TEXT NOT NULL,
            role        TEXT NOT NULL DEFAULT 'supervisor',
            name        TEXT,
            phone       TEXT,
            email       TEXT,
            otp_code    TEXT,
            otp_expires TIMESTAMP,
            created_at  TIMESTAMP DEFAULT NOW()
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS drivers (
            id               SERIAL PRIMARY KEY,
            supervisor_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
            name             TEXT NOT NULL,
            id_number        TEXT UNIQUE NOT NULL,
            phone            TEXT,
            residence_expiry DATE,
            hire_date        DATE,
            salary           NUMERIC(12,2),
            photo_path       TEXT,
            id_card_path     TEXT,
            license_img_path TEXT,
            notes            TEXT,
            created_at       TIMESTAMP DEFAULT NOW(),
            updated_at       TIMESTAMP DEFAULT NOW()
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS rental_companies (
            id         SERIAL PRIMARY KEY,
            name       TEXT UNIQUE NOT NULL,
            phone      TEXT,
            email      TEXT,
            address    TEXT,
            notes      TEXT,
            created_at TIMESTAMP DEFAULT NOW()
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS vehicles (
            id                  SERIAL PRIMARY KEY,
            supervisor_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
            plate_number        TEXT UNIQUE NOT NULL,
            vehicle_type        TEXT,
            model_year          INTEGER,
            chassis_number      TEXT,
            registration_date   DATE,
            registration_expiry DATE,
            registration_path   TEXT,
            njm_report_path     TEXT,
            estimates_path      TEXT,
            status              TEXT DEFAULT 'active',
            rental_company_id   INTEGER REFERENCES rental_companies(id) ON DELETE SET NULL,
            monthly_rent        NUMERIC(12,2) DEFAULT 0,
            rent_start_date     DATE,
            rent_end_date       DATE,
            created_at          TIMESTAMP DEFAULT NOW()
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS licenses (
            id             SERIAL PRIMARY KEY,
            driver_id      INTEGER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
            license_number TEXT,
            license_type   TEXT,
            issue_date     DATE,
            expiry_date    DATE
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS authorizations (
            id         SERIAL PRIMARY KEY,
            driver_id  INTEGER NOT NULL REFERENCES drivers(id)  ON DELETE CASCADE,
            vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            start_date DATE,
            end_date   DATE
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS maintenance (
            id               SERIAL PRIMARY KEY,
            supervisor_id    INTEGER REFERENCES users(id)    ON DELETE SET NULL,
            vehicle_id       INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            maintenance_type TEXT NOT NULL,
            maintenance_date DATE NOT NULL,
            kilometers       INTEGER,
            description      TEXT,
            cost             NUMERIC(12,2),
            created_at       TIMESTAMP DEFAULT NOW()
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS accidents (
            id               SERIAL PRIMARY KEY,
            supervisor_id    INTEGER REFERENCES users(id)    ON DELETE SET NULL,
            vehicle_id       INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            driver_id        INTEGER REFERENCES drivers(id),
            accident_date    DATE NOT NULL,
            description      TEXT,
            fault_percentage INTEGER DEFAULT 0,
            njm_report_path  TEXT,
            estimates_path   TEXT,
            estimate_amount  NUMERIC(12,2),
            status           TEXT DEFAULT 'open',
            created_at       TIMESTAMP DEFAULT NOW()
        )
    """)


def _seed_data(c):
    accounts = [
        ('admin', 'admin123', 'admin',              'مدير عام',      None,         'admin@fleet.com'),
        ('chief', 'chief123', 'supervisor_manager', 'رئيس المشرفين', '0501111111', 'chief@fleet.com'),
        ('sup1',  'sup1123',  'supervisor',         'المشرف أحمد',   '0502222222', 'sup1@fleet.com'),
        ('sup2',  'sup2123',  'supervisor',         'المشرف خالد',   '0503333333', 'sup2@fleet.com'),
    ]
    for row in accounts:
        c.execute("""
            INSERT INTO users (username, password, role, name, phone, email)
            VALUES (%s,%s,%s,%s,%s,%s)
            ON CONFLICT (username) DO NOTHING
        """, row)

    c.execute("""
        INSERT INTO drivers (supervisor_id, name, id_number, phone, residence_expiry, hire_date, salary)
        VALUES
            (3,'محمد العنزي', '2456789012','0501234567','2025-05-15','2022-01-01',4500),
            (3,'أحمد الرشيدي','2567890123','0509876543','2026-03-20','2021-06-15',4200),
            (4,'خالد القحطاني','2678901234','0554321098','2025-08-10','2023-02-01',3800),
            (4,'سعد الزهراني','2789012345','0567891234','2026-11-30','2020-09-10',5000)
        ON CONFLICT (id_number) DO NOTHING
    """)

    c.execute("""
        INSERT INTO vehicles (supervisor_id, plate_number, vehicle_type, model_year,
                              chassis_number, registration_date, registration_expiry, status)
        VALUES
            (3,'أ ب ج 1234','تويوتا كامري', 2023,'CH001','2024-01-15','2025-07-18','active'),
            (3,'د هـ و 5678','هونداي سوناتا',2022,'CH002','2024-03-10','2025-10-05','active'),
            (4,'ط ي ك 9012','فورد إكسبلورر',2021,'CH003','2024-02-20','2025-12-20','maintenance'),
            (4,'ل م ن 3456','نيسان باترول', 2024,'CH004','2024-06-01','2026-06-01','active')
        ON CONFLICT (plate_number) DO NOTHING
    """)

    c.execute("""
        INSERT INTO licenses (driver_id, license_number, license_type, issue_date, expiry_date)
        SELECT d.id, v.lic, v.tp, v.iss::date, v.exp::date
        FROM (VALUES
            ('2456789012','LIC-001','خاصة','2022-01-10','2025-04-22'),
            ('2567890123','LIC-002','خاصة','2021-06-20','2026-06-20'),
            ('2678901234','LIC-003','عامة','2023-02-05','2025-09-05'),
            ('2789012345','LIC-004','خاصة','2020-09-15','2026-09-15')
        ) AS v(idnum, lic, tp, iss, exp)
        JOIN drivers d ON d.id_number = v.idnum
        WHERE NOT EXISTS (SELECT 1 FROM licenses l WHERE l.driver_id = d.id)
    """)

    c.execute("""
        INSERT INTO authorizations (driver_id, vehicle_id, start_date, end_date)
        SELECT d.id, vh.id, a.s::date, a.e::date
        FROM (VALUES
            ('2456789012','أ ب ج 1234','2024-01-15','2025-01-15'),
            ('2567890123','د هـ و 5678','2024-03-10','2025-03-10'),
            ('2678901234','ط ي ك 9012','2024-02-20','2025-02-20'),
            ('2789012345','ل م ن 3456','2024-06-01','2025-06-01')
        ) AS a(idnum, plate, s, e)
        JOIN drivers  d  ON d.id_number    = a.idnum
        JOIN vehicles vh ON vh.plate_number = a.plate
        WHERE NOT EXISTS (
            SELECT 1 FROM authorizations au
            WHERE au.driver_id = d.id AND au.vehicle_id = vh.id
        )
    """)

    c.execute("""
        INSERT INTO rental_companies (name)
        VALUES ('شركة الوطنية للتأجير'),('بدر للسيارات'),('الخليج للتأجير')
        ON CONFLICT (name) DO NOTHING
    """)

    c.execute("""
        UPDATE vehicles SET rental_company_id=1, monthly_rent=3500
        WHERE plate_number IN ('أ ب ج 1234','د هـ و 5678')
          AND rental_company_id IS NULL
    """)
    c.execute("""
        UPDATE vehicles SET rental_company_id=2, monthly_rent=4200
        WHERE plate_number IN ('ط ي ك 9012','ل م ن 3456')
          AND rental_company_id IS NULL
    """)
