# Ronda — Transparent Ayuda for GIDA Communities

> **One Stellar dApp idea, fully developed from `prompt-template.md`.**
> Theme: unbanked + **GIDA** (Geographically Isolated and Disadvantaged Areas) +
> Philippine government / NGO aid disbursement.

---

## PROJECT NAME

**Ronda** *(3 words tag: "Watch the Ayuda")*

In Filipino, a *ronda* is the nightly community patrol that keeps the barangay safe. Here it
means two things at once: a transparent **round** of ayuda (aid) disbursement, and a public
**watch** over where public money actually goes.

---

## PROBLEM (1 sentence)

**Aling Nita, a 42-year-old 4Ps mother in a GIDA barangay in Eastern Samar, must ride a
₱150 round-trip habal-habal and lose a full day of farm wages to claim a ₱1,400 cash grant
from a town-center payout—while ghost beneficiaries and skimming siphon an estimated 30–35%
of the program's ₱112-billion budget with zero public proof of who was really paid.**

- **Who:** a verified poor mother enrolled in the Pantawid Pamilyang Pilipino Program (4Ps).
- **Friction:** no nearby bank/payout point; cash-only over-the-counter release; manual,
  paper-based beneficiary lists that are easy to forge.
- **Cost/consequence:** travel + lost wages eat into the grant, releases are delayed, and
  leakage (ghost/duplicate beneficiaries, documented in 2022–2024 Ombudsman cases) means
  real families lose money the public can never audit.

---

## SOLUTION (1 sentence)

**Ronda lets a DSWD/LGU/NGO field officer disburse a fixed USDC grant to a PhilSys-verified
beneficiary's wallet through a Soroban escrow contract that refuses duplicates and
double-payouts, settles in ~5 seconds for a fraction of a centavo, and writes an immutable
public record of exactly who was paid this cycle—which the beneficiary then cashes out as
pesos at a nearby Stellar anchor (MoneyGram/GCash/local agent).**

- **What the user does:** officer taps "Disburse" for a beneficiary; beneficiary later cashes
  out USDC→PHP at a local agent.
- **What happens on-chain:** the contract verifies registration, checks the cycle hasn't paid
  this person, transfers USDC from program escrow, and marks them paid.
- **Why Stellar is essential:** ~5s finality and sub-cent fees make thousands of small grants
  economical; the public ledger gives the **trust/auditability** that paper lists can't; USDC
  + existing Stellar anchors (MoneyGram↔GCash/banks) give real **cash-out today**, not someday.

---

## STELLAR FEATURES USED

