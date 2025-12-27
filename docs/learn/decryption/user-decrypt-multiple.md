# User Decrypt (Multiple Values)

This example extends user decryption to multiple encrypted values of different types (`ebool`, `euint32`, `euint64`). It
demonstrates that **permissions are granted per-handle**, not globally.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example user-decrypt-multiple
```

Then run it:

```bash
npm run create-example user-decrypt-multiple ./output/user-decrypt-multiple
cd ./output/user-decrypt-multiple
npm install
npm run compile
npm run test
```

{% endhint %}

## Why multiple value decryption?

Real-world contracts often store multiple encrypted values. For example, a confidential token might track:

- `ebool` - Whether an account is frozen
- `euint32` - Account tier level
- `euint64` - Account balance

Each of these values has its own ciphertext handle, and **each handle needs its own permissions**. This example shows
how to correctly manage permissions for multiple handles.

## Permissions are per-handle

{% hint style="warning" %}
**Critical concept: Per-handle permissions**

In FHEVM, permissions are granted to specific ciphertext handles, not to "all encrypted data" or "all data in a
contract". If you have three encrypted values, you need to grant permissions to all three handles.
{% endhint %}

```
┌─────────────────────────────────────────────────────────────┐
│                Per-Handle Permission Model                  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  _encryptedBool   (ebool)   ──► needs allowThis + allow     │
│  _encryptedUint32 (euint32) ──► needs allowThis + allow     │
│  _encryptedUint64 (euint64) ──► needs allowThis + allow     │
│                                                             │
│  Each handle is independent - granting permission to one    │
│  does NOT grant permission to the others!                   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Code walkthrough

### Initializing multiple encrypted values

{% code title="contracts/UserDecryptMultipleValues.sol" lineNumbers="true" %}

```solidity
function initialize(bool a, uint32 b, uint64 c) external {
  // Create three encrypted values from clear inputs
  _encryptedBool = FHE.xor(FHE.asEbool(a), FHE.asEbool(false));
  _encryptedUint32 = FHE.add(FHE.asEuint32(b), FHE.asEuint32(1));
  _encryptedUint64 = FHE.add(FHE.asEuint64(c), FHE.asEuint64(1));

  // Grant contract permission on ALL handles
  FHE.allowThis(_encryptedBool);
  FHE.allowThis(_encryptedUint32);
  FHE.allowThis(_encryptedUint64);

  // Grant user permission on ALL handles
  FHE.allow(_encryptedBool, msg.sender);
  FHE.allow(_encryptedUint32, msg.sender);
  FHE.allow(_encryptedUint64, msg.sender);
}
```

{% endcode %}

**Key points:**

1. **Lines 3-5**: Each FHE operation produces a new handle
2. **Lines 8-10**: `allowThis` must be called for EACH handle
3. **Lines 13-15**: `allow` must be called for EACH handle

{% hint style="danger" %}
**Common mistake: Partial permissions**

If you forget to grant permissions for one handle, that specific value cannot be decrypted. For example, if you omit
`FHE.allow(_encryptedUint64, msg.sender)`, the user can decrypt the bool and uint32, but NOT the uint64.
{% endhint %}

### Reading handles vs. reading values

{% code title="contracts/UserDecryptMultipleValues.sol" lineNumbers="true" %}

```solidity
/// @notice Returns the stored ciphertext handle (not plaintext!)
function encryptedBool() public view returns (ebool) {
  return _encryptedBool;
}

function encryptedUint32() public view returns (euint32) {
  return _encryptedUint32;
}

function encryptedUint64() public view returns (euint64) {
  return _encryptedUint64;
}
```

{% endcode %}

{% hint style="info" %}
**Handles are NOT plaintext**

These getter functions return ciphertext handles (bytes32 values), not the actual plaintext values. Anyone can read the
handles, but only authorized users can decrypt them to reveal the plaintext.
{% endhint %}

## Different encrypted types

FHEVM supports multiple encrypted types:

| Type       | Solidity Equivalent | Use Case                  |
| ---------- | ------------------- | ------------------------- |
| `ebool`    | `bool`              | Flags, conditions         |
| `euint8`   | `uint8`             | Small counters, enums     |
| `euint16`  | `uint16`            | Medium values             |
| `euint32`  | `uint32`            | Standard values, balances |
| `euint64`  | `uint64`            | Large values, timestamps  |
| `eaddress` | `address`           | Encrypted addresses       |

Each type uses the same permission model - you need `allowThis` + `allow` for each handle, regardless of type.

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags UserDecryptMultipleValues

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:initialize --a true --b 123456 --c 78901234567
npx hardhat --network localhost task:encrypted
npx hardhat --network localhost task:decrypt
```

Expected output:

```
Clear bool  : true
Clear uint32: 123457      (123456 + 1)
Clear uint64: 78901234568 (78901234567 + 1)
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags UserDecryptMultipleValues

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --a false --b 100 --c 999999999
npx hardhat --network sepolia task:decrypt
```

{% endtab %} {% endtabs %}

## Available tasks

| Task              | Parameters                                 | Description                            |
| ----------------- | ------------------------------------------ | -------------------------------------- |
| `task:address`    | -                                          | Print deployed contract address        |
| `task:initialize` | `--a <bool>` `--b <uint32>` `--c <uint64>` | Initialize all three encrypted values  |
| `task:encrypted`  | -                                          | Print all ciphertext handles           |
| `task:decrypt`    | -                                          | User-decrypt and show all clear values |

## Common mistakes

{% hint style="danger" %}
**Mistake 1: Granting permissions for only some handles**

```solidity
// ❌ Wrong - only granting permission for bool and uint32
FHE.allow(_encryptedBool, msg.sender);
FHE.allow(_encryptedUint32, msg.sender);
// Missing: FHE.allow(_encryptedUint64, msg.sender);
```

Result: User can decrypt bool and uint32, but decrypting uint64 fails.
{% endhint %}

{% hint style="warning" %}
**Mistake 2: Assuming global permissions**

There's no "grant permission to all encrypted values in this contract" function. You must explicitly grant permission
for each handle.
{% endhint %}

{% hint style="warning" %}
**Mistake 3: Confusing types in decryption**

When decrypting off-chain, you must use the correct decryption function for each type:

```typescript
// Use the right function for each type
const clearBool = await fhevm.userDecryptEbool(encryptedBool, address, caller);
const clearUint32 = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, address, caller);
const clearUint64 = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedUint64, address, caller);
```

{% endhint %}

## Debugging workflow

When decryption fails for some values but not others:

1. **Print all handles first**: Use `task:encrypted` to see the bytes32 handles
2. **Check each handle's permissions**: Verify that both `allowThis` and `allow` were called
3. **Verify the caller**: Make sure you're decrypting with the address that was granted permission
4. **Check types**: Ensure you're using the right decryption function for each type

## Source files

| File                                      | Description                                   |
| ----------------------------------------- | --------------------------------------------- |
| `contracts/UserDecryptMultipleValues.sol` | Contract with three encrypted state variables |
| `test/UserDecryptMultipleValues.ts`       | Hardhat tests using local FHEVM mock          |
| `tasks/UserDecryptMultipleValues.ts`      | CLI tasks for interaction                     |
| `deploy/deploy.ts`                        | Deployment script                             |

## Next steps

- [Public Decrypt (Single)](public-decrypt-single.md) - Learn how to reveal values on-chain
- [Public Decrypt (Multiple)](public-decrypt-multiple.md) - On-chain reveal with multiple handles
- [Encrypted Types](../../reference/encrypted-types.md) - Reference for all FHEVM types
