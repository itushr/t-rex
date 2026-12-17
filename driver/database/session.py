from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from database.models import Base

DRIVER_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = DRIVER_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

SQLITE_URL = f"sqlite:///{DATA_DIR / 'local.db'}"
local_engine = create_engine(SQLITE_URL, connect_args={"check_same_thread": False})


@event.listens_for(local_engine, "connect")
def _enable_sqlite_fk(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionSqlite = sessionmaker(autocommit=False, autoflush=False, bind=local_engine)


def init_local_db() -> None:
    Base.metadata.create_all(bind=local_engine)
