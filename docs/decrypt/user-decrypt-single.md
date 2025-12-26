---
description: "User decryption: how authorized users can privately decrypt their own data."
---

# User Decrypt Single Value

User decryption allows an authorized address to decrypt a ciphertext **privately** — only they see the result. This is the most common decryption pattern in FHEVM.

## What You Will Learn

- The two-permission requirement for user decryption
- Why `FHE.allowThis` is critical (and the common mistake when it's missing)
- How the decryption request works off-chain

{% hint style="info" %}
**Prerequisite**: Understanding of handles and `FHE.allow`/`FHE.allowThis` from [FHE Counter](../basic/fhe-counter.md).
{% endhint %}

## The Two-Permission Rule

For user decryption to work, **BOTH** conditions must be true:

| Permission | Who Has It | Why Needed |
|------------|-----------|------------|
| `FHE.allowThis(handle)` | Contract | Contract must have persistent access |
| `FHE.allow(handle, user)` | User | User must be authorized to decrypt |

```solidity
function initializeUint32(uint32 value) external {
    _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

    // ✅ BOTH are required for user decryption
    FHE.allowThis(_trivialEuint32);       // Contract permission
    FHE.allow(_trivialEuint32, msg.sender); // User permission
}
```

### Why Both?

The decryption request is processed by the Gateway, which checks:
1. Does the **contract** have permission? (via `allowThis`)
2. Does the **requesting user** have permission? (via `allow`)

If either is missing, decryption fails.

## The Classic Mistake: Missing `allowThis`

This is the **#1 mistake** developers make:

```solidity
// ❌ WRONG: Missing allowThis
function initializeUint32Wrong(uint32 value) external {
    _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));
    
    // Only granting user permission, forgetting contract permission
    FHE.allow(_trivialEuint32, msg.sender);
}
```

**What happens**:
- Transaction succeeds ✅
- User tries to decrypt...
- Decryption **fails** ❌

**Why**: The Gateway checks both permissions. Even though the user has `allow`, the contract doesn't have `allowThis`, so the request is rejected.

## Contract Implementation

```solidity
contract UserDecryptSingleValue is ZamaEthereumConfig {
    euint32 private _trivialEuint32;

    /// @notice Correct implementation
    function initializeUint32(uint32 value) external {
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));
        
        FHE.allowThis(_trivialEuint32);        // ✅ Contract can access
        FHE.allow(_trivialEuint32, msg.sender); // ✅ User can decrypt
    }

    /// @notice Deliberately wrong implementation (for testing)
    function initializeUint32Wrong(uint32 value) external {
        _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));
        
        // ❌ Missing allowThis — decryption will fail!
        FHE.allow(_trivialEuint32, msg.sender);
    }

    function encryptedUint32() public view returns (euint32) {
        return _trivialEuint32;
    }
}
```

## Client-Side Decryption

```typescript
import { FhevmType } from "@fhevm/hardhat-plugin";

async function decryptValue(
  contract: Contract,
  signer: Signer,
  fhevm: FhevmInstance
) {
  // 1. Get the encrypted handle from the contract
  const encryptedHandle = await contract.encryptedUint32();
  
  if (encryptedHandle === ethers.ZeroHash) {
    console.log("Not initialized yet");
    return;
  }

  // 2. Request user decryption
  const clearValue = await fhevm.userDecryptEuint(
    FhevmType.euint32,           // Type of the encrypted value
    encryptedHandle,             // The handle to decrypt
    contract.address,            // Contract address
    signer                       // User requesting decryption
  );

  console.log(`Decrypted value: ${clearValue}`);
}
```

## Quick Start

```bash
npm run create-example decrypt output/decrypt
cd output/decrypt
npm install && npm run compile && npm run test
```

### Deploy and Test

```bash
# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat deploy --network localhost

# Initialize with correct permissions (value + 1 = 42)
npx hardhat --network localhost task:initialize --value 41

# Decrypt — should show 42
npx hardhat --network localhost task:decrypt
```

### Test the Wrong Pattern

```bash
# Initialize with missing allowThis
npx hardhat --network localhost task:initialize-wrong --value 41

# Try to decrypt — this will FAIL
npx hardhat --network localhost task:decrypt
# Error: User decryption failed (missing contract permission)
```

## Decryption Flow Diagram

```mermaid
sequenceDiagram
    participant User
    participant Contract
    participant Gateway
    participant FHEVM

    User->>Contract: getEncryptedValue()
    Contract-->>User: handle
    User->>Gateway: requestDecrypt(handle, signature)
    Gateway->>FHEVM: checkPermissions(handle, contract, user)
    FHEVM-->>Gateway: ✅ Both have permission
    Gateway->>Gateway: Decrypt ciphertext
    Gateway-->>User: plaintext value
```

## Common Pitfalls Summary

| Pitfall | Symptom | Fix |
|---------|---------|-----|
| Missing `allowThis` | Tx succeeds, decrypt fails | Add `FHE.allowThis(handle)` |
| Missing `allow` | Tx succeeds, decrypt fails | Add `FHE.allow(handle, user)` |
| Wrong user address | Decrypt fails | Ensure `allow` is granted to correct address |
| Handle is zero | Decrypt returns 0 | Check initialization |

## Exercises

1. **Reproduce the failure**: Use `initializeUint32Wrong` and verify decryption fails
2. **Grant to multiple users**: Modify contract to allow both Alice and Bob to decrypt
3. **Revoke access**: Research if/how permissions can be revoked

## Next Steps

- [User Decrypt Multiple Values](user-decrypt-multiple.md) — Batch decryption
- [Public Decrypt Single Value](public-decrypt-single.md) — Making values publicly visible
