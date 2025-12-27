# Swap ERC7984 to ERC20

> Exchange confidential ERC7984-style tokens for public ERC20 tokens using a two-step swap with public decryption and
> on-chain proof verification.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example swap-erc7984-to-erc20
```

Then run it:

```bash
npm run create-example swap-erc7984-to-erc20 ./output/swap-erc7984-to-erc20
cd ./output/swap-erc7984-to-erc20
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** Transfer-and-call pattern, IERC7984Receiver, public decryption, proof
verification, privacy boundaries
{% endhint %}

## Why This Pattern?

Many DeFi applications need to convert confidential assets to public ones—for example, withdrawing from a private DEX to
a public exchange. This example shows a **safe, explicit two-step pattern** that makes the privacy boundary crystal
clear:

1. **Request**: User sends confidential tokens, contract opts them into public decryption
2. **Finalize**: User provides proof, contract verifies and pays out public ERC20

The key insight is that **going from private to public necessarily reveals information**. This pattern makes that
revelation explicit and user-controlled.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Swap Flow                                      │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  Step 1: Request Swap                                                   │
│  ┌──────────────┐    confidentialTransferAndCall    ┌────────────────┐  │
│  │   User       │ ──────────────────────────────►   │  Swap Contract │  │
│  │  (ERC7984)   │                                   │                │  │
│  └──────────────┘                                   │  Stores:       │  │
│                                                     │  - user        │  │
│                                                     │  - encrypted   │  │
│                                                     │    amount      │  │
│                                                     │                │  │
│                           makePubliclyDecryptable() │                │  │
│                                                     └────────────────┘  │
│                                                                         │
│  Step 2: Finalize Swap                                                  │
│  ┌──────────────┐       finalizeSwap(proof)         ┌────────────────┐  │
│  │   User       │ ──────────────────────────────►   │  Swap Contract │  │
│  │              │                                   │                │  │
│  │  Receives:   │ ◄──────────────────────────────   │  checkSig +    │  │
│  │  ERC20       │       transfer(user, amount)      │  transfer ERC20│  │
│  └──────────────┘                                   └────────────────┘  │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

## The IERC7984Receiver Pattern

ERC7984 tokens support a "transfer-and-call" pattern similar to ERC721's `safeTransferFrom`. When you call
`confidentialTransferAndCall`, the receiving contract's `onConfidentialTransferReceived` hook is triggered:

{% code title="IERC7984Receiver Implementation" %}

```solidity
function onConfidentialTransferReceived(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (ebool) {
  // Validate caller is the expected token
  if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

  // Store pending swap
  uint256 swapId = ++_swapId;
  _pending[swapId] = PendingSwap({ user: from, encryptedAmount: encryptedAmount, finalized: false });

  // ⚠️ Privacy boundary: amount becomes publicly decryptable
  FHE.makePubliclyDecryptable(encryptedAmount);
  emit SwapRequested(swapId, from, encryptedAmount);

  // Return success to the token contract
  ebool accepted = FHE.asEbool(true);
  FHE.allow(accepted, msg.sender);
  return accepted;
}
```

{% endcode %}

{% hint style="warning" %}
**Validate the Caller**

Always check that `msg.sender` is the expected token contract. Otherwise, anyone could call your hook directly and
potentially exploit your contract.
{% endhint %}

## Step 1: Request Swap

When a user wants to swap, they call `confidentialTransferAndCall` on the ERC7984 token:

```typescript
// From the task: swap-to-erc20:request
const tx = await tokenIn
  .connect(caller)
  [
    "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
  ](swapAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x");
```

This triggers the receiver hook, which:

1. Validates the caller
2. Stores the pending swap with user and encrypted amount
3. Calls `FHE.makePubliclyDecryptable(encryptedAmount)`
4. Emits `SwapRequested` event with the `swapId`

{% hint style="danger" %}
**Privacy Boundary**

The `makePubliclyDecryptable` call is the point of no return for privacy. After this, anyone with the KMS proof can see
the swap amount. Make sure your UX clearly communicates this to users.
{% endhint %}

## Step 2: Finalize Swap

After the request, the user obtains the clear amount and proof from the KMS (off-chain), then calls `finalizeSwap`:

{% code title="Finalize Swap" %}

```solidity
function finalizeSwap(uint256 swapId, bytes calldata abiEncodedClearAmount, bytes calldata decryptionProof) external {
  PendingSwap storage s = _pending[swapId];

  // Validation
  if (s.user == address(0)) revert InvalidSwapId(swapId);
  if (s.finalized) revert SwapAlreadyFinalized(swapId);
  if (s.user != msg.sender) revert NotSwapOwner(swapId);

  // Verify the decryption proof on-chain
  bytes32[] memory handles = new bytes32[](1);
  handles[0] = euint64.unwrap(s.encryptedAmount);
  FHE.checkSignatures(handles, abiEncodedClearAmount, decryptionProof);

  // Decode and pay out
  uint64 clear = abi.decode(abiEncodedClearAmount, (uint64));
  s.finalized = true;

  // 1:1 payout
  _tokenOut.transfer(msg.sender, uint256(clear));
  emit Swapped(swapId, msg.sender, clear);
}
```

