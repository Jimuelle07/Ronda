"""Off-chain registry.

The contract stores beneficiaries only by `id_hash` and cannot enumerate them, and
PhilSys PII must never touch the chain. This SQLite-backed registry holds the human
details (name, barangay, wallet) plus the `id_hash` we register on-chain, and a log
of payouts so the audit table is fast.
"""
from datetime import datetime, timezone
from typing import Optional

from sqlmodel import Field, SQLModel, create_engine, Session

from config import DB_URL


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Beneficiary(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    full_name: str
    barangay: str
    region: str
    # PhilSys/Listahanan id kept off-chain; only its hash is registered on-chain.
    philsys_id: str
    id_hash: str = Field(index=True, unique=True)  # sha256 hex of philsys_id
    wallet: str
    registered_on_chain: bool = False
    created_at: datetime = Field(default_factory=_now)


class Payout(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    beneficiary_id: int = Field(index=True)
    cycle: int = Field(index=True)
    tx_hash: str
    amount: int
    created_at: datetime = Field(default_factory=_now)


engine = create_engine(DB_URL, connect_args={"check_same_thread": False})


def init_db() -> None:
    SQLModel.metadata.create_all(engine)


def get_session() -> Session:
    return Session(engine)
