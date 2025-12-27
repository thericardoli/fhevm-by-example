# Confidential Voting

> Private yes/no voting where individual votes remain encrypted on-chain, the tally is computed homomorphically, and the
> final result is publicly revealed with an on-chain verified proof.

## What you'll learn

- How to accept encrypted boolean inputs via `FHE.fromExternal` with input proofs
- How to compute on encrypted values without revealing individual votes using `FHE.select`
- How to use `FHE.makePubliclyDecryptable` to enable public result reveal
- How to verify decryption proofs on-chain with `FHE.checkSignatures`
- Why input proofs bind ciphertexts to `(contract, sender)` pairs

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
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia (default 15-minute voting window)
npx hardhat --network sepolia deploy --tags ConfidentialVoting

# Or customize the voting window duration
VOTING_DURATION_SECONDS=1800 npx hardhat --network sepolia deploy --tags ConfidentialVoting

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Print deployed address
npx hardhat --network localhost confidential-voting:address

# Print signer addresses (useful for multi-voter demos)
npx hardhat --network localhost confidential-voting:signers --count 3

# Register voters (each signer index is a different wallet)
npx hardhat --network localhost confidential-voting:register --signer 1
npx hardhat --network localhost confidential-voting:register --signer 2

# Cast encrypted votes on proposal 1
npx hardhat --network localhost confidential-voting:vote --signer 1 --proposalid 1 --yes true
npx hardhat --network localhost confidential-voting:vote --signer 2 --proposalid 1 --yes false

# Close the proposal (auto-advances time on localhost)
npx hardhat --network localhost confidential-voting:close --proposalid 1

# Reveal the result (public decrypt)
npx hardhat --network localhost confidential-voting:reveal-result --proposalid 1

# Record the result on-chain (copy --abi and --proof from reveal-result output)
npx hardhat --network localhost confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>

# Print the final recorded result
npx hardhat --network localhost confidential-voting:result --proposalid 1
```

### Sepolia

```bash
# Register as a voter
npx hardhat --network sepolia confidential-voting:register --signer 0

# Cast an encrypted vote
npx hardhat --network sepolia confidential-voting:vote --signer 0 --proposalid 1 --yes true

# After the voting window ends, close and reveal
npx hardhat --network sepolia confidential-voting:close --proposalid 1
npx hardhat --network sepolia confidential-voting:reveal-result --proposalid 1
npx hardhat --network sepolia confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>
npx hardhat --network sepolia confidential-voting:result --proposalid 1
```

## Available tasks

| Task                                | Parameters                                   | Description                                        |
| ----------------------------------- | -------------------------------------------- | -------------------------------------------------- |
| `confidential-voting:address`       | —                                            | Print deployed contract address                    |
| `confidential-voting:signers`       | `--count <n>`                                | Print signer addresses by index                    |
| `confidential-voting:register`      | `--signer <i>`                               | Register caller as an eligible voter               |
| `confidential-voting:vote`          | `--signer <i> --proposalid <u32> --yes <b>`  | Cast an encrypted yes/no vote                      |
| `confidential-voting:close`         | `--proposalid <u32> [--signer <i>]`          | Close voting and make tallies publicly decryptable |
| `confidential-voting:reveal-result` | `--proposalid <u32>`                         | Public-decrypt tallies and print proof payload     |
| `confidential-voting:record-result` | `--proposalid <u32> --abi <hex> --proof <h>` | Verify proof on-chain and record clear results     |
| `confidential-voting:result`        | `--proposalid <u32>`                         | Print the recorded clear result                    |

## Key concepts

- **Encrypted tally**: Only aggregated ciphertexts (`yesCountEnc`, `noCountEnc`) are stored—individual votes are never
  revealed
- **Input proof binding**: Proofs created via `createEncryptedInput(contract, user)` can only be used by that user
- **Public decrypt flow**: After close, anyone can call `publicDecrypt` off-chain, then submit the proof to
  `recordAndVerifyResult`
- **On-chain verification**: `FHE.checkSignatures` verifies KMS signatures before accepting decrypted values

## Common pitfalls

- **Wrong signer for input proof**: If Alice creates the encrypted input but Bob sends the transaction,
  `FHE.fromExternal` will revert. The proof creator must be `msg.sender`.

- **Voting outside the window**: The contract enforces `start <= block.timestamp < end`. Attempting to vote after the
  window closes reverts with `VotingNotOpen`.

- **Forgetting to register**: Voters must call `register()` before casting votes. Unregistered addresses revert with
  `NotRegistered`.

- **Uppercase CLI flags**: Hardhat task flags must be lowercase—use `--proposalid`, not `--proposalId`.

- **Too-short voting window**: On Sepolia, ensure enough time to complete all transactions. Default is 15 minutes.

## Files

- `contracts/ConfidentialVoting.sol` — Main voting contract with encrypted tallies
- `test/ConfidentialVoting.ts` — Hardhat test suite using local FHEVM mock
- `deploy/deploy.ts` — Deployment script with configurable voting window
- `tasks/ConfidentialVoting.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/protocol/advanced/confidential-voting)
- [Input Proofs Explained](https://docs.zama.ai/protocol/learn/encryption/input-proofs)
- [Public Decryption](https://docs.zama.ai/protocol/learn/decryption/public-decrypt-single)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
