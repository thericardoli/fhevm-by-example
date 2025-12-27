# Input & Encryption

This section explains how users provide encrypted inputs to contracts safely.

## Key ideas

- Users encrypt inputs off-chain and send ciphertext handles + a proof.
- The proof binds ciphertexts to `(contractAddress, senderAddress)`.
- You can batch multiple values into a single proof (positional handles).

## Pages

- [Input Proofs](input-proofs.md)
- [Encrypt Single Value](encrypt-single-value.md)
- [Encrypt Multiple Values](encrypt-multiple-values.md)
