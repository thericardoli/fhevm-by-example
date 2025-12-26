---
description: "Encrypt multiple values with a single input proof using the batch encryption API."
---

# Encrypt Multiple Values

When you need to encrypt several values in one transaction, FHEVM lets you batch them with a **single proof**. This is more efficient and keeps related values atomically bound.

## What You Will Learn

- Batch encryption with `.addBool()`, `.add32()`, `.addAddress()`
- How multiple handles share one proof
- When to batch vs. separate

{% hint style="info" %}
**Prerequisite**: Read [Encrypt Single Value](encrypt-single-value.md) first for the basics of input proofs.
{% endhint %}

## Batch Encryption API

```typescript
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, signer.address)
  .addBool(true)           // handles[0] = encrypted bool
  .add32(42)               // handles[1] = encrypted uint32
  .addAddress(someAddress) // handles[2] = encrypted address
  .encrypt();

// All three handles share ONE proof
console.log(encrypted.handles.length);  // 3
console.log(encrypted.inputProof);      // One proof for all
```

### Key Point: Order Matters

Handles are returned in the order you called `.add*()`:

```typescript
.addBool(true)      // → handles[0]
.add32(42)          // → handles[1]
.addAddress(addr)   // → handles[2]
```

## Contract Implementation

```solidity
contract EncryptMultipleValues is ZamaEthereumConfig {
    ebool private _encryptedEbool;
    euint32 private _encryptedEuint32;
    eaddress private _encryptedEaddress;

    function initialize(
        externalEbool inputEbool,
        externalEuint32 inputEuint32,
        externalEaddress inputEaddress,
        bytes calldata inputProof  // ONE proof for all three
    ) external {
        // Same proof validates all three handles
        _encryptedEbool = FHE.fromExternal(inputEbool, inputProof);
        _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
        _encryptedEaddress = FHE.fromExternal(inputEaddress, inputProof);

        // Grant permissions for each
        FHE.allowThis(_encryptedEbool);
        FHE.allow(_encryptedEbool, msg.sender);

        FHE.allowThis(_encryptedEuint32);
        FHE.allow(_encryptedEuint32, msg.sender);

        FHE.allowThis(_encryptedEaddress);
        FHE.allow(_encryptedEaddress, msg.sender);
    }

    function encryptedBool() public view returns (ebool) { return _encryptedEbool; }
    function encryptedUint32() public view returns (euint32) { return _encryptedEuint32; }
    function encryptedAddress() public view returns (eaddress) { return _encryptedEaddress; }
}
```

## Client-Side Code

```typescript
async function initializeMultiple(
  contract: Contract,
  signer: Signer,
  boolVal: boolean,
  uint32Val: number,
  addrVal: string
) {
  const encrypted = await fhevm
    .createEncryptedInput(contract.address, signer.address)
    .addBool(boolVal)
    .add32(uint32Val)
    .addAddress(addrVal)
    .encrypt();

  const tx = await contract.connect(signer).initialize(
    encrypted.handles[0],  // bool
    encrypted.handles[1],  // uint32
    encrypted.handles[2],  // address
    encrypted.inputProof   // shared proof
  );

  await tx.wait();
}
```

## When to Batch vs. Separate

### Batch When:
- Values are logically related (e.g., a bid amount + bidder address)
- You want atomic submission (all or nothing)
- Gas efficiency matters

### Separate When:
- Values come from different users
- Values are submitted at different times
- Independent operations need independent proofs

## Quick Start

```bash
npm run create-example encrypt output/encrypt
cd output/encrypt
npm install && npm run compile && npm run test
```

## Common Pitfall: Mismatched Handle Order

```typescript
// Client encrypts in this order:
.addBool(true)   // handles[0]
.add32(42)       // handles[1]

// ❌ Contract receives in wrong order:
function initialize(
    externalEuint32 inputUint32,  // Expects handles[1] here
    externalEbool inputBool,     // Expects handles[0] here
    bytes calldata inputProof
) external { ... }

// This will fail or produce wrong results!
```

**Solution**: Always match client order with contract parameter order.

## Exercises

1. **Add a fourth value**: Extend to also encrypt a `uint64`
2. **Selective permissions**: Only grant decrypt permission on one of the three values
3. **Gas comparison**: Compare gas cost of one 3-value call vs. three 1-value calls

## Next Steps

Now you know how to get data **into** FHEVM. Next, learn how to get results **out**:

- [User Decrypt Single Value](../decrypt/user-decrypt-single.md) — Private decryption for authorized users
