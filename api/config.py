"""Runtime configuration for the Ronda backend.

All chain-specific values come from the environment (see .env.example) so the same
code runs against testnet today and mainnet later without edits.
"""
import os
from dotenv import load_dotenv
from stellar_sdk import Network

load_dotenv()

# --- Stellar network ---
RPC_URL: str = os.getenv("RPC_URL", "https://soroban-testnet.stellar.org")
NETWORK_PASSPHRASE: str = os.getenv(
    "NETWORK_PASSPHRASE", Network.TESTNET_NETWORK_PASSPHRASE
)
NETWORK_NAME: str = os.getenv("NETWORK_NAME", "testnet")

# --- Ronda program ---
# Filled in after `stellar contract deploy` (see api/.env). Empty until then.
CONTRACT_ID: str = os.getenv("CONTRACT_ID", "")
# Token (USDC test SAC, or native XLM SAC) the program pays grants in.
TOKEN_ID: str = os.getenv("TOKEN_ID", "")
# Fixed grant size in the token's stroops (7 decimals). 1_400_0000000 = 1,400.00.
GRANT_AMOUNT: int = int(os.getenv("GRANT_AMOUNT", "14000000000"))

# A funded public key used only as the *source* for read-only simulations.
# Reads never submit, so this account does not even need to exist on-chain.
READER_PUBKEY: str = os.getenv(
    "READER_PUBKEY", "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
)

# --- App ---
WEB_ORIGIN: str = os.getenv("WEB_ORIGIN", "http://localhost:3000")
DB_URL: str = os.getenv("DB_URL", "sqlite:///./ronda.db")
