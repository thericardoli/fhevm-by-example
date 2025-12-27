# FHE Counter

> Your first FHEVM contract: an encrypted counter that introduces **input proofs**, **ciphertext handles**, and the
> **permission system**.

## What you'll learn

- How to import encrypted inputs on-chain with `FHE.fromExternal(handle, inputProof)`
- Why input proofs bind encrypted inputs to `(contract address, sender address)`
- Why every FHE operation produces a NEW handle with only ephemeral permission
- The two permissions required for user decryption: `FHE.allowThis` + `FHE.allow`

## Prerequisites

- Node.js >= 20
- npm

## Quick start

```bash
npm install
npm run compile
npm test
```

## Deploy

### Local (localhost)

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy contracts
npm run deploy:localhost
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npm run deploy:sepolia

# (Optional) Verify deployed contract on Etherscan
npm run verify:sepolia -- <CONTRACT_ADDRESS>
```

> **Note**: Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
> [Sepolia Faucet](https://sepoliafaucet.com/).

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
# Check deployed address
npx hardhat --network localhost task:address

# Check initial count (should be 0/uninitialized)
npx hardhat --network localhost task:decrypt-count

# Increment by 5
npx hardhat --network localhost task:increment --value 5

# Check count (should be 5)
npx hardhat --network localhost task:decrypt-count

# Decrement by 2
npx hardhat --network localhost task:decrement --value 2

# Check count (should be 3)
npx hardhat --network localhost task:decrypt-count
```

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:decrypt-count
npx hardhat --network sepolia task:increment --value 5
npx hardhat --network sepolia task:decrypt-count
```

## Available tasks

| Task                 | Parameters         | Description                            |
| -------------------- | ------------------ | -------------------------------------- |
| `task:address`       | —                  | Print deployed contract address        |
| `task:increment`     | `--value <uint32>` | Encrypt and increment counter          |
| `task:decrement`     | `--value <uint32>` | Encrypt and decrement counter          |
| `task:decrypt-count` | —                  | User-decrypt and display current count |

## Key concepts

- **Ciphertext handles**: `euint32` stores a handle (bytes32), not a plaintext integer. The actual encrypted value lives
  in the FHE backend.

- **Input proof binding**: `createEncryptedInput(contractAddress, userAddress)` binds the proof to that specific
  (contract, user) pair. A different sender cannot use this proof.

- **Permission model**:
  - `FHE.allowThis(handle)`: Grants persistent permission to the contract itself
  - `FHE.allow(handle, user)`: Grants permission to a specific user for decryption

- **New handles**: Every FHE operation (`add`, `sub`, etc.) produces a NEW handle with only ephemeral permission. Always
  call `allowThis` + `allow` on results.

## Common pitfalls

- **Wrong sender in input proof**: If Alice creates the encrypted input but Bob sends the transaction,
  `FHE.fromExternal` will revert because the proof was bound to Alice's address.

- **Forgetting `FHE.allowThis`**: Without `allowThis`, the contract loses permission on the new handle after the
  function exits. Future operations on that handle will fail.

- **Forgetting `FHE.allow(user)`**: Without granting user permission, the caller cannot decrypt the result via user
  decryption.

- **Running tests on Sepolia**: The test suite uses the FHEVM mock for local encryption/decryption. Use Hardhat tasks
  for Sepolia testing.

## Files

| File                        | Description                                                 |
| --------------------------- | ----------------------------------------------------------- |
| `contracts/FHECounter.sol`  | Main contract with `increment`, `decrement`, and `getCount` |
| `test/FHECounter.ts`        | Hardhat test for local FHEVM mock                           |
| `test/FHECounterSepolia.ts` | Test patterns for Sepolia (if applicable)                   |
| `deploy/deploy.ts`          | Deployment script                                           |
| `tasks/FHECounter.ts`       | Hardhat tasks for CLI interaction                           |

## References

- [Full Documentation](https://docs.zama.ai/fhevm-by-example/learn/basics/fhe-counter)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
