# Swap ERC7984 to ERC7984

> Atomic 1:1 swap between two confidential ERC7984-style tokens without any public decryption—the encrypted amount stays
> confidential end-to-end.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example swap-erc7984-to-erc7984
```

Then run it:

```bash
npm run create-example swap-erc7984-to-erc7984 ./output/swap-erc7984-to-erc7984
cd ./output/swap-erc7984-to-erc7984
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** Atomic swaps, handle sharing with `FHE.allow()`, transfer-and-call
pattern, privacy-preserving token exchanges
{% endhint %}

## Why This Pattern?

If **both sides** of a swap are confidential, you don't need to reveal anything. The swap amount can stay encrypted
throughout the entire flow:

| Swap Type             | Privacy Impact        | Complexity          |
| --------------------- | --------------------- | ------------------- |
| ERC7984 → ERC20       | Amount revealed       | 2 steps             |
| **ERC7984 → ERC7984** | **Privacy preserved** | **1 step (atomic)** |

This is the **simplest and most private** swap pattern. No decryption, no proofs, no asynchronous finalization—just an
atomic exchange of encrypted values.

## The Key Insight: Handle Sharing

In FHEVM, an encrypted value is represented by a **handle** (a `bytes32` identifier). By default, only the contract that
created or received the handle can use it. But with `FHE.allow()`, you can grant another address permission to use the
same handle:

```solidity
// Allow tokenOut to use the encryptedAmount handle
FHE.allow(encryptedAmount, address(_tokenOut));

// Now tokenOut can use encryptedAmount for its transfer
_tokenOut.confidentialTransfer(user, encryptedAmount);
```

This is what makes atomic confidential-to-confidential swaps possible.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     Atomic Swap Flow (Single Transaction)               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌──────────────┐    confidentialTransferAndCall    ┌────────────────┐  │
│  │   User       │ ──────────────────────────────►   │  Swap Contract │  │
│  │  (tokenIn)   │                                   │                │  │
│  └──────────────┘                                   │                │  │
│                                                     │  1. Receive    │  │
│                                                     │     tokenIn    │  │
│                                                     │                │  │
│                                                     │  2. FHE.allow  │  │
│                                                     │     to tokenOut│  │
│                                                     │                │  │
│                                                     │  3. Transfer   │  │
│                                                     │     tokenOut   │  │
│                                                     └────────────────┘  │
│                                                            │            │
│  ┌──────────────┐                                          │            │
│  │   User       │ ◄────────────────────────────────────────┘            │
│  │  (tokenOut)  │    confidentialTransfer(user, encryptedAmount)        │
│  └──────────────┘                                                       │
│                                                                         │
│  ✅ Amount stays encrypted throughout!                                  │
└─────────────────────────────────────────────────────────────────────────┘
```

## How It Works

The swap contract implements `IERC7984Receiver.onConfidentialTransferReceived`:

{% code title="SwapERC7984ToERC7984.sol" lineNumbers="true" %}

```solidity
function onConfidentialTransferReceived(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (ebool) {
  operator;
  data;

  // 1. Validate caller is the expected tokenIn
  if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

  // 2. Allow tokenOut to use the encrypted amount
  //    This is the key step for handle sharing!
  FHE.allow(encryptedAmount, address(_tokenOut));

  // 3. Transfer tokenOut to the user using the SAME encrypted amount
  euint64 paid = _tokenOut.confidentialTransfer(from, encryptedAmount);

  emit Swapped(from, paid);

  // 4. Return success to tokenIn
  ebool accepted = FHE.asEbool(true);
  FHE.allow(accepted, msg.sender);
  return accepted;
}
```

{% endcode %}

Let's break down each step:

### Step 1: Validate Caller

```solidity
if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);
```

Only the expected tokenIn should trigger this hook. Without this check, an attacker could call the function directly.

### Step 2: Handle Sharing with `FHE.allow()`

```solidity
FHE.allow(encryptedAmount, address(_tokenOut));
```

This is the magic that enables atomic swaps. The `encryptedAmount` handle was created by tokenIn. By calling
`FHE.allow()`, we grant tokenOut permission to use the same handle for its transfer.

{% hint style="info" %}
**Why Handle Sharing Works**

In FHEVM, handles are just identifiers pointing to ciphertexts. Multiple contracts can reference the same ciphertext if
they have permission. `FHE.allow()` grants that permission.
{% endhint %}

### Step 3: Transfer TokenOut

```solidity
euint64 paid = _tokenOut.confidentialTransfer(from, encryptedAmount);
```

Now tokenOut can use `encryptedAmount` directly. The user receives tokenOut with the same encrypted amount they sent in
tokenIn.

### Step 4: Return Success

```solidity
ebool accepted = FHE.asEbool(true);
FHE.allow(accepted, msg.sender);
return accepted;
```

The return value must also have permission granted back to tokenIn, which checks the result.

## Contracts

| File                       | Description                                          |
| -------------------------- | ---------------------------------------------------- |
| `SwapERC7984ToERC7984.sol` | Atomic swap contract implementing `IERC7984Receiver` |
| `ExampleERC7984Token.sol`  | Used for both tokenIn and tokenOut                   |

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags SwapERC7984ToERC7984

# Interact
npx hardhat --network localhost swap-7984:address
npx hardhat --network localhost swap-7984:mint-in --amount 100
npx hardhat --network localhost swap-7984:mint-out --amount 100
npx hardhat --network localhost swap-7984:balance-in
npx hardhat --network localhost swap-7984:balance-out
npx hardhat --network localhost swap-7984:swap --amount 3
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags SwapERC7984ToERC7984

# Interact
npx hardhat --network sepolia swap-7984:address
npx hardhat --network sepolia swap-7984:mint-in --amount 100
npx hardhat --network sepolia swap-7984:mint-out --amount 100
npx hardhat --network sepolia swap-7984:balance-in
npx hardhat --network sepolia swap-7984:balance-out
npx hardhat --network sepolia swap-7984:swap --amount 3
```

