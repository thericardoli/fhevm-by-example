# Confidential Voting

> Private yes/no voting where individual votes remain encrypted on-chain, the tally is computed homomorphically, and the
> final result is publicly revealed with a verifiable proof.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example confidential-voting
```

Then run it:

```bash
npm run create-example confidential-voting ./output/confidential-voting
cd ./output/confidential-voting
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** encrypted vote counting, input proofs, preventing double voting,
homomorphic conditional selection, public result reveal + on-chain verification.
{% endhint %}

## Why this example exists

Traditional on-chain voting faces a fundamental dilemma:

- **Transparent voting** allows anyone to see who voted for what, enabling coercion and vote buying
- **Off-chain voting** sacrifices the trustless auditability that blockchain provides

Confidential Voting solves this by keeping votes encrypted while computing the tally homomorphically. The result can be
publicly revealed after voting ends, with cryptographic proof that the computation was correct.

This pattern is essential for:

- **DAO governance** where voting privacy prevents collusion
- **Anonymous polls** that need verifiable results
- **Sealed-bid mechanisms** that reveal only aggregate outcomes

## High-level flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Voting Flow                                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  1. Setup Phase                                                     │
│     └── Deploy contract with voting window (start, end)             │
│     └── Voters register (one address = one vote)                    │
│                                                                     │
│  2. Voting Phase (start <= now < end)                               │
│     └── Voter creates encrypted boolean via createEncryptedInput    │
│     └── Voter submits vote with input proof                         │
│     └── Contract updates encrypted tallies using FHE.select         │
│                                                                     │
│  3. Close Phase (now >= end)                                        │
│     └── Anyone calls close() to end voting                          │
│     └── Tallies become publicly decryptable                         │
│                                                                     │
│  4. Reveal Phase                                                    │
│     └── Anyone calls publicDecrypt off-chain                        │
│     └── Submit proof to recordAndVerifyResult                       │
│     └── Clear results stored on-chain after verification            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Code walkthrough

### Contract structure

{% code title="contracts/ConfidentialVoting.sol" lineNumbers="true" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, ebool, euint32, externalEbool } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract ConfidentialVoting is ZamaEthereumConfig {
  struct Proposal {
    euint32 yesCountEnc; // Encrypted yes count
    euint32 noCountEnc; // Encrypted no count
    uint32 yesCount; // Clear yes count (after reveal)
    uint32 noCount; // Clear no count (after reveal)
    uint8 flags; // Bit flags: exists(1), closed(2), recorded(4)
  }

  uint64 private _start;
  uint64 private _end;
  mapping(uint32 proposalId => Proposal) private _proposalOfId;
  mapping(uint32 proposalId => mapping(address => bool)) private _hasVoted;
  // ...
}
```

{% endcode %}

### Casting an encrypted vote

The `vote` function demonstrates the core FHE pattern: accepting encrypted inputs, performing homomorphic computation,
and managing permissions.

{% code title="contracts/ConfidentialVoting.sol" lineNumbers="true" %}

```solidity
function vote(uint32 proposalId, externalEbool voteExternal, bytes calldata inputProof) external {
  if (!_registered[msg.sender]) revert NotRegistered();
  if (block.timestamp < _start || block.timestamp + 1 > _end) revert VotingNotOpen();

  Proposal storage p = _proposalOfId[proposalId];
  if (_hasVoted[proposalId][msg.sender]) revert AlreadyVoted();
  _hasVoted[proposalId][msg.sender] = true;

  // Import the encrypted vote with proof verification
  ebool v = FHE.fromExternal(voteExternal, inputProof);

  // Initialize proposal on first vote
  if ((p.flags & 1) == 0) {
    p.flags |= 1;
    p.yesCountEnc = FHE.asEuint32(0);
    p.noCountEnc = FHE.asEuint32(0);
    FHE.allowThis(p.yesCountEnc);
    FHE.allowThis(p.noCountEnc);
  }

  // Homomorphic conditional counting
  euint32 one = FHE.asEuint32(1);
  euint32 zero = FHE.asEuint32(0);

  // If v is true, add 1 to yes; otherwise add 1 to no
  p.yesCountEnc = FHE.add(p.yesCountEnc, FHE.select(v, one, zero));
  p.noCountEnc = FHE.add(p.noCountEnc, FHE.select(v, zero, one));

  // Grant contract permission on new handles
  FHE.allowThis(p.yesCountEnc);
  FHE.allowThis(p.noCountEnc);

  emit Voted(msg.sender, proposalId, v);
}
```

{% endcode %}

{% hint style="warning" %}
**Why `FHE.select` instead of `if`?**

In FHE, you cannot branch on encrypted values. `FHE.select(condition, a, b)` returns `a` if condition is true, `b`
otherwise—all computed homomorphically without revealing the condition.
{% endhint %}

### Closing and revealing results

{% code title="contracts/ConfidentialVoting.sol" lineNumbers="true" %}

```solidity
function close(uint32 proposalId) external {
  if (block.timestamp < _end) revert VotingNotClosed();

  Proposal storage p = _proposalOfId[proposalId];
  if ((p.flags & 2) != 0) revert ProposalAlreadyClosed();

  p.flags |= 2;

  // Mark tallies as publicly decryptable
  FHE.makePubliclyDecryptable(p.yesCountEnc);
  FHE.makePubliclyDecryptable(p.noCountEnc);

  emit Closed(proposalId, p.yesCountEnc, p.noCountEnc);
}

