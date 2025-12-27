# Input Proofs

> Input proofs prevent **forwarding/substitution** attacks when importing encrypted inputs on-chain by binding imported
> ciphertext handles to a specific `(contractAddress, senderAddress, chainId)` context.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example input-proofs
```

Then run it:

```bash
npm run create-example input-proofs ./output/input-proofs
cd ./output/input-proofs
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Why do input proofs exist?**

Without input proofs, a malicious user could submit someone else's encrypted input in their own transaction, or reuse
ciphertexts intended for a different contract. Input proofs bind each encrypted value to a specific
`(contractAddress, senderAddress)` pair. {% endhint %}

## What is an input proof?

When a user encrypts values for a contract, the client generates:

1. **Ciphertext handles**: One or more 32-byte values representing encrypted data
2. **Input proof**: A **coprocessor-signed** proof blob that binds the ciphertext handles to an intended context

On-chain, `FHE.fromExternal(handle, proof)` verifies this binding and reverts if:

- `msg.sender` does not match the proof's sender binding
- `address(this)` does not match the proof's contract binding
- The proof does not cover all handles provided to the contract

### What it is (and isn't)

- **Not a ZK proof**: it is not a general-purpose zero-knowledge proof.
- **Not a user signature**: the proof is **not signed by Alice/Bob**. It is a **bundle of EIP-712 typed-data
  signatures** produced by the FHEVM coprocessor signers (threshold), attesting to:
  - `ctHandles` (the list of ciphertext handles),
  - `userAddress` (the intended sender),
  - `contractAddress` (the intended contract),
  - `contractChainId` (the intended chain),
  - and optional `extraData`.
- **Not anti-replay by itself**: the protocol-level proof binds _context_, but does not guarantee “one-time use” within
  the same `(contract, sender, chain)` tuple. If your application needs one-time semantics, add application-layer replay
  protection (e.g., nonces / commits / idempotent handlers).

## Application-layer replay protection (copy-paste pattern)

If your app assumes that an encrypted input can only be processed once, enforce that invariant explicitly. A simple,
reliable approach is to mark ciphertext handles (or proof hashes) as “consumed”:

```solidity
error CiphertextAlreadyUsed(bytes32 handle);

mapping(bytes32 => bool) private _used;

function deposit(externalEuint32 input, bytes calldata inputProof) external {
  bytes32 key = keccak256(abi.encodePacked(msg.sender, externalEuint32.unwrap(input)));
  if (_used[key]) revert CiphertextAlreadyUsed(externalEuint32.unwrap(input));
  _used[key] = true;

  euint32 value = FHE.fromExternal(input, inputProof);
  // ... process once ...
}
```

This is intentionally application-layer: the input proof binds `(contract, sender, chain)`, but it is not a protocol
nonce.

## Threat model (why it matters)

Without input proofs, a contract could accept arbitrary `bytes32` values as "ciphertext handles", which enables:

| Attack Type            | Description                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------- |
| **Forwarding attacks** | Reuse someone else's encrypted input in your own transaction                        |
| **Context confusion**  | Submit a ciphertext intended for Contract A (or chain X) to Contract B (or chain Y) |
| **Batching ambiguity** | If handle order is mixed up, the contract may interpret values incorrectly          |

## Code walkthrough

