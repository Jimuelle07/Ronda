"""Ronda backend API.

Owns the off-chain beneficiary registry and brokers Soroban transactions:
build/simulate unsigned XDR for the browser wallet to sign, submit the signed XDR,
and read contract view state for the audit and status screens.
"""
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlmodel import select

import config
import soroban
from soroban import ChainError
from registry import Beneficiary, Payout, get_session, init_db
from schemas import (
    AuditRow,
    BeneficiaryIn,
    BeneficiaryOut,
    ConfigOut,
    DisburseTxIn,
    FundTxIn,
    InitTxIn,
    RegisterTxIn,
    StatusOut,
    SubmitTxIn,
    SubmitTxOut,
    UnsignedTxOut,
)

app = FastAPI(title="Ronda API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[config.WEB_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()


@app.exception_handler(ChainError)
def _chain_error_handler(request: Request, exc: ChainError) -> JSONResponse:
    # Contract/simulation errors (e.g. AlreadyPaid) -> clean 400 for the UI.
    return JSONResponse(status_code=400, content={"detail": str(exc)})


def _require_contract() -> None:
    if not config.CONTRACT_ID:
        raise HTTPException(503, "CONTRACT_ID not configured (deploy the contract first)")


def _get_beneficiary(beneficiary_id: int) -> Beneficiary:
    with get_session() as s:
        b = s.get(Beneficiary, beneficiary_id)
        if not b:
            raise HTTPException(404, "beneficiary not found")
        return b


# --------------------------------------------------------------------------- #
# config + registry
# --------------------------------------------------------------------------- #
@app.get("/config", response_model=ConfigOut)
def get_config() -> ConfigOut:
    return ConfigOut(
        contract_id=config.CONTRACT_ID,
        token_id=config.TOKEN_ID,
        network=config.NETWORK_NAME,
        rpc_url=config.RPC_URL,
        network_passphrase=config.NETWORK_PASSPHRASE,
        grant_amount=config.GRANT_AMOUNT,
    )


@app.post("/beneficiaries", response_model=BeneficiaryOut)
def create_beneficiary(body: BeneficiaryIn) -> BeneficiaryOut:
    idh = soroban.id_hash(body.philsys_id)
    with get_session() as s:
        existing = s.exec(
            select(Beneficiary).where(Beneficiary.id_hash == idh)
        ).first()
        if existing:
            # Duplicate id_hash => same person => the anti-ghost guard, off-chain.
            raise HTTPException(409, "beneficiary with this PhilSys id already registered")
        b = Beneficiary(
            full_name=body.full_name,
            barangay=body.barangay,
            region=body.region,
            philsys_id=body.philsys_id,
            id_hash=idh,
            wallet=body.wallet,
        )
        s.add(b)
        s.commit()
        s.refresh(b)
        return _to_out(b)


@app.get("/beneficiaries", response_model=list[BeneficiaryOut])
def list_beneficiaries() -> list[BeneficiaryOut]:
    with get_session() as s:
        return [_to_out(b) for b in s.exec(select(Beneficiary)).all()]


# --------------------------------------------------------------------------- #
# transaction building (returns unsigned XDR)
# --------------------------------------------------------------------------- #
@app.post("/tx/init", response_model=UnsignedTxOut)
def tx_init(body: InitTxIn) -> UnsignedTxOut:
    _require_contract()
    token = body.token or config.TOKEN_ID
    grant = body.grant_amount or config.GRANT_AMOUNT
    if not token:
        raise HTTPException(400, "no token configured")
    return UnsignedTxOut(xdr=soroban.build_init(body.source, token, grant))


@app.post("/tx/fund", response_model=UnsignedTxOut)
def tx_fund(body: FundTxIn) -> UnsignedTxOut:
    _require_contract()
    return UnsignedTxOut(xdr=soroban.build_fund(body.source, body.amount))


@app.post("/tx/register", response_model=UnsignedTxOut)
def tx_register(body: RegisterTxIn) -> UnsignedTxOut:
    _require_contract()
    b = _get_beneficiary(body.beneficiary_id)
    return UnsignedTxOut(xdr=soroban.build_register(body.source, b.id_hash, b.wallet))


@app.post("/tx/disburse", response_model=UnsignedTxOut)
def tx_disburse(body: DisburseTxIn) -> UnsignedTxOut:
    _require_contract()
    b = _get_beneficiary(body.beneficiary_id)
    return UnsignedTxOut(xdr=soroban.build_disburse(body.source, b.id_hash, body.cycle))


# --------------------------------------------------------------------------- #
# submission
# --------------------------------------------------------------------------- #
@app.post("/tx/submit", response_model=SubmitTxOut)
def tx_submit(body: SubmitTxIn) -> SubmitTxOut:
    try:
        status, tx_hash = soroban.submit(body.signed_xdr)
    except Exception as e:  # surface chain errors (e.g. AlreadyPaid) to the UI
        raise HTTPException(400, str(e))

    # Reflect successful writes in the off-chain registry.
    if status == "SUCCESS":
        with get_session() as s:
            if body.intent == "register" and body.beneficiary_id:
                b = s.get(Beneficiary, body.beneficiary_id)
                if b:
                    b.registered_on_chain = True
                    s.add(b)
                    s.commit()
            elif body.intent == "disburse" and body.beneficiary_id and body.cycle is not None:
                s.add(
                    Payout(
                        beneficiary_id=body.beneficiary_id,
                        cycle=body.cycle,
                        tx_hash=tx_hash,
                        amount=config.GRANT_AMOUNT,
                    )
                )
                s.commit()
    return SubmitTxOut(status=status, tx_hash=tx_hash)


# --------------------------------------------------------------------------- #
# reads: status + audit
# --------------------------------------------------------------------------- #
@app.get("/status", response_model=StatusOut)
def get_status(beneficiary_id: int, cycle: int) -> StatusOut:
    _require_contract()
    b = _get_beneficiary(beneficiary_id)
    paid = soroban.read_is_paid(b.id_hash, cycle)
    try:
        balance = soroban.read_balance(b.wallet)
    except Exception:
        balance = 0
    return StatusOut(
        beneficiary_id=b.id,
        full_name=b.full_name,
        cycle=cycle,
        paid=paid,
        balance=balance,
    )


@app.get("/audit", response_model=list[AuditRow])
def get_audit(cycle: int) -> list[AuditRow]:
    _require_contract()
    rows: list[AuditRow] = []
    with get_session() as s:
        beneficiaries = s.exec(select(Beneficiary)).all()
    for b in beneficiaries:
        try:
            paid = soroban.read_is_paid(b.id_hash, cycle) if b.registered_on_chain else False
        except Exception:
            paid = False
        rows.append(
            AuditRow(
                beneficiary_id=b.id,
                full_name=b.full_name,
                barangay=b.barangay,
                region=b.region,
                wallet=b.wallet,
                registered_on_chain=b.registered_on_chain,
                paid=paid,
            )
        )
    return rows


def _to_out(b: Beneficiary) -> BeneficiaryOut:
    return BeneficiaryOut(
        id=b.id,
        full_name=b.full_name,
        barangay=b.barangay,
        region=b.region,
        id_hash=b.id_hash,
        wallet=b.wallet,
        registered_on_chain=b.registered_on_chain,
    )