function recordAndVerifyResult(
  uint32 proposalId,
  bytes calldata abiEncodedClearTallies,
  bytes calldata decryptionProof
) external {
  Proposal storage p = _proposalOfId[proposalId];
  if ((p.flags & 2) == 0) revert VotingNotClosed();
  if ((p.flags & 4) != 0) revert ResultAlreadyRecorded();

  // Verify the KMS decryption proof on-chain
  bytes32[] memory handles = new bytes32[](2);
  handles[0] = euint32.unwrap(p.yesCountEnc);
  handles[1] = euint32.unwrap(p.noCountEnc);
  FHE.checkSignatures(handles, abiEncodedClearTallies, decryptionProof);

  // Decode and store the verified clear values
  (uint32 yesCount, uint32 noCount) = abi.decode(abiEncodedClearTallies, (uint32, uint32));
  p.yesCount = yesCount;
  p.noCount = noCount;
  p.flags |= 4;

  emit ResultRecorded(proposalId, yesCount, noCount);
}
```

{% endcode %}

{% hint style="info" %}
**Public decryption flow:**

1. `close()` marks handles as publicly decryptable via `FHE.makePubliclyDecryptable`
2. Anyone calls `publicDecrypt` off-chain to get clear values + proof
3. `recordAndVerifyResult` verifies the KMS signature via `FHE.checkSignatures`
4. If verification passes, clear values are stored on-chain
{% endhint %}

## Comparison: Traditional vs Confidential Voting

{% tabs %} {% tab title="Traditional Voting" %}

```solidity
contract TransparentVoting {
  mapping(uint32 => uint32) public yesCount;
  mapping(uint32 => uint32) public noCount;
  mapping(address => bool) public hasVoted;

  function vote(uint32 proposalId, bool yes) external {
    require(!hasVoted[msg.sender], "Already voted");
    hasVoted[msg.sender] = true;

    // ❌ Vote is visible to everyone on-chain
    if (yes) {
      yesCount[proposalId]++;
    } else {
      noCount[proposalId]++;
    }
  }
}
```

{% endtab %}

{% tab title="Confidential Voting" %}

```solidity
contract ConfidentialVoting is ZamaEthereumConfig {
  mapping(uint32 => euint32) public yesCountEnc;
  mapping(uint32 => euint32) public noCountEnc;
  mapping(address => bool) public hasVoted;

  function vote(uint32 proposalId, externalEbool voteExternal, bytes calldata inputProof) external {
    require(!hasVoted[msg.sender], "Already voted");
    hasVoted[msg.sender] = true;

    // ✅ Vote remains encrypted
    ebool v = FHE.fromExternal(voteExternal, inputProof);

    euint32 one = FHE.asEuint32(1);
    euint32 zero = FHE.asEuint32(0);

    // ✅ Counting happens homomorphically
    yesCountEnc[proposalId] = FHE.add(yesCountEnc[proposalId], FHE.select(v, one, zero));
    noCountEnc[proposalId] = FHE.add(noCountEnc[proposalId], FHE.select(v, zero, one));

    FHE.allowThis(yesCountEnc[proposalId]);
    FHE.allowThis(noCountEnc[proposalId]);
  }
}
```

{% endtab %} {% endtabs %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags ConfidentialVoting

# Interact
npx hardhat --network localhost confidential-voting:address
npx hardhat --network localhost confidential-voting:signers --count 3
npx hardhat --network localhost confidential-voting:register --signer 1
npx hardhat --network localhost confidential-voting:register --signer 2
npx hardhat --network localhost confidential-voting:vote --signer 1 --proposalid 1 --yes true
npx hardhat --network localhost confidential-voting:vote --signer 2 --proposalid 1 --yes false
npx hardhat --network localhost confidential-voting:close --proposalid 1
npx hardhat --network localhost confidential-voting:reveal-result --proposalid 1
npx hardhat --network localhost confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>
npx hardhat --network localhost confidential-voting:result --proposalid 1
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags ConfidentialVoting
VOTING_DURATION_SECONDS=1800 npx hardhat --network sepolia deploy --tags ConfidentialVoting

# Interact
npx hardhat --network sepolia confidential-voting:address
npx hardhat --network sepolia confidential-voting:signers --count 3
npx hardhat --network sepolia confidential-voting:register --signer 1
npx hardhat --network sepolia confidential-voting:vote --signer 1 --proposalid 1 --yes true
npx hardhat --network sepolia confidential-voting:close --proposalid 1
npx hardhat --network sepolia confidential-voting:reveal-result --proposalid 1
npx hardhat --network sepolia confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>
npx hardhat --network sepolia confidential-voting:result --proposalid 1
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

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

## Anti-patterns & pitfalls

{% hint style="danger" %}
**Common mistake: Input proof sender mismatch**

The input proof is bound to `(contractAddress, userAddress)`. If Alice creates the encrypted input but Bob sends the
transaction, `FHE.fromExternal` will revert.

```solidity
// ❌ This will revert if proof was created for a different sender
ebool v = FHE.fromExternal(voteExternal, inputProof);
```

**Solution:** The wallet signing the transaction must be the same wallet used in
`createEncryptedInput(contract, sender)`.
{% endhint %}

{% hint style="warning" %}
**Common mistake: Forgetting `FHE.allowThis` after FHE operations**

Every FHE operation produces a NEW handle. Without `FHE.allowThis`, the contract loses permission on stored handles.

```solidity
// ❌ Wrong: new handle has no persistent permission
p.yesCountEnc = FHE.add(p.yesCountEnc, FHE.select(v, one, zero));