{% endcode %}

The key security check is `FHE.checkSignatures()`, which verifies:

- The proof was signed by the KMS
- The proof corresponds to the stored encrypted amount handle
- The clear amount matches what the KMS decrypted

## Contracts

| File                      | Description                                   |
| ------------------------- | --------------------------------------------- |
| `SwapERC7984ToERC20.sol`  | Swap contract implementing `IERC7984Receiver` |
| `ExampleERC7984Token.sol` | Confidential input token (tokenIn)            |
| `ExamplePaymentERC20.sol` | Mintable ERC20 output token (tokenOut)        |

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags SwapERC7984ToERC20

# Interact
npx hardhat --network localhost swap-to-erc20:address
npx hardhat --network localhost swap-to-erc20:mint-out --amount 1000
npx hardhat --network localhost swap-to-erc20:mint-in --amount 100
npx hardhat --network localhost swap-to-erc20:request --amount 7
npx hardhat --network localhost swap-to-erc20:pending --swap-id 1
npx hardhat --network localhost swap-to-erc20:finalize \
  --swap-id 1 \
  --clear-amount 7 \
  --proof 0x...
npx hardhat --network localhost swap-to-erc20:balance-in
npx hardhat --network localhost swap-to-erc20:balance-out
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags SwapERC7984ToERC20

# Interact
npx hardhat --network sepolia swap-to-erc20:address
npx hardhat --network sepolia swap-to-erc20:mint-out --amount 1000
npx hardhat --network sepolia swap-to-erc20:mint-in --amount 100
npx hardhat --network sepolia swap-to-erc20:request --amount 7
npx hardhat --network sepolia swap-to-erc20:pending --swap-id 1
npx hardhat --network sepolia swap-to-erc20:finalize --swap-id 1 --clear-amount 7 --proof 0x...
npx hardhat --network sepolia swap-to-erc20:balance-in
npx hardhat --network sepolia swap-to-erc20:balance-out
```

{% endtab %} {% endtabs %}

## Available Tasks

| Task                        | Parameters                                | Description                         |
| --------------------------- | ----------------------------------------- | ----------------------------------- |
| `swap-to-erc20:address`     | `--swap`, `--tokenIn`, `--tokenOut` (opt) | Print contract addresses            |
| `swap-to-erc20:mint-in`     | `--amount`, `--to` (optional)             | Mint ERC7984 tokenIn                |
| `swap-to-erc20:mint-out`    | `--amount`, `--to` (optional)             | Mint ERC20 tokenOut (fund swap)     |
| `swap-to-erc20:request`     | `--amount`                                | Step 1: send ERC7984, start decrypt |
| `swap-to-erc20:pending`     | `--swap-id`                               | Inspect pending swap                |
| `swap-to-erc20:finalize`    | `--swap-id`, `--clear-amount`, `--proof`  | Step 2: verify proof, receive ERC20 |
| `swap-to-erc20:balance-in`  | `--account` (optional)                    | Decrypt ERC7984 balance             |
| `swap-to-erc20:balance-out` | `--account` (optional)                    | Read ERC20 balance                  |

## Common Pitfalls

{% hint style="danger" %}
**Swap Contract Not Funded**

The swap contract must hold enough ERC20 (tokenOut) to pay out swaps. If unfunded, `finalizeSwap` will revert when
trying to transfer.

```bash
# Always fund before users can swap
npx hardhat --network localhost swap-to-erc20:mint-out --amount 10000
```

{% endhint %}

{% hint style="warning" %}
**Proof Must Match Exactly**

The `abiEncodedClearAmount` must be ABI-encoded exactly as the KMS signed it:

```solidity
// ✅ Correct: ABI encode as uint64
bytes memory encoded = abi.encode(uint64(clearAmount));

// ❌ Wrong: different encoding
bytes memory wrong = abi.encode(uint256(clearAmount));
```

{% endhint %}

{% hint style="warning" %}
**Only Swap Owner Can Finalize**

The contract checks `s.user != msg.sender`. Only the user who requested the swap can finalize it. This prevents
front-running attacks.
{% endhint %}

## Key Takeaways

1. **Transfer-and-call enables composability**: `confidentialTransferAndCall` + `IERC7984Receiver` creates composable
   token flows
2. **Two-step pattern makes privacy explicit**: Request → Finalize clearly separates the privacy boundary
3. **On-chain proof verification**: `FHE.checkSignatures()` ensures the decrypted amount is authentic
4. **Always validate callers**: Check `msg.sender` in receiver hooks to prevent exploitation

---

**Next:** [Swap ERC7984 to ERC7984](swap-erc7984-to-erc7984.md) — Learn how to implement an atomic
confidential-to-confidential swap
