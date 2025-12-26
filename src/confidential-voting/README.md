# Confidential Voting

> Encrypted yes/no voting: votes remain confidential, the tally is computed on ciphertexts, and the final result can be
> publicly revealed with an on-chain verified proof.

## What you'll learn

- How to import encrypted inputs with input proofs (`FHE.fromExternal`)
- How to maintain encrypted tallies (`euint32`) without revealing individual votes
- How to close voting and verify public decryption proofs on-chain (`FHE.checkSignatures`)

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
npx hardhat --network localhost deploy --tags ConfidentialVoting
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy (override if needed)
# VOTING_DURATION_SECONDS=900 npx hardhat --network sepolia deploy --tags ConfidentialVoting
npx hardhat --network sepolia deploy --tags ConfidentialVoting
```

## Interact with the contract

### Localhost

```bash
npx hardhat --network localhost confidential-voting:address
npx hardhat --network localhost confidential-voting:signers --count 3

# Register voters (signer indices)
npx hardhat --network localhost confidential-voting:register --signer 1
npx hardhat --network localhost confidential-voting:register --signer 2

# Vote on proposal 1 (encrypted yes/no)
npx hardhat --network localhost confidential-voting:vote --signer 1 --proposalid 1 --yes true
npx hardhat --network localhost confidential-voting:vote --signer 2 --proposalid 1 --yes false

# Close (auto-advances time on localhost if needed)
npx hardhat --network localhost confidential-voting:close --proposalid 1

# Reveal and record the tally
npx hardhat --network localhost confidential-voting:reveal-result --proposalid 1
npx hardhat --network localhost confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>
npx hardhat --network localhost confidential-voting:result --proposalid 1
```

### Sepolia

```bash
npx hardhat --network sepolia confidential-voting:register --signer 1
npx hardhat --network sepolia confidential-voting:vote --signer 1 --proposalid 1 --yes true
```

## Available tasks

| Task                                | Parameters                                   | Description                                      |
| ----------------------------------- | -------------------------------------------- | ------------------------------------------------ |
| `confidential-voting:address`       | —                                            | Print contract address                           |
| `confidential-voting:signers`       | `--count <n>`                                | Print signer addresses by index                  |
| `confidential-voting:register`      | `--signer <i>`                               | Register as a voter                              |
| `confidential-voting:vote`          | `--signer <i> --proposalid <u32> --yes <b>`  | Cast an encrypted yes/no vote                    |
| `confidential-voting:close`         | `--proposalid <u32> [--signer <i>]`          | Close proposal and make tallies publicly visible |
| `confidential-voting:reveal-result` | `--proposalid <u32>`                         | Public-decrypt tallies and print proof payload   |
| `confidential-voting:record-result` | `--proposalid <u32> --abi <hex> --proof <h>` | Verify proof on-chain and record results         |
| `confidential-voting:result`        | `--proposalid <u32>`                         | Print the recorded clear result                  |

## Key concepts

- **Input proofs**: `createEncryptedInput(contract, user)` binds ciphertexts to the sender.
- **Encrypted tally**: only aggregated ciphertexts are stored, not individual votes.
- **Public decrypt**: anyone can reveal the tally after close, but proofs must verify on-chain.

## Common pitfalls

- **Wrong signer for a proof**: input proofs are tied to `msg.sender` and will revert if sent by a different address.
- **Too-short voting windows**: keep the window long enough to run tasks end-to-end.
- **Hardhat CLI flags must be lowercase**: use `--proposalid`, not `--proposalId`.

## Files

- `contracts/ConfidentialVoting.sol` — Main contract
- `deploy/deploy.ts` — Deploy script
- `tasks/ConfidentialVoting.ts` — Hardhat tasks
- `test/ConfidentialVoting.ts` — Test suite (Hardhat FHEVM mock)

## References

- [Full Documentation](https://docs.zama.org/protocol/examples) (see “Confidential Voting”)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
