"""Soroban chain interaction.

The backend never holds a secret key for officers: it only *builds* and *simulates*
transactions (returning unsigned XDR for the browser wallet to sign) and *submits*
the XDR the browser signs. It also reads contract view state via simulation.
"""
import hashlib
import re
import time

from stellar_sdk import (
    Account,
    Network,
    SorobanServer,
    TransactionBuilder,
    TransactionEnvelope,
    scval,
)
from stellar_sdk import xdr as stellar_xdr
from stellar_sdk.exceptions import PrepareTransactionException
from stellar_sdk.soroban_rpc import GetTransactionStatus

import config

server = SorobanServer(config.RPC_URL)

# Map contract error codes (see lib.rs `enum Error`) to friendly messages so the
# UI shows e.g. "Already paid this cycle" instead of a raw simulation dump.
CONTRACT_ERRORS = {
    1: "Program already initialized",
    2: "Beneficiary is not registered",
    3: "Beneficiary already registered",
    4: "Already paid this cycle",
}


class ChainError(Exception):
    """A contract/simulation error safe to surface to the client."""


def _friendly(raw: str) -> str:
    # Soroban surfaces contract errors like "Error(Contract, #4)"; match the code
    # exactly (word boundary) so "#1" doesn't also match "#10".
    for code, msg in CONTRACT_ERRORS.items():
        if re.search(rf"#{code}\b", raw):
            return msg
    return raw

# Time we allow a built transaction to remain valid for signing + submission.
TX_TIMEOUT = 300
BASE_FEE = 1_000_000  # generous fee ceiling; Soroban resource fees added on prepare


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def id_hash(philsys_id: str) -> str:
    """Deterministic sha256 of a normalized PhilSys id, as hex (the on-chain key)."""
    return hashlib.sha256(philsys_id.strip().encode("utf-8")).hexdigest()


def _id_hash_scval(id_hash_hex: str):
    return scval.to_bytes(bytes.fromhex(id_hash_hex))


def _build_unsigned(source: str, fn_name: str, params: list) -> str:
    """Build + simulate (prepare) an invoke tx; return base64 XDR ready to sign."""
    source_account = server.load_account(source)
    tx = (
        TransactionBuilder(
            source_account,
            network_passphrase=config.NETWORK_PASSPHRASE,
            base_fee=BASE_FEE,
        )
        .append_invoke_contract_function_op(
            contract_id=config.CONTRACT_ID,
            function_name=fn_name,
            parameters=params,
        )
        .set_timeout(TX_TIMEOUT)
        .build()
    )
    # prepare_transaction simulates against RPC and fills in footprint + resource fee.
    # A failing simulation (e.g. AlreadyPaid) raises here — surface it cleanly.
    try:
        prepared = server.prepare_transaction(tx)
    except PrepareTransactionException as e:
        raise ChainError(_friendly(str(e.simulate_transaction_response))) from e
    return prepared.to_xdr()


def _simulate_read(contract_id: str, fn_name: str, params: list):
    """Simulate a view call (no submission) and return the decoded ScVal."""
    # A local, sequence-0 account is fine: simulation does not consume sequence.
    source_account = Account(config.READER_PUBKEY, 0)
    tx = (
        TransactionBuilder(
            source_account,
            network_passphrase=config.NETWORK_PASSPHRASE,
            base_fee=BASE_FEE,
        )
        .append_invoke_contract_function_op(
            contract_id=contract_id,
            function_name=fn_name,
            parameters=params,
        )
        .set_timeout(TX_TIMEOUT)
        .build()
    )
    sim = server.simulate_transaction(tx)
    if sim.error or not sim.results:
        raise RuntimeError(f"simulation failed for {fn_name}: {sim.error}")
    return stellar_xdr.SCVal.from_xdr(sim.results[0].xdr)


# --------------------------------------------------------------------------- #
# transaction builders (return unsigned XDR)
# --------------------------------------------------------------------------- #
def build_init(source: str, token: str, grant_amount: int) -> str:
    return _build_unsigned(
        source,
        "init",
        [scval.to_address(source), scval.to_address(token), scval.to_int128(grant_amount)],
    )


def build_fund(source: str, amount: int) -> str:
    return _build_unsigned(
        source, "fund_program", [scval.to_address(source), scval.to_int128(amount)]
    )


def build_register(source: str, id_hash_hex: str, wallet: str) -> str:
    return _build_unsigned(
        source,
        "register_beneficiary",
        [_id_hash_scval(id_hash_hex), scval.to_address(wallet)],
    )


def build_disburse(source: str, id_hash_hex: str, cycle: int) -> str:
    return _build_unsigned(
        source, "disburse", [_id_hash_scval(id_hash_hex), scval.to_uint32(cycle)]
    )


# --------------------------------------------------------------------------- #
# submission
# --------------------------------------------------------------------------- #
def submit(signed_xdr: str) -> tuple[str, str]:
    """Submit a signed tx, poll to completion, return (status, tx_hash)."""
    te = TransactionEnvelope.from_xdr(signed_xdr, config.NETWORK_PASSPHRASE)
    send = server.send_transaction(te)
    tx_hash = send.hash
    if str(send.status) == "ERROR":
        raise RuntimeError(f"send failed: {send.error_result_xdr}")

    # Poll until the ledger has the result.
    for _ in range(30):
        get = server.get_transaction(tx_hash)
        if get.status != GetTransactionStatus.NOT_FOUND:
            if get.status == GetTransactionStatus.FAILED:
                raise RuntimeError(f"tx failed on-chain: {get.result_xdr}")
            return ("SUCCESS", tx_hash)
        time.sleep(1)
    return ("PENDING", tx_hash)


# --------------------------------------------------------------------------- #
# view reads
# --------------------------------------------------------------------------- #
def read_is_paid(id_hash_hex: str, cycle: int) -> bool:
    val = _simulate_read(
        config.CONTRACT_ID, "is_paid", [_id_hash_scval(id_hash_hex), scval.to_uint32(cycle)]
    )
    return scval.from_bool(val)


def read_grant_amount() -> int:
    val = _simulate_read(config.CONTRACT_ID, "get_grant_amount", [])
    return scval.from_int128(val)


def read_balance(wallet: str) -> int:
    """Token balance of a wallet (the program's payment token)."""
    val = _simulate_read(config.TOKEN_ID, "balance", [scval.to_address(wallet)])
    return scval.from_int128(val)
