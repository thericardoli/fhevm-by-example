# User Decrypt (Single Value)

This example demonstrates how to decrypt a single encrypted value off-chain for an authorized user. It shows both the
correct permission pattern (`allowThis` + `allow`) and a common failure mode when `allowThis` is missing.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example user-decrypt-single
```

Then run it:

```bash
npm run create-example user-decrypt-single ./output/user-decrypt-single
cd ./output/user-decrypt-single
npm install
npm run compile
npm run test
```

{% endhint %}

## Why user decryption?

In FHEVM, encrypted values (ciphertext handles) are stored on-chain, but their plaintext values are never directly
visible. **User decryption** allows specific authorized users to decrypt values off-chain, keeping the data private from
everyone else.

{% hint style="info" %}
**User decryption vs. Public decryption**

- **User decryption**: Reveals value off-chain to ONE specific user (private)
- **Public decryption**: Reveals value on-chain to EVERYONE (public, irreversible)

Choose user decryption when you want the value to remain private to specific users. {% endhint %}

## The permission pattern

User decryption requires **two** permissions on a ciphertext handle:

1. **`FHE.allowThis(handle)`** - Grants the contract persistent access to the handle
2. **`FHE.allow(handle, user)`** - Grants a specific user the right to decrypt off-chain

{% hint style="danger" %}
**Both permissions are required**

Missing either permission will cause decryption to fail. The most common mistake is forgetting `allowThis`, which causes
the contract to lose access to the handle after the transaction ends. {% endhint %}

## Code walkthrough

### The correct pattern

{% code title="contracts/UserDecryptSingleValue.sol" lineNumbers="true" %}

```solidity
function initializeUint32(uint32 value) external {
  // FHE.add produces a NEW handle with only ephemeral permission
  _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

  // Grant contract persistent permission (survives transaction end)
  FHE.allowThis(_trivialEuint32);

  // Grant user permission to decrypt off-chain
  FHE.allow(_trivialEuint32, msg.sender);
}
```

{% endcode %}

**Line by line:**

1. **Line 3**: `FHE.add` performs addition in the encrypted domain and returns a NEW handle. This new handle has only
   temporary (ephemeral) permission.
2. **Line 6**: `FHE.allowThis` grants the contract persistent access to the handle. Without this, the contract loses
   access when the transaction ends.
3. **Line 9**: `FHE.allow` grants the caller (`msg.sender`) the right to decrypt this handle off-chain.

### The anti-pattern (what NOT to do)

{% code title="contracts/UserDecryptSingleValue.sol" lineNumbers="true" %}

```solidity
function initializeUint32Wrong(uint32 value) external {
  _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

  // ❌ Missing FHE.allowThis - contract loses access!
  FHE.allow(_trivialEuint32, msg.sender);
}
```

{% endcode %}

This function demonstrates a common mistake. Without `allowThis`:

- The handle is stored in `_trivialEuint32`
- But the contract has no persistent permission on it
- Future attempts to access or decrypt the handle will fail

## Why does every FHE operation produce a new handle?

In FHEVM, ciphertext handles are **immutable references** to encrypted data. When you perform an operation like
`FHE.add(a, b)`, the result is a completely new ciphertext with a new handle.

This design means:

- **Original handles remain unchanged** (important for security)
- **New handles need new permissions** (you must explicitly grant access)
- **Permissions don't transfer automatically** (each handle has its own ACL)

```
┌─────────────────────────────────────────────────────────────┐
│                    FHE Operation Flow                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  handle_A (euint32)  ──┐                                    │
│                       ├──► FHE.add() ──► NEW handle_C       │
│  handle_B (euint32)  ──┘               (needs permissions!) │
│                                                             │
│  handle_A and handle_B retain their original permissions    │
│  handle_C has ONLY ephemeral permission (lost at tx end)    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags UserDecryptSingleValue

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:initialize --value 41
npx hardhat --network localhost task:encrypted
npx hardhat --network localhost task:decrypt
npx hardhat --network localhost task:initialize-wrong --value 41
npx hardhat --network localhost task:decrypt
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags UserDecryptSingleValue

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --value 41
npx hardhat --network sepolia task:encrypted
npx hardhat --network sepolia task:decrypt
npx hardhat --network sepolia task:initialize-wrong --value 41
```

{% endtab %} {% endtabs %}

## Available tasks

| Task                    | Description                                           |
| ----------------------- | ----------------------------------------------------- |
| `task:address`          | Print deployed contract address                       |
| `task:initialize`       | Initialize with correct pattern (`allowThis + allow`) |
| `task:initialize-wrong` | Initialize with wrong pattern (missing `allowThis`)   |
| `task:encrypted`        | Print the ciphertext handle (bytes32)                 |
| `task:decrypt`          | User-decrypt and show the clear value                 |

## Common mistakes

{% hint style="danger" %}
**Mistake 1: Forgetting `allowThis`**

The `initializeUint32Wrong` function demonstrates this. After calling it, `task:decrypt` will fail because the contract
lost permission on the handle. {% endhint %}

{% hint style="warning" %}
**Mistake 2: Confusing handle with value**

The `encryptedUint32()` getter returns a `bytes32` handle, not the plaintext value. To see the actual value, you must
decrypt off-chain using the user decryption API. {% endhint %}

{% hint style="warning" %}
**Mistake 3: Wrong expectation about privacy**

User decryption reveals the plaintext to that specific user. The user will know the value - it's not "hidden" from them.
If you need to keep a value secret from everyone, don't decrypt it at all. {% endhint %}

## Source files

| File                                   | Description                                   |
| -------------------------------------- | --------------------------------------------- |
| `contracts/UserDecryptSingleValue.sol` | Contract with encrypted state and permissions |
| `test/UserDecryptSingleValue.ts`       | Hardhat tests using local FHEVM mock          |
| `tasks/UserDecryptSingleValue.ts`      | CLI tasks for interaction                     |
| `deploy/deploy.ts`                     | Deployment script                             |

## Next steps

- [User Decrypt (Multiple)](user-decrypt-multiple.md) - Learn how to decrypt multiple values with different types
- [Public Decrypt (Single)](public-decrypt-single.md) - Learn how to reveal values on-chain
- [Permission Mistakes](../../anti-patterns/permission-mistakes.md) - More common permission errors to avoid
