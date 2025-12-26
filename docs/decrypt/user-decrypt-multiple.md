---
description: "Batch decryption: request multiple encrypted values in a single user decryption."
---

# User Decrypt Multiple Values

When a user needs to decrypt several encrypted values, batch decryption is more efficient than multiple individual requests.

## What You Will Learn

- How to set up multiple encrypted values for user decryption
- Batch decryption pattern on the client side
- When to use batch vs individual decryption

{% hint style="info" %}
**Prerequisite**: [User Decrypt Single Value](user-decrypt-single.md) explains the two-permission rule (`allowThis` + `allow`).
{% endhint %}

## Contract Implementation

The contract stores three encrypted values of different types:

```solidity
contract UserDecryptMultipleValues is ZamaEthereumConfig {
    ebool private _encryptedBool;
    euint32 private _encryptedUint32;
    euint64 private _encryptedUint64;

    function initialize(bool a, uint32 b, uint64 c) external {
        // Encrypt and compute
        _encryptedBool = FHE.xor(FHE.asEbool(a), FHE.asEbool(false));
        _encryptedUint32 = FHE.add(FHE.asEuint32(b), FHE.asEuint32(1));
        _encryptedUint64 = FHE.add(FHE.asEuint64(c), FHE.asEuint64(1));

        // Grant contract permission for ALL values
        FHE.allowThis(_encryptedBool);
        FHE.allowThis(_encryptedUint32);
        FHE.allowThis(_encryptedUint64);

        // Grant user permission for ALL values
        FHE.allow(_encryptedBool, msg.sender);
        FHE.allow(_encryptedUint32, msg.sender);
        FHE.allow(_encryptedUint64, msg.sender);
    }

    function encryptedBool() public view returns (ebool) {
        return _encryptedBool;
    }

    function encryptedUint32() public view returns (euint32) {
        return _encryptedUint32;
    }

    function encryptedUint64() public view returns (euint64) {
        return _encryptedUint64;
    }
}
```

### Key Pattern

Each encrypted value needs **both** permissions:

```solidity
// For N values, you need 2N permission calls
FHE.allowThis(value1);
FHE.allowThis(value2);
FHE.allowThis(value3);

FHE.allow(value1, msg.sender);
FHE.allow(value2, msg.sender);
FHE.allow(value3, msg.sender);
```

{% hint style="warning" %}
**Gas Consideration**: Each `allow` and `allowThis` call costs gas. For many values, consider which ones truly need user decryption.
{% endhint %}

## Client-Side Batch Decryption

```typescript
import { FhevmType } from "@fhevm/hardhat-plugin";

async function decryptAllValues(
  contract: Contract,
  signer: Signer,
  fhevm: FhevmInstance
) {
  // 1. Fetch all handles
  const handleBool = await contract.encryptedBool();
  const handleUint32 = await contract.encryptedUint32();
  const handleUint64 = await contract.encryptedUint64();

  // 2. Decrypt each value (can be done in parallel)
  const [clearBool, clearUint32, clearUint64] = await Promise.all([
    fhevm.userDecryptEuint(FhevmType.ebool, handleBool, contract.address, signer),
    fhevm.userDecryptEuint(FhevmType.euint32, handleUint32, contract.address, signer),
    fhevm.userDecryptEuint(FhevmType.euint64, handleUint64, contract.address, signer),
  ]);

  console.log(`Bool: ${clearBool}`);
  console.log(`Uint32: ${clearUint32}`);
  console.log(`Uint64: ${clearUint64}`);
}
```

### Parallel vs Sequential

```typescript
// ✅ GOOD: Parallel requests (faster)
const [a, b, c] = await Promise.all([
  fhevm.userDecryptEuint(...),
  fhevm.userDecryptEuint(...),
  fhevm.userDecryptEuint(...),
]);

// ⚠️ SLOWER: Sequential requests
const a = await fhevm.userDecryptEuint(...);
const b = await fhevm.userDecryptEuint(...);
const c = await fhevm.userDecryptEuint(...);
```

## Quick Start

```bash
# Generate example
npm run create-example decrypt output/decrypt
cd output/decrypt && npm install && npm run compile

# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat deploy --network localhost

# Initialize: bool=true, uint32=41 (+1=42), uint64=99 (+1=100)
npx hardhat --network localhost task:initialize-multi --bool true --uint32 41 --uint64 99

# Decrypt all values
npx hardhat --network localhost task:decrypt-multi
# Output:
#   Bool: true
#   Uint32: 42
#   Uint64: 100
```

## Use Cases

| Scenario | Recommendation |
|----------|---------------|
| User portfolio (multiple balances) | Batch decrypt all |
| Single value check | Individual decrypt |
| Large number of values (10+) | Consider pagination |
| Different users own different values | Individual per user |

## Common Pitfalls

| Issue | Cause | Solution |
|-------|-------|----------|
| Some values fail to decrypt | Forgot `allowThis` for that value | Check all values have both permissions |
| Decryption times out | Network issues | Retry with exponential backoff |
| High gas on initialization | Many permission calls | Only grant what's needed |

## Next Steps

- [Public Decrypt Single Value](public-decrypt-single.md) — When everyone should see the result
- [Public Decrypt Multiple Values](public-decrypt-multiple.md) — Batch public revelation
