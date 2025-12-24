# Swap ERC7984 to ERC20: a 2-step “decrypt then pay” swap

This example implements a minimal swap that exchanges:

- **tokenIn**: a confidential ERC7984-style token (encrypted amounts), for
- **tokenOut**: a public ERC20 token (clear balances and transfers).

The swap is **two-step** because the contract must learn the encrypted amount (in clear) before it can pay ERC20.

{% hint style="info" %}
**What you'll learn:**

- How to implement a 2-step swap driven by the ERC7984 transfer-and-call hook
- How public decryption proofs gate an ERC20 payout (`FHE.checkSignatures`)
- Why swap contracts must be pre-funded with ERC20 reserves
- What security and UX trade-offs appear when you swap into public tokens
{% endhint %}

## Quickstart

### 1. Generate a standalone repository

```bash
npm run create-example swap-erc7984-to-erc20 output/swap-erc7984-to-erc20
```

### 2. Install, compile, and test

```bash
cd output/swap-erc7984-to-erc20
npm install
npm run compile
npm run test
npm run lint
```

### 3. Run Hardhat tasks (optional)

```bash
# Terminal A
npx hardhat node

# Terminal B
npx hardhat --network anvil deploy --tags SwapERC7984ToERC20
npx hardhat --network anvil swap-to-erc20:address

# Step 1: request swap (creates swapId)
npx hardhat --network anvil swap-to-erc20:request --amount 7
npx hardhat --network anvil swap-to-erc20:pending --swap-id 1

# Step 2: finalize swap (requires a clear amount + KMS proof)
npx hardhat --network anvil swap-to-erc20:finalize --swap-id 1 --clear-amount 7 --proof 0x...

# Inspect balances
npx hardhat --network anvil swap-to-erc20:balance-in --account <you>
npx hardhat --network anvil swap-to-erc20:balance-out --account <you>
```

## Contract walkthrough

The swap logic is in `src/swap-erc7984-to-erc20/contracts/SwapERC7984ToERC20.sol`.

### Step 1: request swap (deposit tokenIn)

The swap contract acts as an ERC7984 receiver:

```solidity
function onERC7984Received(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (bytes4) {
  if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

  uint256 swapId = ++_swapId;
  _pending[swapId] = PendingSwap({ user: from, encryptedAmount: encryptedAmount, finalized: false });

  FHE.makePubliclyDecryptable(encryptedAmount);
  emit SwapRequested(swapId, from, encryptedAmount);
  return IERC7984Receiver.onERC7984Received.selector;
}
```

This step:

- records the encrypted handle in `_pending[swapId]`
- opts in to public decryption for later finalization

{% hint style="danger" %}
Requesting a swap makes the encrypted amount eligible for public decryption.

This is necessary to pay ERC20, but it means the swap amount can become public at finalization.
{% endhint %}

### Step 2: finalize swap (verify proof, pay tokenOut)

Finalization checks `(handle, clear amount, proof)` and then transfers ERC20:

```solidity
handles[0] = euint64.unwrap(s.encryptedAmount);
FHE.checkSignatures(handles, abiEncodedClearAmount, decryptionProof);

uint64 clear = abi.decode(abiEncodedClearAmount, (uint64));
_tokenOut.transfer(msg.sender, uint256(clear));
```

Two important properties:

- Only the requester can finalize: `NotSwapOwner`
- Finalization is one-shot: `SwapAlreadyFinalized`

### Reserves: the contract must hold tokenOut

The swap pays out using `_tokenOut.transfer(...)`. If the swap contract does not have enough ERC20 balance, finalization
fails (depending on the ERC20 implementation).

In this example, the tests explicitly fund the swap by minting to `swapAddr` before finalization.

{% hint style="warning" %}
This demo has no pricing, slippage, expiry, or partial fills. It is a fixed 1:1 payout with 6
decimals.

Treat it as a minimal “proof-gated payout” building block, not a production swap.
{% endhint %}

## Tests walkthrough

The tests are in `src/swap-erc7984-to-erc20/test/SwapERC7984ToERC20.ts`.

### Success cases

#### ✅ Request + finalize (with reserves)

The test flow:

1. mint tokenIn (ERC7984) to Alice
2. mint tokenOut (ERC20) to the swap contract (reserves)
3. request swap via `confidentialTransferAndCall`
4. finalize using a proof from `fhevm.publicDecrypt(...)` (mock environment)
5. assert Alice receives the ERC20 payout and her ERC7984 balance decreases

### Failure cases

#### ❌ Finalize by a non-owner reverts

Bob cannot finalize Alice’s swap (`NotSwapOwner`).

#### ❌ Double finalize reverts

Finalizing the same `swapId` twice reverts with `SwapAlreadyFinalized`.

## Hardhat tasks reference

| Task                        | Description                                   | Example                                                                                         |
| --------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `swap-to-erc20:address`     | Print swap + token addresses                  | `npx hardhat --network anvil swap-to-erc20:address`                                             |
| `swap-to-erc20:request`     | Step 1: deposit ERC7984 and create a `swapId` | `npx hardhat --network anvil swap-to-erc20:request --amount 7`                                  |
| `swap-to-erc20:pending`     | Inspect a pending swap entry                  | `npx hardhat --network anvil swap-to-erc20:pending --swap-id 1`                                 |
| `swap-to-erc20:finalize`    | Step 2: finalize with clear amount + proof    | `npx hardhat --network anvil swap-to-erc20:finalize --swap-id 1 --clear-amount 7 --proof 0x...` |
| `swap-to-erc20:balance-in`  | Decrypt tokenIn (ERC7984) balance             | `npx hardhat --network anvil swap-to-erc20:balance-in --account <addr>`                         |
| `swap-to-erc20:balance-out` | Read tokenOut (ERC20) balance                 | `npx hardhat --network anvil swap-to-erc20:balance-out --account <addr>`                        |

## Key takeaways

1. **Swapping into ERC20 requires disclosure**: the contract needs a clear amount to pay a public token.
2. **Transfer-and-call is a clean “deposit with metadata” primitive**: it makes the request step a single call.
3. **Proof verification must bind to the ciphertext handle**: `FHE.checkSignatures` prevents “fake clear amounts”.
4. **Reserves are part of correctness**: if the swap lacks ERC20 balance, finalization cannot pay out.
5. **This is a minimal building block**: add pricing, expiry, cancellations, and more rigorous accounting for
   production.

## Troubleshooting

### "NotSwapOwner"

**Cause:** You attempted to finalize a swap from a different address than the requester.

**Solution:** Finalize from the same account that executed the request step.

### "Finalize fails because tokenOut transfer reverts"

**Cause:** The swap contract is not funded with enough ERC20 reserves.

**Solution:** Mint/transfer ERC20 to the swap contract before finalization.

## Further reading

- [ERC7984 wrapper](erc7984-wrapper.md) (another 2-step “decrypt then mint” pattern)
- [Public decrypt pitfalls](anti-patterns/05-public-decrypt-pitfalls.md)
