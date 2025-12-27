# Public Decrypt (Multiple Values)

> Reveal multiple encrypted values on-chain in a single proof verification, demonstrating that handle order must match
> ABI encoding order. This example implements a "Highest Die Roll" game.

## What you'll learn

- How to verify multiple ciphertext handles in one `FHE.checkSignatures` call
- Why handle order must exactly match the ABI-encoded clear value order
- How to build safe multi-value public reveal flows
- How to decode multiple values from the ABI-encoded result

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
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
# Check deployed address
npx hardhat --network localhost task:address

# Create a new Highest Die Roll game (generates two encrypted die rolls)
npx hardhat --network localhost task:play

# Reveal both die rolls and record the winner on-chain
npx hardhat --network localhost task:reveal --game-id 1
```

### Sepolia

```bash
# Same tasks, different network
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:play
npx hardhat --network sepolia task:reveal --game-id 1
```

> **Note**: `task:reveal` performs a public decryption request to the relayer (network request).

## Available tasks

| Task           | Parameters         | Description                                              |
| -------------- | ------------------ | -------------------------------------------------------- |
| `task:address` | -                  | Print deployed contract address                          |
| `task:play`    | `--a` `--b`        | Create a new game (optional: specify player addresses)   |
| `task:reveal`  | `--game-id <uint>` | Public-decrypt both die rolls and record winner on-chain |

## Key concepts

- **Order matters**: The `bytes32[] cts` handle order must exactly match the ABI encoding order in
  `abiEncodedClearValues`. Swapping handles will cause `FHE.checkSignatures` to revert.
- **One proof, many values**: The relayer returns a single proof that covers all requested ciphertext handles
- **Always verify on-chain**: Call `FHE.checkSignatures` before trusting the decrypted values
- **Public means public**: Once revealed, the plaintext values are visible to everyone forever

## Common pitfalls

- **Swapping handle order**: If you build `cts = [handleA, handleB]` but the relayer returns
  `abi.encode(valueB, valueA)`, verification will fail. The order must match exactly.

- **Forgetting to mark handles as publicly decryptable**: Each handle you want to include in the public decryption must
  have `FHE.makePubliclyDecryptable(handle)` called on it.

- **Trusting unverified values**: Never decode and use `abiEncodedClearValues` without first verifying it with
  `FHE.checkSignatures`.

## How it works

1. **Game Creation**: `highestDieRoll()` generates two random encrypted dice rolls (`FHE.randEuint8()`) and marks both
   as publicly decryptable
2. **Decryption Request**: The task requests decryption for both handles from the relayer
3. **On-chain Verification**: `recordAndVerifyWinner()` builds the handle array in the correct order and calls
   `FHE.checkSignatures`
4. **Result Decoding**: After verification passes, the ABI-encoded values are decoded as `(uint8, uint8)`
5. **Winner Determination**: The contract compares the normalized die rolls (1-8) and records the winner

```solidity
// Creating the list of handles in the right order!
bytes32[] memory cts = new bytes32[](2);
cts[0] = FHE.toBytes32(games[gameId].playerAEncryptedDieRoll);
cts[1] = FHE.toBytes32(games[gameId].playerBEncryptedDieRoll);

// This reverts if the proof is invalid or order doesn't match
FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);
```

## Files

- `contracts/PublicDecryptMultipleValues.sol` - HighestDieRoll game contract
- `test/PublicDecryptMultipleValues.ts` - Hardhat test using local FHEVM mock
- `deploy/deploy.ts` - Deployment script (hardhat-deploy)
- `tasks/HighestDieRoll.ts` - CLI tasks for game interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
