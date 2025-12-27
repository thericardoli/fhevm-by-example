# Public Decrypt (Single Value)

> Reveal an encrypted value on-chain for everyone to see, using a relayer proof verified by `FHE.checkSignatures`. This
> example implements a "Heads or Tails" coin flip game.

## What you'll learn

- How `FHE.makePubliclyDecryptable` enables permissionless, on-chain decryption
- How to request public decryption from a relayer
- How to verify a decryption proof on-chain with `FHE.checkSignatures`
- Why public decryption is irreversible (the result becomes public forever)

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

# Create a new Heads or Tails game (generates encrypted result)
npx hardhat --network localhost task:play

# Reveal the result by requesting public decryption and verifying on-chain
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

| Task           | Parameters          | Description                                            |
| -------------- | ------------------- | ------------------------------------------------------ |
| `task:address` | -                   | Print deployed contract address                        |
| `task:play`    | `--heads` `--tails` | Create a new game (optional: specify player addresses) |
| `task:reveal`  | `--game-id <uint>`  | Public-decrypt and record the winner on-chain          |

## Key concepts

- **Public decryption is irreversible**: Once revealed, the plaintext becomes public forever and cannot be
  "re-encrypted"
- **On-chain verification is mandatory**: Always verify `abiEncodedClearValues` + `decryptionProof` via
  `FHE.checkSignatures` before trusting the result
- **Handles are proof inputs**: The proof is cryptographically tied to the ciphertext handle(s) and their order
- **Permissionless access**: Anyone can request public decryption for handles marked with `makePubliclyDecryptable`

## Common pitfalls

- **Skipping on-chain verification**: Never accept an off-chain "decrypted" value without calling `FHE.checkSignatures`.
  A malicious actor could provide a forged plaintext.

- **Using public decrypt for private data**: Public decryption reveals data to everyone. Use user decryption if you need
  to keep the value private to specific users.

- **Forgetting to mark as publicly decryptable**: You must call `FHE.makePubliclyDecryptable(handle)` before anyone can
  request public decryption from the relayer.

## How it works

1. **Game Creation**: `headsOrTails()` generates a random encrypted boolean (`FHE.randEbool()`) and marks it as publicly
   decryptable
2. **Decryption Request**: The task requests decryption from the relayer, which returns `abiEncodedClearValues` and
   `decryptionProof`
3. **On-chain Verification**: `recordAndVerifyWinner()` calls
   `FHE.checkSignatures(cts, abiEncodedClearValues, decryptionProof)` to verify the proof
4. **Result Recording**: If verification passes, the winner is recorded on-chain

## Files

- `contracts/PublicDecryptSingleValue.sol` - HeadsOrTails game contract
- `test/PublicDecryptSingleValue.ts` - Hardhat test using local FHEVM mock
- `deploy/deploy.ts` - Deployment script (hardhat-deploy)
- `tasks/HeadsOrTails.ts` - CLI tasks for game interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