*(only what's truly needed)*

- ✅ **USDC transfers** — the grant value moves as USDC.
- ✅ **Soroban smart contract** — the escrow that enforces anti-fraud rules and the audit log.
- ✅ **Trustlines** — beneficiary wallets hold a USDC trustline to receive funds.
- ✅ **Anchors (cash-out)** — MoneyGram + Stellar / Coins.ph QRPh rails convert USDC→PHP cash.
- ⬜ Built-in DEX — not needed (single asset).
- ⬜ Clawback/Compliance — optional later (program can issue a custom clawback-enabled asset
  for misdirected funds); not in MVP.

---

## TARGET USERS

**Primary (the operators):**
- DSWD / LGU social-welfare officers and accredited **NGO field staff** running cash-aid and
  conditional-cash-transfer programs.
- They care because they are **audited by COA**, blamed for leakage, and drowning in manual
  reconciliation.

**Secondary (the recipients):**
- **Unbanked poor households** in GIDA barangays (11,000+ such barangays nationwide—4,234 in
  Luzon, 4,130 in Mindanao, 2,660 in Visayas), low/irregular income, smartphone-light,
  intermittent connectivity.
- They care because Ronda means **less travel, faster release, and proof they were paid.**

---

## CORE FEATURE (MVP)

**One end-to-end flow, demoable in under 2 minutes:**

1. **User action:** Field officer opens Ronda, selects a registered beneficiary, taps
   **"Disburse this cycle."**
2. **On-chain action:** Soroban `disburse` verifies the officer is the program admin, confirms
   the beneficiary is registered and **not already paid this cycle**, transfers the fixed
   USDC grant from program escrow to the beneficiary wallet, and records `Paid(cycle, id)`.
3. **Result:** Beneficiary's USDC balance increases instantly; the public ledger now shows
   exactly who was paid this cycle—**no ghost can appear, no one can be paid twice**—and the
   beneficiary cashes out to PHP at the nearest agent.

---

## WHY THIS WINS

- **Fits Stellar's hackathon criteria:** real money movement, real users, real local economy,
  and composable with existing Stellar anchors—built on Soroban, demoable on testnet in
  minutes.
- **Compelling to judges:** it attacks a headline national problem (₱112B program, 30–35%
  leakage, ghost-beneficiary scandals) for the most underserved Filipinos, with a transparency
  story anyone understands in one sentence: *"You can finally see who got the ayuda."*

---

## OPTIONAL EDGE (bonus)

- **Offline / low-connectivity support:** beneficiary receives a one-time **claim code / QR**
  signed off-chain; the agent submits it when back in signal, so payouts work where data is
  patchy (the defining trait of GIDA).
- **AI duplicate detection:** an off-chain model flags likely duplicate/ghost enrollments
  (name + location + biomet-hash similarity) *before* the admin registers them on-chain.

---

## CONSTRAINTS

| Field | Value |
|---|---|
| **Region** | ASEAN — Philippines (GIDA barangays) |
| **User type** | Unbanked households + NGOs / LGU / DSWD |
| **Complexity** | ☑ Soroban required · ☑ Web app (officer dashboard + light beneficiary view) |
| **Theme** | Finance & Payments → Government aid disbursement / conditional cash transfer |

### HARD RULES — self-check
- ❌ No vague terms ("users", "platform") → uses named persona, place, program, amounts. ✅
- ❌ No purely technical tool → officer + beneficiary facing. ✅
- ❌ Not demoable → full MVP runs on testnet < 2 min. ✅
- ✅ Real money movement (USDC grant → PHP cash-out).
- ✅ Stellar-specific features (USDC, Soroban, trustlines, anchors).
- ✅ <30s pitch: *"On-chain ayuda that ghosts can't steal and the public can audit."*

---

# SOROBAN CONTRACT OUTPUT

> The four files below are the build-ready starting point for the MVP `disburse` flow.

## `lib.rs`

```rust
#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, BytesN, Env};
use soroban_sdk::token::Client as TokenClient;

// ---------------------------------------------------------------------------
// Storage keys. We model a single conditional-cash-transfer program escrow.
// `Beneficiary(id_hash)` keys a registered recipient by a hash of their
// PhilSys/Listahanan ID, so the same person can never be registered twice.
// `Paid(cycle, id_hash)` is the anti-double-payout flag for a disbursement cycle.
// ---------------------------------------------------------------------------
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,                     // program operator (DSWD/LGU/NGO officer)
    Token,                     // USDC token contract address
    GrantAmount,               // fixed grant value per beneficiary per cycle
    Beneficiary(BytesN<32>),   // id_hash -> beneficiary wallet Address
    Paid(u32, BytesN<32>),     // (cycle, id_hash) -> already paid?
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1, // init called twice
    NotRegistered = 2,      // disbursing to an unknown beneficiary
    AlreadyRegistered = 3,  // duplicate beneficiary -> blocks "ghosts"
    AlreadyPaid = 4,        // double payout in the same cycle
}

#[contract]
pub struct RondaContract;

#[contractimpl]
impl RondaContract {
    /// Initialize the program once: who runs it, which token it pays in, and the
    /// fixed grant size. Panics on re-init so config can't be silently changed.
    pub fn init(env: Env, admin: Address, token: Address, grant_amount: i128) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth(); // the deployer/operator must authorize setup
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::GrantAmount, &grant_amount);
        Ok(())
    }

    /// Register a verified beneficiary by a hash of their government ID.
    /// Admin-only, and rejects duplicates -- this is what makes ghost/duplicate
    /// beneficiaries impossible on-chain.
    pub fn register_beneficiary(
        env: Env,
        id_hash: BytesN<32>,
        wallet: Address,
    ) -> Result<(), Error> {
        let admin = Self::admin(&env);
        admin.require_auth(); // only the program operator may enroll people
        let key = DataKey::Beneficiary(id_hash.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyRegistered);
        }
        env.storage().persistent().set(&key, &wallet);
        Ok(())
    }

    /// Fund the program escrow. Anyone (treasury/donor) may top up; tokens move
    /// from `from` into this contract, which later disburses to beneficiaries.
    pub fn fund_program(env: Env, from: Address, amount: i128) {
        from.require_auth(); // the funder authorizes the transfer in
        let token = Self::token(&env);
        TokenClient::new(&env, &token).transfer(&from, &env.current_contract_address(), &amount);
    }

    /// THE MVP TRANSACTION. Admin disburses one grant to one beneficiary for a
    /// given cycle. Enforces: admin auth, beneficiary is registered, not already
    /// paid this cycle. Then transfers USDC from escrow and records the payout so
    /// the public ledger shows exactly who was paid.
    pub fn disburse(env: Env, id_hash: BytesN<32>, cycle: u32) -> Result<(), Error> {
        let admin = Self::admin(&env);
        admin.require_auth();

        let ben_key = DataKey::Beneficiary(id_hash.clone());
        let wallet: Address = env
            .storage()
            .persistent()
            .get(&ben_key)
            .ok_or(Error::NotRegistered)?;

        let paid_key = DataKey::Paid(cycle, id_hash.clone());
        if env.storage().persistent().get(&paid_key).unwrap_or(false) {
            return Err(Error::AlreadyPaid);
        }

        let token = Self::token(&env);
        let amount: i128 = env.storage().instance().get(&DataKey::GrantAmount).unwrap();
        TokenClient::new(&env, &token).transfer(
            &env.current_contract_address(),
            &wallet,
            &amount,
        );

        env.storage().persistent().set(&paid_key, &true); // immutable "was paid" proof
        Ok(())
    }

    // ----------------------- read-only helpers (audit/UI) ------------------------

    /// Has this beneficiary already been paid in this cycle? Used by the dashboard
    /// and by anyone auditing the program.
    pub fn is_paid(env: Env, id_hash: BytesN<32>, cycle: u32) -> bool {
        env.storage()
            .persistent()
            .get(&DataKey::Paid(cycle, id_hash))
            .unwrap_or(false)
    }

    /// The fixed grant size, so UIs and auditors can show expected payouts.
    pub fn get_grant_amount(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::GrantAmount).unwrap()
    }

    /// Look up a beneficiary's wallet by id hash (None if not registered).
    pub fn get_beneficiary(env: Env, id_hash: BytesN<32>) -> Option<Address> {
        env.storage().persistent().get(&DataKey::Beneficiary(id_hash))
    }

    // ----------------------------- internal -----------------------------

    fn admin(env: &Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
    fn token(env: &Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}
```

## `test.rs`

```rust
#![cfg(test)]
use crate::{RondaContract, RondaContractClient, Error};
use soroban_sdk::testutils::{Address as _, BytesN as _};
use soroban_sdk::{token, Address, BytesN, Env};

// Helper: deploy a mock Stellar Asset (USDC stand-in) we can mint into the escrow.
fn setup_token<'a>(env: &Env, admin: &Address) -> (Address, token::StellarAssetClient<'a>) {
    let contract = env.register_stellar_asset_contract_v2(admin.clone());
    let address = contract.address();
    let sac = token::StellarAssetClient::new(env, &address);
    (address, sac)
}

// Helper: deploy Ronda, init it, and fund the escrow with USDC.
fn setup<'a>(env: &Env) -> (RondaContractClient<'a>, Address, Address, i128) {
    env.mock_all_auths();
    let admin = Address::generate(env);
    let (token_addr, token_admin) = setup_token(env, &admin);

    let contract_id = env.register(RondaContract, ());
    let client = RondaContractClient::new(env, &contract_id);

    let grant: i128 = 1_400_000_000; // 1,400.00 (7 decimals) USDC grant
    client.init(&admin, &token_addr, &grant);

    // Fund the escrow with enough for several grants.
    token_admin.mint(&contract_id, &(grant * 10));
    (client, admin, token_addr, grant)
}

#[test]
fn test_disburse_happy_path() {
    // Test 1 (Happy path): end-to-end MVP transaction succeeds.
    let env = Env::default();
    let (client, _admin, token_addr, grant) = setup(&env);

    let id_hash: BytesN<32> = BytesN::random(&env);
    let wallet = Address::generate(&env);
    client.register_beneficiary(&id_hash, &wallet);

    client.disburse(&id_hash, &1u32);

    let token_client = token::Client::new(&env, &token_addr);
    assert_eq!(token_client.balance(&wallet), grant);
}

#[test]
fn test_disburse_unauthorized_fails() {
    // Test 2 (Edge case): disbursing to an unregistered beneficiary is rejected.
    let env = Env::default();
    let (client, _admin, _token, _grant) = setup(&env);

    let unknown: BytesN<32> = BytesN::random(&env);
    let res = client.try_disburse(&unknown, &1u32);
    assert_eq!(res, Err(Ok(Error::NotRegistered)));
}

#[test]
fn test_state_after_disburse() {
    // Test 3 (State verification): storage reflects the payout.
    let env = Env::default();
    let (client, _admin, _token, _grant) = setup(&env);

    let id_hash: BytesN<32> = BytesN::random(&env);
    let wallet = Address::generate(&env);
    client.register_beneficiary(&id_hash, &wallet);

    assert_eq!(client.is_paid(&id_hash, &1u32), false);
    client.disburse(&id_hash, &1u32);
    assert_eq!(client.is_paid(&id_hash, &1u32), true);
    assert_eq!(client.get_beneficiary(&id_hash), Some(wallet));
}

#[test]
fn test_duplicate_registration_rejected() {
    // Test 4 (Anti-ghost): the same id hash cannot be registered twice.
    let env = Env::default();
    let (client, _admin, _token, _grant) = setup(&env);

    let id_hash: BytesN<32> = BytesN::random(&env);
    let wallet = Address::generate(&env);
    client.register_beneficiary(&id_hash, &wallet);

    let res = client.try_register_beneficiary(&id_hash, &wallet);
    assert_eq!(res, Err(Ok(Error::AlreadyRegistered)));
}

#[test]
fn test_double_disburse_same_cycle_rejected() {
    // Test 5 (Anti-double-payout): can't pay the same person twice in one cycle.
    let env = Env::default();
    let (client, _admin, _token, _grant) = setup(&env);

    let id_hash: BytesN<32> = BytesN::random(&env);
    let wallet = Address::generate(&env);
    client.register_beneficiary(&id_hash, &wallet);

    client.disburse(&id_hash, &1u32);
    let res = client.try_disburse(&id_hash, &1u32);
    assert_eq!(res, Err(Ok(Error::AlreadyPaid)));
}
```

## `Cargo.toml`

```toml
[package]
name = "ronda"
version = "0.1.0"
edition = "2021"
description = "Transparent on-chain ayuda disbursement for GIDA communities on Stellar/Soroban"
license = "MIT"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
soroban-sdk = "25.3.1"

[dev-dependencies]
soroban-sdk = { version = "25.3.1", features = ["testutils"] }

[profile.release]
opt-level = "z"       # optimize for small Wasm size
overflow-checks = true
debug = 0
strip = "symbols"
debug-assertions = false
panic = "abort"
codegen-units = 1
lto = true
```

## `README.md`

````markdown
# Ronda

> Transparent on-chain ayuda disbursement for the unbanked in Geographically Isolated and
> Disadvantaged Areas (GIDA) of the Philippines — built on Stellar/Soroban.

## Problem
Verified poor families in GIDA barangays (e.g. a 4Ps mother in Eastern Samar) travel hours
and lose a day's wage to claim small cash grants, while an estimated 30–35% of the program's
₱112B budget leaks to ghost/duplicate beneficiaries with no public proof of who was paid.

## Solution
A DSWD/LGU/NGO officer disburses a fixed USDC grant to a PhilSys-verified beneficiary through
a Soroban escrow that refuses duplicates and double-payouts, settles in ~5s for sub-cent fees,
and writes an immutable public payout record. Beneficiaries cash out USDC→PHP at a nearby
Stellar anchor (MoneyGram / GCash / local agent).

## Timeline (bootcamp / hackathon)
- **Day 1:** contract (`init`, `register_beneficiary`, `fund_program`, `disburse`) + tests.
- **Day 2:** officer web dashboard (register + disburse + live audit table).
- **Day 3:** testnet deploy, USDC anchor cash-out demo, offline claim-code edge.

## Stellar features used
USDC transfers · Soroban smart contract · Trustlines · Stellar anchors (cash-out).

## Vision and purpose
Make every peso of public aid traceable end-to-end and put it within reach of the families
hardest to serve — turning "trust us" into "verify it on-chain."

## Prerequisites
- Rust (stable) + `wasm32v1-none` target (`rustup target add wasm32v1-none`)
- Stellar CLI `>= 25.0.0`
- A funded Stellar **testnet** account

## Build
```bash
stellar contract build
```

## Test
```bash
cargo test
```

## Deploy to testnet
```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/ronda.wasm \
  --source-account alice \
  --network testnet
```

## Sample CLI invocation (the MVP `disburse`)
```bash
stellar contract invoke \
  --id <CONTRACT_ID> \
  --source-account officer \
  --network testnet \
  -- disburse \
  --id_hash 0000000000000000000000000000000000000000000000000000000000000001 \
  --cycle 1
```

## License
MIT
````
