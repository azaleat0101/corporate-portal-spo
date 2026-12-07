"""Seed roles and enforce relational invariants.

Revision ID: 0002
Revises: 0001
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        "INSERT INTO roles (name) VALUES ('employee'), ('department_head'), ('senior_manager'), ('admin') "
        "ON CONFLICT (name) DO NOTHING"
    )
    op.execute("""
        CREATE FUNCTION portal_lock_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            PERFORM pg_advisory_xact_lock(41071201);
            RETURN NULL;
        END
        $$
    """)
    op.execute("""
        CREATE TRIGGER lock_user_hierarchy
        BEFORE INSERT OR UPDATE OF manager_id, department_id, role_id, is_active ON users
        FOR EACH STATEMENT EXECUTE FUNCTION portal_lock_hierarchy()
    """)
    op.execute("""
        CREATE TRIGGER lock_department_hierarchy
        BEFORE UPDATE OF head_id ON departments
        FOR EACH STATEMENT EXECUTE FUNCTION portal_lock_hierarchy()
    """)
    op.execute("""
        CREATE FUNCTION portal_check_manager() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF EXISTS (
                WITH RECURSIVE ancestors(id) AS (
                    SELECT manager_id FROM users WHERE id = NEW.id
                    UNION
                    SELECT u.manager_id FROM users u JOIN ancestors a ON u.id = a.id
                )
                SELECT 1 FROM ancestors WHERE id = NEW.id
            ) THEN
                RAISE EXCEPTION 'Manager hierarchy contains a cycle'
                    USING ERRCODE = '23514', CONSTRAINT = 'ck_user_manager_cycle';
            END IF;
            RETURN NULL;
        END
        $$
    """)
    op.execute("""
        CREATE CONSTRAINT TRIGGER check_manager_hierarchy
        AFTER INSERT OR UPDATE OF manager_id ON users
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION portal_check_manager()
    """)
    op.execute("""
        CREATE FUNCTION portal_check_department_head() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM departments d
                JOIN users u ON u.id = d.head_id
                JOIN roles r ON r.id = u.role_id
                WHERE (CASE WHEN TG_TABLE_NAME = 'departments' THEN d.id ELSE u.id END) = NEW.id
                  AND (u.department_id IS DISTINCT FROM d.id OR NOT u.is_active
                       OR r.name NOT IN ('department_head', 'senior_manager', 'admin'))
            ) THEN
                RAISE EXCEPTION 'Department head must be an active manager in that department'
                    USING ERRCODE = '23514', CONSTRAINT = 'ck_department_head';
            END IF;
            RETURN NULL;
        END
        $$
    """)
    op.execute("""
        CREATE CONSTRAINT TRIGGER check_department_head
        AFTER INSERT OR UPDATE OF head_id ON departments
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION portal_check_department_head()
    """)
    op.execute("""
        CREATE CONSTRAINT TRIGGER check_head_membership
        AFTER UPDATE OF department_id, role_id, is_active ON users
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION portal_check_department_head()
    """)
    op.execute("""
        CREATE FUNCTION portal_assert_request_details(target_id integer) RETURNS void
        LANGUAGE plpgsql AS $$
        DECLARE
            request_type text;
        BEGIN
            SELECT type INTO request_type FROM requests WHERE id = target_id FOR UPDATE;
            IF FOUND AND (
                (request_type = 'leave') <> EXISTS (
                    SELECT 1 FROM leave_details WHERE request_id = target_id
                )
                OR (request_type = 'profile_change') <> EXISTS (
                    SELECT 1 FROM profile_change_details WHERE request_id = target_id
                )
            ) THEN
                RAISE EXCEPTION 'Request must have its corresponding details'
                    USING ERRCODE = '23514', CONSTRAINT = 'ck_request_details';
            END IF;
        END
        $$
    """)
    op.execute("""
        CREATE FUNCTION portal_check_request_details() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_TABLE_NAME = 'requests' THEN
                PERFORM portal_assert_request_details(NEW.id);
            ELSE
                IF TG_OP <> 'DELETE' THEN
                    PERFORM portal_assert_request_details(NEW.request_id);
                END IF;
                IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.request_id <> OLD.request_id) THEN
                    PERFORM portal_assert_request_details(OLD.request_id);
                END IF;
            END IF;
            RETURN NULL;
        END
        $$
    """)
    for table, events in (
        ("requests", "INSERT OR UPDATE OF type"),
        ("leave_details", "INSERT OR UPDATE OR DELETE"),
        ("profile_change_details", "INSERT OR UPDATE OR DELETE"),
    ):
        op.execute(f"""
            CREATE CONSTRAINT TRIGGER check_request_details
            AFTER {events} ON {table}
            DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION portal_check_request_details()
        """)
    op.execute("""
        DO $$
        DECLARE item record;
        BEGIN
            FOR item IN SELECT id FROM requests LOOP
                PERFORM portal_assert_request_details(item.id);
            END LOOP;
        END
        $$
    """)


def downgrade():
    for table in ("requests", "leave_details", "profile_change_details"):
        op.execute(f"DROP TRIGGER check_request_details ON {table}")
    op.execute("DROP TRIGGER check_head_membership ON users")
    op.execute("DROP TRIGGER check_department_head ON departments")
    op.execute("DROP TRIGGER check_manager_hierarchy ON users")
    op.execute("DROP TRIGGER lock_department_hierarchy ON departments")
    op.execute("DROP TRIGGER lock_user_hierarchy ON users")
    op.execute("DROP FUNCTION portal_check_request_details()")
    op.execute("DROP FUNCTION portal_assert_request_details(integer)")
    op.execute("DROP FUNCTION portal_check_department_head()")
    op.execute("DROP FUNCTION portal_check_manager()")
    op.execute("DROP FUNCTION portal_lock_hierarchy()")
    # Keep referenced roles so a rollback preserves users.
