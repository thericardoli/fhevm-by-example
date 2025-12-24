# Swap ERC7984 to ERC7984: an atomic swap without public decryption

This example swaps between two confidential ERC7984-style tokens **without revealing the amount**.

The key trick is that the swap can reuse the same ciphertext handle as the “amount” for the output token, as long as it
grants the right ACL permissions.

{% hint style="info" %}
**What you'll learn:**

- How to build a single-step ERC7984 → ERC7984 swap using `confidentialTransferAndCall`
- How to share an encrypted amount handle across contracts with `FHE.allow`
- Why this swap is instant (no KMS/public decrypt) and what constraints it introduces
- How “silent 0 transfers” affect swap correctness in learning-focused ERC7984 implementations
{% endhint %}

## Quickstart

### 1. Generate a standalone repository

```bash
npm run create-example swap-erc7984-to-erc7984 output/swap-erc7984-to-erc7984
```

### 2. Install, compile, and test

```bash
cd output/swap-erc7984-to-erc7984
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
npx hardhat --network anvil deploy --tags SwapERC7984ToERC7984
npx hardhat --network anvil swap-7984:address

# Swap (atomic)
npx hardhat --network anvil swap-7984:swap --amount 3

# Decrypt balances
npx hardhat --network anvil swap-7984:balance-in --account <you>
npx hardhat --network anvil swap-7984:balance-out --account <you>
```

## Contract walkthrough

The swap logic is intentionally tiny: `src/swap-erc7984-to-erc7984/contracts/SwapERC7984ToERC7984.sol`.

### Why this can be 1-step (no public decrypt)

When Alice swaps tokenIn for tokenOut, the input token transfers an encrypted amount **as a handle** into the swap.

The swap never needs to learn the clear amount. Instead, it forwards the same handle as the “amount” for the output
token transfer.

### `onERC7984Received`: receive tokenIn and pay tokenOut

```solidity
if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

// `encryptedAmount` was created in tokenIn; allow tokenOut to use it.
FHE.allow(encryptedAmount, address(_tokenOut));
euint64 paid = _tokenOut.confidentialTransfer(from, encryptedAmount);
emit Swapped(from, paid);
```

There are two separate permission needs in this flow:

1. **The swap must be allowed to hold/use `encryptedAmount`.** In the demo ERC7984 implementation, transfers grant
   `FHE.allow(transferred, to)` to the recipient (`to == swap`), so the swap can safely pass the handle along.
2. **The output token contract must be allowed to _compute_ with `encryptedAmount`.** That is what
   `FHE.allow(encryptedAmount, address(_tokenOut))` provides.

{% hint style="success" %}
This is one of the most useful ERC7984/FHEVM composability patterns: you can build multi-contract flows that keep
amounts encrypted as long as you manage ACL correctly.
{% endhint %}

### Reserve requirements and “silent 0 transfers”

This swap is 1:1 and does not track any pending state. That simplicity comes with a constraint:

- The swap contract must be funded with enough tokenOut.

In the learning-focused ERC7984 used here, a transfer may **silently transfer `0`** (instead of reverting) if the sender
has insufficient balance. That means:

- if the swap is underfunded in tokenOut, the user may receive a 0-value output transfer.
- if the user is underfunded in tokenIn, the swap receives 0 and pays 0.

If you need “revert when underfunded”, you must design an approach that does not branch on secrets (or introduces a
public check / explicit accounting).

## Tests walkthrough

The tests are in `src/swap-erc7984-to-erc7984/test/SwapERC7984ToERC7984.ts`.

### Success cases

#### ✅ Atomic 1:1 swap (no decryption)

The test mints tokenIn to Alice, funds the swap with tokenOut, then performs:

- `tokenA.confidentialTransferAndCall(swap, encAmount, proof, "0x")`

After the transaction, it decrypts both balances and verifies the 1:1 effect.

#### ✅ Multiple swaps accumulate correctly

Two swaps back-to-back (`10` then `20`) demonstrate that the pattern is reusable and stateless.

### Failure cases

#### ❌ Swapping the wrong token reverts at the receiver boundary

If you send tokenOut into the swap (instead of tokenIn), the swap reverts `InvalidToken`. In the demo ERC7984, that
propagates back to the token transfer as `ERC7984ReceiverRejected`.

This is a common integration signal: “the receiver contract rejected the transfer-and-call hook”.

## Hardhat tasks reference

| Task                    | Description                  | Example                                                              |
| ----------------------- | ---------------------------- | -------------------------------------------------------------------- |
| `swap-7984:address`     | Print swap + token addresses | `npx hardhat --network anvil swap-7984:address`                      |
| `swap-7984:swap`        | Execute an atomic 1:1 swap   | `npx hardhat --network anvil swap-7984:swap --amount 3`              |
| `swap-7984:balance-in`  | Decrypt tokenIn balance      | `npx hardhat --network anvil swap-7984:balance-in --account <addr>`  |
| `swap-7984:balance-out` | Decrypt tokenOut balance     | `npx hardhat --network anvil swap-7984:balance-out --account <addr>` |

## Key takeaways

1. **ERC7984 → ERC7984 swaps can stay fully encrypted**: you can forward ciphertext handles instead of decrypting.
2. **ACL is the composability layer**: cross-contract flows work by explicitly granting handle permissions.
3. **No KMS latency**: this swap is atomic because it does not require public decryption.
4. **Reserve correctness still matters**: underfunded swaps can degrade into 0-value transfers in learning-focused
   tokens.
5. **Receiver rejections are an integration boundary**: wrong-token calls fail through `ERC7984ReceiverRejected`.

## Troubleshooting

### "ERC7984ReceiverRejected"

**Cause:** The receiver contract rejected the `confidentialTransferAndCall` hook (in this example, typically because you
sent the wrong token to the swap).

**Solution:** Make sure you swap using the configured `tokenIn` and that you call `confidentialTransferAndCall` into the
swap address.

### "Swap succeeded but I received 0 tokenOut"

**Cause:** The swap was not funded with enough tokenOut, or tokenIn transfer resulted in a 0-value transfer.

**Solution:** Fund the swap contract with tokenOut before swapping, and ensure the sender has enough tokenIn.

## Further reading

- [ERC7984 basic](erc7984-basic.md)
- [Swap ERC7984 to ERC20](swap-erc7984-to-erc20.md) (contrast: why ERC20 introduces a decryption step)
