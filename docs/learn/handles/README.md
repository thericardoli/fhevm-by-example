# Ciphertext Handles

Encrypted types like `euint32` and `ebool` are **handles**.

## Key ideas

- A handle is a 32-byte reference, not the encrypted bytes themselves.
- Handles are meaningful only for a specific FHE backend state and permission context.
- View functions return handles; decryption happens off-chain (user decryption) or via public decryption verification.

{% hint style="warning" %}
Do not treat handles as plaintext, and do not accept off-chain "decrypted values" without
verifying permissions or public-decryption proofs where applicable.
{% endhint %}
