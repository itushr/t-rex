import logging
from sqlalchemy import inspect, text
from mlserver.database.models import Base
from mlserver.database.session import engine, local_engine

logger = logging.getLogger("server.init_db")

LEGACY_TABLES = ("playbacks", "models", "gameplays")


def _reset_legacy_tables(target_engine) -> None:
    insp = inspect(target_engine)
    existing = set(insp.get_table_names())

    with target_engine.begin() as conn:
        for legacy in LEGACY_TABLES:
            if legacy in existing:
                conn.execute(text(f'DROP TABLE IF EXISTS "{legacy}" CASCADE' if target_engine.dialect.name == "postgresql" else f'DROP TABLE IF EXISTS "{legacy}"'))

        if "users" in existing:
            cols = {c["name"] for c in insp.get_columns("users")}
            if "type" not in cols or "email" not in cols:
                conn.execute(text('DROP TABLE IF EXISTS "files" CASCADE' if target_engine.dialect.name == "postgresql" else 'DROP TABLE IF EXISTS "files"'))
                conn.execute(text('DROP TABLE IF EXISTS "users" CASCADE' if target_engine.dialect.name == "postgresql" else 'DROP TABLE IF EXISTS "users"'))


def _ensure_engine_schema(target_engine) -> None:
    _reset_legacy_tables(target_engine)
    Base.metadata.create_all(bind=target_engine)


def init_database() -> None:
    try:
        _ensure_engine_schema(local_engine)
    except Exception as err:
        logger.warning("Could not initialize local SQLite tables: %s", err)
    if engine != local_engine:
        try:
            _ensure_engine_schema(engine)
        except Exception as err:
            logger.warning("Could not initialize database tables: %s", err)


if __name__ == "__main__":
    init_database()
    print("Database tables (users, files) initialized successfully.")
