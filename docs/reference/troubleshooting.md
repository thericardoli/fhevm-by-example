# Troubleshooting

Common issues and their solutions.

## Compilation Errors

<details>
<summary>Error: Cannot find module '@fhevm/solidity'</summary>

**Solution:** Install dependencies:

```bash
npm install
```

</details>

<details>
<summary>Error: Solidity version mismatch</summary>

**Solution:** Ensure `hardhat.config.ts` uses compatible Solidity version:

```typescript
solidity: {
  version: "0.8.27",
}
```

</details>

## Runtime Errors

<details>
<summary>Error: FHE.fromExternal reverted</summary>

**Cause:** Input proof verification failed.

**Solutions:**

1. Ensure the signer matches the address in `createEncryptedInput`
2. Ensure the contract address matches
3. Ensure you're on the expected chain (the proof binds to `chainId`)
4. If your app assumes “one-time use”, add application-layer replay protection (the proof is context-binding, not a
   protocol-level nonce)

</details>

<details>
<summary>Error: Handle not allowed</summary>

**Cause:** Missing permission on the handle.

**Solution:** Call `FHE.allowThis(handle)` after FHE operations:

```solidity
_balance = FHE.add(_balance, amount);
FHE.allowThis(_balance);  // Don't forget this!
```

</details>

<details>
<summary>Error: User cannot decrypt</summary>

**Cause:** User doesn't have permission.

**Solution:** Call `FHE.allow(handle, userAddress)`:

```solidity
FHE.allow(_balance, msg.sender);
```

</details>

## Deployment Errors

<details>
<summary>Error: insufficient funds</summary>

**Solution:**

- For localhost: Use default Hardhat accounts
- For Sepolia: Get ETH from a [faucet](https://sepoliafaucet.com/)

</details>

<details>
<summary>Error: MNEMONIC not set</summary>

**Solution:**

```bash
npx hardhat vars set MNEMONIC
```

</details>

<details>
<summary>Error: INFURA_API_KEY not set</summary>

**Solution:**

```bash
npx hardhat vars set INFURA_API_KEY
```

</details>

## Test Errors

<details>
<summary>Tests pass locally but fail on Sepolia</summary>

**Cause:** Tests use local FHEVM mock which behaves differently.

**Solution:** Use Hardhat tasks for Sepolia testing, not the test suite.

</details>

<details>
<summary>Error: Decryption returned zero</summary>

**Cause:** Handle is uninitialized or wrong type used.

**Solutions:**

1. Check if `FHE.isInitialized(handle)` returns true
2. Ensure you're using the correct `FhevmType` for decryption

</details>

## Getting Help

- [Zama Discord](https://discord.gg/zama)
- [GitHub Issues](https://github.com/zama-ai/fhevm/issues)
- [Zama Documentation](https://docs.zama.ai/protocol)