{% tabs %} {% tab title="ProofVerifier.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ProofVerifier
/// @notice Demonstrates why Input Proofs are mandatory when importing
///         external ciphertexts with FHE.fromExternal.
contract ProofVerifier is ZamaEthereumConfig {
  error MissingInputProof();

  mapping(address account => euint32 sum) private _lastSumOf;

  /// @notice Returns the last encrypted sum computed for the caller.
  function getMyLastSum() external view returns (euint32) {
    return _lastSumOf[msg.sender];
  }

  /// @notice Verifies two external ciphertexts using the provided input proof,
  ///         adds them, and stores the encrypted sum.
  function verifyAddition(externalEuint32 a, externalEuint32 b, bytes calldata inputProof) external {
    if (inputProof.length == 0) revert MissingInputProof();

    // Import ciphertexts with proof verification
    euint32 aa = FHE.fromExternal(a, inputProof);
    euint32 bb = FHE.fromExternal(b, inputProof);

    // Perform homomorphic addition
    euint32 sum = FHE.add(aa, bb);

    // Persist permissions: contract keeps it, caller can decrypt
    FHE.allowThis(sum);
    FHE.allow(sum, msg.sender);

    _lastSumOf[msg.sender] = sum;
  }
}
```

{% endtab %}

{% tab title="Client-side (TypeScript)" %}

```typescript
// Create encrypted input bound to (contract, sender)
const encryptedInput = await fhevm
  .createEncryptedInput(contractAddress, caller.address)
  .add32(a) // First encrypted value
  .add32(b) // Second encrypted value
  .encrypt();

// Submit to contract
await contract.verifyAddition(
  encryptedInput.handles[0], // a handle
  encryptedInput.handles[1], // b handle
  encryptedInput.inputProof, // Proof covering both handles
);
```

{% endtab %} {% endtabs %}

### Step-by-step explanation

1. **Client encrypts values**: `createEncryptedInput(contract, user)` produces `handles[]` + `inputProof`
2. **User submits transaction**: The handles and proof are sent to the contract
3. **Contract verifies**: `FHE.fromExternal(handle, proof)` checks that:
   - The proof covers this handle
   - The proof was created for `address(this)`
   - The proof was created for `msg.sender`
4. **FHE operation**: After verification, the imported `euint32` can be used in FHE operations
5. **Permission management**: `FHE.allowThis()` + `FHE.allow()` enable storage and user decryption

{% hint style="warning" %}
**Batching ciphertexts**

When encrypting multiple values, all handles must be covered by the same proof and consumed in the same order they were
added. If you reorder handles between encryption and on-chain consumption, you will compute on the wrong encrypted
values! {% endhint %}

## Common failure modes

{% hint style="danger" %}
**Wrong sender**

If Alice creates the encrypted input but Bob sends the transaction, `FHE.fromExternal` reverts.

```solidity
// Alice encrypts for (contract, alice)
const enc = await fhevm.createEncryptedInput(contract, alice).add32(42).encrypt();

// Bob tries to use Alice's proof — REVERTS!
await contract.connect(bob).foo(enc.handles[0], enc.inputProof);
```

{% endhint %}

{% hint style="danger" %}
**Wrong contract**

If the proof was created for Contract A but submitted to Contract B, `FHE.fromExternal` reverts.

```solidity
// Encrypt for contractA
const enc = await fhevm.createEncryptedInput(contractA, alice).add32(42).encrypt();

// Submit to contractB — REVERTS!
await contractB.connect(alice).foo(enc.handles[0], enc.inputProof);
```

{% endhint %}

{% hint style="danger" %}
**Missing handles**

If the proof does not cover all ciphertext handles passed to the contract, the call reverts.

```solidity
// Create two separate proofs
const encA = await fhevm.createEncryptedInput(contract, alice).add32(7).encrypt();
const encB = await fhevm.createEncryptedInput(contract, alice).add32(8).encrypt();

// Use encA's proof for both handles — REVERTS!
// encA.inputProof doesn't cover encB.handles[0]
await contract.verifyAddition(encA.handles[0], encB.handles[0], encA.inputProof);
```

{% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags InputProofs

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:verify-addition --a 10 --b 32
npx hardhat --network localhost task:decrypt-last-sum
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags InputProofs

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:verify-addition --a 10 --b 32
npx hardhat --network sepolia task:decrypt-last-sum
```

{% endtab %} {% endtabs %}

## Available Tasks

| Task                    | Parameters                  | Description                                        |
| ----------------------- | --------------------------- | -------------------------------------------------- |
| `task:address`          | —                           | Print deployed `ProofVerifier` address             |
| `task:verify-addition`  | `--a <uint32> --b <uint32>` | Encrypt two values and call `verifyAddition(a, b)` |
| `task:decrypt-last-sum` | —                           | User-decrypt the last encrypted sum for the caller |

## Related pages

- [Encrypt Single Value](encrypt-single-value.md) — Minimal example for importing one encrypted value
- [Encrypt Multiple Values](encrypt-multiple-values.md) — Batching multiple encrypted inputs
- [Input Proof Mistakes](../../anti-patterns/input-proof-mistakes.md) — Common anti-patterns to avoid
- [Zama FHEVM Docs](https://docs.zama.ai/protocol) — Official reference documentation