{% endtab %} {% endtabs %}

## Available Tasks

| Task                    | Parameters                                | Description                        |
| ----------------------- | ----------------------------------------- | ---------------------------------- |
| `swap-7984:address`     | `--swap`, `--tokenIn`, `--tokenOut` (opt) | Print contract addresses           |
| `swap-7984:mint-in`     | `--amount`, `--to` (optional)             | Mint tokenIn                       |
| `swap-7984:mint-out`    | `--amount`, `--to` (optional)             | Mint tokenOut (fund swap contract) |
| `swap-7984:swap`        | `--amount`                                | Execute atomic 1:1 swap            |
| `swap-7984:balance-in`  | `--account` (optional)                    | Decrypt tokenIn balance            |
| `swap-7984:balance-out` | `--account` (optional)                    | Decrypt tokenOut balance           |

## Common Pitfalls

{% hint style="danger" %}
**Forgetting `FHE.allow()`**

If you don't call `FHE.allow(encryptedAmount, address(_tokenOut))`, the tokenOut contract won't have permission to use
the handle. The transfer will fail.

```solidity
// ❌ Wrong: tokenOut can't use encryptedAmount
_tokenOut.confidentialTransfer(from, encryptedAmount);

// ✅ Correct: first allow, then transfer
FHE.allow(encryptedAmount, address(_tokenOut));
_tokenOut.confidentialTransfer(from, encryptedAmount);
```

{% endhint %}

{% hint style="warning" %}
**Swap Contract Not Funded**

The swap contract must hold enough tokenOut. Some ERC7984 implementations may "silently fail" by transferring 0 instead
of reverting on insufficient balance. Always fund the swap contract before users try to swap.
{% endhint %}

{% hint style="warning" %}
**Wrong Token Calling**

The hook only accepts calls from tokenIn. If you configure the wrong token address or deploy with swapped parameters,
swaps will fail.
{% endhint %}

## Comparing Swap Patterns

| Aspect         | ERC7984 → ERC20        | ERC7984 → ERC7984      |
| -------------- | ---------------------- | ---------------------- |
| Privacy        | Amount revealed        | Amount stays encrypted |
| Steps          | 2 (request + finalize) | 1 (atomic)             |
| Requires proof | Yes                    | No                     |
| Complexity     | Higher                 | Lower                  |
| Use case       | Exit to public DeFi    | Private DEX, OTC swaps |

## Key Takeaways

1. **Handle sharing enables privacy**: `FHE.allow()` lets multiple contracts use the same ciphertext
2. **Atomic swaps preserve privacy**: No decryption needed means the amount never becomes public
3. **Simpler is better**: When both sides are confidential, use this pattern over the two-step flow
4. **Always validate callers**: Check `msg.sender` in receiver hooks

---

**Next:** [Confidential Vesting](confidential-vesting.md) — Learn how to implement private vesting schedules