// ✅ Correct: grant contract permission on the new handle
p.yesCountEnc = FHE.add(p.yesCountEnc, FHE.select(v, one, zero));
FHE.allowThis(p.yesCountEnc);
```

{% endhint %}

{% hint style="info" %}
**Hardhat CLI note**

All task flags must be lowercase. Use `--proposalid`, not `--proposalId`.
{% endhint %}

## Key concepts summary

| Concept                   | Description                                                        |
| ------------------------- | ------------------------------------------------------------------ |
| `externalEbool`           | Encrypted boolean from user input, requires proof verification     |
| `FHE.fromExternal`        | Imports user-provided ciphertext after verifying the input proof   |
| `FHE.select(c, a, b)`     | Homomorphic conditional: returns `a` if `c` is true, `b` otherwise |
| `FHE.allowThis`           | Grants the contract persistent permission on a handle              |
| `makePubliclyDecryptable` | Marks a handle as decryptable by anyone (for result reveal)        |
| `FHE.checkSignatures`     | Verifies KMS decryption proof on-chain                             |

## Next steps

- [Blind Auction](blind-auction.md) — Similar pattern with encrypted bids
- [Dutch Auction](dutch-auction.md) — Time-based price discovery with FHE
- [Input Proofs](../learn/encryption/input-proofs.md) — Deep dive into input proof binding
- [Public Decryption](../learn/decryption/public-decrypt-single.md) — Understanding public decrypt flow
- [Permission System](../learn/permissions/README.md) — ACL patterns in FHEVM
