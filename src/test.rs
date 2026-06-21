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
