from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    JSON,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import declarative_base

Base = declarative_base()

JSONVariant = JSON().with_variant(JSONB(), "postgresql")


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    type = Column(String(16), nullable=False, default="guest")
    name = Column(String(128), nullable=True, default=None)
    email = Column(String(256), nullable=True, default=None, index=True)
    password = Column(String(256), nullable=True, default=None)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    last_active = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    __table_args__ = (
        CheckConstraint("type IN ('guest', 'perma')", name="chk_users_type"),
    )


class FileRecord(Base):
    __tablename__ = "files"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    type = Column(String(16), nullable=False)
    display_name = Column(String(128), nullable=False)
    game = Column(String(32), nullable=False)
    file_meta = Column("metadata", JSONVariant, nullable=False)

    __table_args__ = (
        CheckConstraint("type IN ('model', 'gameplay', 'playback')", name="chk_files_type"),
        Index("idx_files_user_id_asc", "user_id", "id"),
    )
