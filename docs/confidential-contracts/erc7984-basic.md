# ERC7984 Basic

> Your first confidential token: a minimal ERC7984-style fungible token with encrypted balances, transfers, and operator
> delegation.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example erc7984-basic
```

Then run it:

```bash
npm run create-example erc7984-basic ./output/erc7984-basic
cd ./output/erc7984-basic
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** Confidential balances, encrypted transfers, input proofs, operator
delegation
{% endhint %}

## Why ERC7984?

Traditional ERC20 tokens expose balances and transfer amounts to everyone. Any observer can see exactly how much you
hold and track every transaction. ERC7984-style tokens solve this by keeping balances **encrypted on-chain**.

Instead of storing a `uint256` balance, an ERC7984 token stores an encrypted handle (`euint64`). This handle points to a
ciphertext in the FHEVM backend. Only authorized parties can decrypt it.

## ERC20 vs ERC7984: A Comparison

| Feature         | ERC20                 | ERC7984                             |
| --------------- | --------------------- | ----------------------------------- |
| Balance type    | `uint256` (plaintext) | `euint64` (encrypted handle)        |
| Transfer amount | Public                | Encrypted                           |
| Reading balance | Direct `balanceOf()`  | Returns handle; requires decryption |
| Arithmetic      | Native Solidity math  | FHE homomorphic operations          |
| Privacy         | None                  | Balances and amounts hidden         |

## Contracts

{% code title="src/erc7984-basic/contracts/ExampleERC7984Token.sol" lineNumbers="true" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, externalEuint64, euint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

import { ERC7984 } from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title ExampleERC7984Token
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984, ZamaEthereumConfig {
  error NotOwner();
  address private _owner;

  constructor(
    string memory name_,
    string memory symbol_,
    string memory contractURI_
  ) ERC7984(name_, symbol_, contractURI_) {
    _owner = msg.sender;
  }

  /// @notice Mints confidential tokens to `to`.
  function mint(
    address to,
    externalEuint64 encryptedAmount,
    bytes calldata inputProof
  ) external returns (euint64 mintedAmount) {
    if (msg.sender != _owner) revert NotOwner();
    euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
    return _mint(to, amount);
  }
}
```

{% endcode %}

The contract is intentionally minimal:

- **Line 11-12**: Inherits from OpenZeppelin's `ERC7984` and Zama's `ZamaEthereumConfig`
- **Line 25-31**: The `mint` function takes an encrypted amount and its proof, converts it using `FHE.fromExternal()`,
  then mints

## How It Works

### 1. Minting Tokens

When you mint tokens, you don't send a plaintext amount. Instead:

1. **Client-side encryption**: You encrypt the amount using the FHEVM client library
2. **Proof generation**: The library generates an input proof binding the ciphertext to your address and the contract
3. **On-chain verification**: `FHE.fromExternal()` verifies the proof and converts the external handle to an internal
   one

```solidity
// The mint function receives an already-encrypted amount
euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
return _mint(to, amount);
```

{% hint style="warning" %}
**Input Proof Binding**

The input proof is bound to `(contractAddress, userAddress)`. If Alice creates an encrypted input but Bob tries to send
the transaction, `FHE.fromExternal()` will revert.
{% endhint %}

### 2. Reading Balances

`confidentialBalanceOf()` returns an encrypted handle, not a plaintext value:

```solidity
// Returns euint64 (a bytes32 handle), not a uint256
euint64 balance = token.confidentialBalanceOf(account);
```

To see the actual balance, you must **decrypt** it:

- **User decryption**: The account holder can decrypt their own balance using their private key
- **Public decryption**: If the ciphertext was opted into public decryption, anyone with the proof can verify it

### 3. Transferring Tokens

Transfers work similarly to minting—the amount is encrypted:

```solidity
// Transfer using an encrypted amount
token.confidentialTransfer(recipient, encryptedAmount, inputProof);
```

The ERC7984 implementation handles the encrypted arithmetic internally using FHE operations.

### 4. Operator Delegation

ERC7984 supports a time-bounded operator pattern for delegating transfer rights:

```solidity
// Allow operator to transfer on your behalf until timestamp
token.setOperator(operatorAddress, expirationTimestamp);
```

This is useful for DEXes, vaults, or any contract that needs to move tokens on behalf of users.

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags ERC7984Basic

# Interact
npx hardhat --network localhost erc7984:address
npx hardhat --network localhost erc7984:mint --to 0x... --amount 1000
npx hardhat --network localhost erc7984:balance --account 0x...
npx hardhat --network localhost erc7984:transfer --to 0x... --amount 100
npx hardhat --network localhost erc7984:set-operator --operator 0x... --until 1893456000
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags ERC7984Basic

# Interact
npx hardhat --network sepolia erc7984:address
npx hardhat --network sepolia erc7984:mint --to 0x... --amount 1000
npx hardhat --network sepolia erc7984:balance --account 0x...
npx hardhat --network sepolia erc7984:transfer --to 0x... --amount 100
npx hardhat --network sepolia erc7984:set-operator --operator 0x... --until 1893456000
```

{% endtab %} {% endtabs %}

## Available Tasks

| Task                   | Parameters              | Description                            |
| ---------------------- | ----------------------- | -------------------------------------- |
| `erc7984:address`      | `--token` (optional)    | Print the deployed token address       |
| `erc7984:mint`         | `--to`, `--amount`      | Mint confidential tokens               |
| `erc7984:balance`      | `--account` (optional)  | Query and decrypt confidential balance |
| `erc7984:transfer`     | `--to`, `--amount`      | Transfer confidential tokens           |
| `erc7984:set-operator` | `--operator`, `--until` | Set operator with expiration timestamp |

## Common Pitfalls

{% hint style="danger" %}
**Forgetting Input Proofs**

All encrypted inputs must include a valid proof. Calling `FHE.fromExternal()` without a valid proof will revert.
{% endhint %}

{% hint style="warning" %}
**Silent Transfer Failures**

Some ERC7984 implementations may transfer 0 on insufficient balance instead of reverting. This is a design choice to
prevent balance leakage—a revert would reveal that the sender doesn't have enough funds. Always verify the behavior you
rely on.
{% endhint %}

{% hint style="warning" %}
**Decryption Key Mismatch**

User decryption only works if you hold the private key for the account. You cannot decrypt someone else's balance.
{% endhint %}

## Key Takeaways

1. **ERC7984 keeps balances private**: Instead of public `uint256` values, balances are encrypted handles
2. **Input proofs are mandatory**: Every encrypted input needs a proof bound to `(contract, sender)`
3. **Decryption is a separate step**: Reading a balance returns a handle; you must decrypt it to see the value
4. **Operators enable delegation**: Time-bounded operator approvals allow contracts to transfer on behalf of users

---

**Next:** [ERC7984 Wrapper](erc7984-wrapper.md) — Learn how to bridge between public ERC20 and confidential ERC7984
