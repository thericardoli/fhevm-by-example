# Decryption

Decryption is where encrypted computation becomes useful - it's how you get plaintext values out of FHEVM ciphertexts.
Understanding decryption is crucial because **choosing the wrong method can permanently leak private data**.

## Why are there two decryption methods?

FHEVM provides two fundamentally different decryption patterns for different use cases:

| Feature              | User Decryption             | Public Decryption              |
| -------------------- | --------------------------- | ------------------------------ |
| **Who sees result**  | Only the authorized user    | Everyone (on-chain)            |
| **Where it happens** | Off-chain                   | On-chain verification          |
| **Reversibility**    | N/A (value stays encrypted) | Irreversible (public forever)  |
| **Use case**         | Private balances, votes     | Auction results, game outcomes |
| **Permission**       | `allowThis` + `allow(user)` | `makePubliclyDecryptable`      |

## User Decryption (Private)

User decryption reveals the plaintext **off-chain** to a specific authorized user. On-chain, you only expose ciphertext
handles - the actual value is never stored in cleartext on the blockchain.

{% hint style="info" %}
**When to use user decryption**

Use this when you want specific users to see their own private data (like account balances or votes), but you don't want
that data to be public.
{% endhint %}

### Permission requirements

User decryption requires **both** permissions on a handle:

```solidity
// After any FHE operation that produces a new handle:
FHE.allowThis(newHandle);        // Contract keeps access to the handle
FHE.allow(newHandle, msg.sender); // User can decrypt off-chain
```

{% hint style="danger" %}
**Common mistake: Forgetting `allowThis`**

Without `allowThis`, the contract loses permission on the handle after the transaction ends. Future operations
(including user decryption) will fail.

```solidity
// ❌ Wrong - contract loses access
_balance = FHE.add(_balance, amount);
FHE.allow(_balance, msg.sender);

// ✅ Correct - both permissions granted
_balance = FHE.add(_balance, amount);
FHE.allowThis(_balance);
FHE.allow(_balance, msg.sender);
```

{% endhint %}

## Public Decryption (On-chain Reveal)

Public decryption reveals the plaintext **on-chain** for everyone to see. It uses a relayer to generate a decryption
proof, which is then verified on-chain via `FHE.checkSignatures`.

{% hint style="warning" %}
**Public decryption is irreversible**

Once you reveal a value publicly, it becomes public forever. There's no way to "re-encrypt" or hide it again. Use this
only when the result should be public (e.g., auction winners, game outcomes).
{% endhint %}

### The verification flow

1. Mark the handle as publicly decryptable: `FHE.makePubliclyDecryptable(handle)`
2. Request decryption from the relayer (off-chain)
3. Relayer returns `abiEncodedClearValues` + `decryptionProof`
4. Verify on-chain: `FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof)`

{% hint style="danger" %}
**Never trust unverified plaintext**

Always call `FHE.checkSignatures` before using decrypted values. Without verification, an attacker could provide forged
plaintext values.

```solidity
// ❌ Wrong - trusting unverified input
(bool result) = abi.decode(abiEncodedClearValues, (bool));
useResult(result);

// ✅ Correct - verify first, then decode
FHE.checkSignatures(cts, abiEncodedClearValues, decryptionProof);
(bool result) = abi.decode(abiEncodedClearValues, (bool));
useResult(result);
```

{% endhint %}

## Comparison: When to use which?

| Scenario                       | Recommended Method | Why                                       |
| ------------------------------ | ------------------ | ----------------------------------------- |
| User views their token balance | User decryption    | Balance should stay private to the user   |
| Reveal auction winner          | Public decryption  | Winner must be verifiably public          |
| User checks their vote         | User decryption    | Individual votes should remain secret     |
| Reveal election results        | Public decryption  | Final tally should be publicly verifiable |
| Game player views their hand   | User decryption    | Hand should be private to the player      |
| Reveal game outcome            | Public decryption  | Outcome must be publicly verifiable       |

## Examples in this section

{% content-ref url="user-decrypt-single.md" %} [User Decrypt (Single)](user-decrypt-single.md) - Decrypt one value for a
specific user {% endcontent-ref %}

{% content-ref url="user-decrypt-multiple.md" %} [User Decrypt (Multiple)](user-decrypt-multiple.md) - Decrypt multiple
values with different types {% endcontent-ref %}

{% content-ref url="public-decrypt-single.md" %} [Public Decrypt (Single)](public-decrypt-single.md) - On-chain reveal
of one value with proof verification {% endcontent-ref %}

{% content-ref url="public-decrypt-multiple.md" %} [Public Decrypt (Multiple)](public-decrypt-multiple.md) - On-chain
reveal of multiple values in one proof {% endcontent-ref %}

## Next steps

- Learn about [Input Proofs](../encryption/input-proofs.md) to understand how encrypted values enter the system
- See [Permission System](../permissions/README.md) for a deep dive into ACL management
- Check [Anti-Patterns](../../anti-patterns/permission-mistakes.md) for common decryption mistakes to avoid
