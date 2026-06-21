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
    /// fixed grant size. Returns an error on re-init so config can't be silently changed.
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

#[cfg(test)]
mod test;
