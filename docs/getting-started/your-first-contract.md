# Your First Contract

In this tutorial, you'll build an **encrypted counter** - a simple contract that stores and manipulates an encrypted integer on-chain.

## What You'll Learn

- How to declare encrypted state variables (`euint32`)
- How to accept encrypted inputs with proof verification
- How to perform FHE operations (`FHE.add`, `FHE.sub`)
- How to manage permissions (`FHE.allowThis`, `FHE.allow`)

## The Problem

In a normal smart contract, all data is public:

```solidity
// Everyone can see the count value
uint32 public count;
```

With FHEVM, you can keep data private:

```solidity
// The count is encrypted - only authorized users can decrypt
euint32 private _count;
```

## Step 1: Understanding the Contract

Let's compare a regular counter with an FHE counter:

{% tabs %}
{% tab title="Regular Counter" %}
```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

contract Counter {
    uint32 private _count;

    function getCount() external view returns (uint32) {
        return _count;  // Returns plaintext
    }

    function increment(uint32 value) external {
        _count += value;  // Simple addition
    }
}
```
{% endtab %}

{% tab title="FHE Counter" %}
```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHECounter is ZamaEthereumConfig {
    euint32 private _count;

    function getCount() external view returns (euint32) {
        return _count;  // Returns encrypted handle
    }

    function increment(externalEuint32 input, bytes calldata proof) external {
        // Verify and import the encrypted input
        euint32 value = FHE.fromExternal(input, proof);
        
        // Perform encrypted addition
        _count = FHE.add(_count, value);
        
        // Grant permissions for the new handle
        FHE.allowThis(_count);
        FHE.allow(_count, msg.sender);
    }
}
```
{% endtab %}
{% endtabs %}

## Step 2: Key Concepts Explained

### Encrypted Types

```solidity
euint32 private _count;
```

`euint32` doesn't store the actual number. It stores a **handle** (32 bytes) that points to the encrypted value in the FHE backend.

### External Inputs with Proofs

```solidity
function increment(externalEuint32 input, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(input, proof);
    // ...
}
```

When users send encrypted values:
1. They encrypt the value client-side
2. They generate a proof binding it to `(contract address, their address)`
3. The contract verifies this proof with `FHE.fromExternal`

{% hint style="danger" %}
**Why proofs matter:**

Without proof verification, an attacker could:
- Replay encrypted values from other transactions
- Use values encrypted for different contracts
- Submit values encrypted by different users
{% endhint %}

### FHE Operations

```solidity
_count = FHE.add(_count, value);
```

`FHE.add` performs addition on encrypted values. The FHE backend computes the result without ever seeing the plaintext.

{% hint style="warning" %}
**Important:** Every FHE operation creates a **NEW handle**. The old `_count` handle is replaced with a fresh one.
{% endhint %}

### Permission Management

```solidity
FHE.allowThis(_count);           // Contract can use this handle later
FHE.allow(_count, msg.sender);   // User can decrypt this handle
```

New handles start with only ephemeral (temporary) permission. You must explicitly grant:
- `allowThis` - so the contract can access the value in future transactions
- `allow` - so specific users can decrypt the value

## Step 3: Write a Test

Create `test/FHECounter.ts`:

```typescript
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FHECounter } from "../types";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("FHECounter", function () {
  let counter: FHECounter;
  let counterAddress: string;
  let alice: any;

  beforeEach(async () => {
    // Deploy the contract
    const factory = await ethers.getContractFactory("FHECounter");
    counter = await factory.deploy();
    counterAddress = await counter.getAddress();

    // Get signers
    [, alice] = await ethers.getSigners();
  });

  it("should start with uninitialized count", async () => {
    const count = await counter.getCount();
    expect(count).to.equal(ethers.ZeroHash);
  });

  it("should increment the counter", async () => {
    // Encrypt the value 5
    const encrypted = await fhevm
      .createEncryptedInput(counterAddress, alice.address)
      .add32(5)
      .encrypt();

    // Call increment with the encrypted value
    await counter
      .connect(alice)
      .increment(encrypted.handles[0], encrypted.inputProof);

    // Decrypt and verify
    const encryptedCount = await counter.getCount();
    const decrypted = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedCount,
      counterAddress,
      alice
    );

    expect(decrypted).to.equal(5n);
  });
});
```

## Step 4: Run the Test

```bash
npm test
```

Expected output:
```
  FHECounter
    ✓ should start with uninitialized count
    ✓ should increment the counter

  2 passing
```

## Step 5: Deploy Locally

```bash
# Terminal 1: Start local node
npm run chain

# Terminal 2: Deploy
npx hardhat --network localhost deploy
```

## Step 6: Interact with the Contract

```bash
# Check the deployed address
npx hardhat --network localhost task:address

# Increment by 10
npx hardhat --network localhost task:increment --value 10

# Decrypt and view the count
npx hardhat --network localhost task:decrypt-count
```

## What's Next?

You've just built your first FHEVM contract! Here's what to explore next:

1. **[Core Concepts](../core-concepts/README.md)** - Understand the "why" behind each pattern
2. **[More Examples](../examples/README.md)** - See more complex use cases
3. **[Deploy to Sepolia](../deployment/sepolia.md)** - Put your contract on a real testnet

---

**Next:** [Core Concepts](../core-concepts/README.md)
