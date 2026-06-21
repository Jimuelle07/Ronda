"""Pydantic request/response models for the Ronda API."""
from typing import Optional
from pydantic import BaseModel


class ConfigOut(BaseModel):
    contract_id: str
    token_id: str
    network: str
    rpc_url: str
    network_passphrase: str
    grant_amount: int


class BeneficiaryIn(BaseModel):
    full_name: str
    barangay: str
    region: str
    philsys_id: str
    wallet: str


class BeneficiaryOut(BaseModel):
    id: int
    full_name: str
    barangay: str
    region: str
    id_hash: str
    wallet: str
    registered_on_chain: bool


# --- transaction building ---
class InitTxIn(BaseModel):
    source: str  # officer (admin) public key
    token: Optional[str] = None  # defaults to configured TOKEN_ID
    grant_amount: Optional[int] = None  # defaults to configured GRANT_AMOUNT


class FundTxIn(BaseModel):
    source: str  # funder public key
    amount: int


class RegisterTxIn(BaseModel):
    source: str  # admin public key
    beneficiary_id: int


class DisburseTxIn(BaseModel):
    source: str  # admin public key
    beneficiary_id: int
    cycle: int


class UnsignedTxOut(BaseModel):
    xdr: str


class SubmitTxIn(BaseModel):
    signed_xdr: str
    intent: str  # "init" | "fund" | "register" | "disburse"
    beneficiary_id: Optional[int] = None
    cycle: Optional[int] = None


class SubmitTxOut(BaseModel):
    status: str
    tx_hash: str


class StatusOut(BaseModel):
    beneficiary_id: int
    full_name: str
    cycle: int
    paid: bool
    balance: int


class AuditRow(BaseModel):
    beneficiary_id: int
    full_name: str
    barangay: str
    region: str
    wallet: str
    registered_on_chain: bool
    paid: bool
