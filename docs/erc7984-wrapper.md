# ERC7984 wrapper: bridging a confidential token to public ERC20

This example shows a practical (but privacy-reducing) bridge between:

- a confidential ERC7984-style token (encrypted balances and transfers), and
- a public ERC20 representation (plain `balanceOf`, public transfers).

The wrapper intentionally **reveals amounts** when moving from the confidential world to ERC20, because ERC20 requires
public accounting.

{% hint style="info" %}
**What you'll learn:**

- Why wrapping ERC7984 → ERC20 requires a public decryption step
- How to implement an ERC7984 “transfer-and-call” receiver (`onERC7984Received`)
- How to safely finalize a wrap using `FHE.checkSignatures` (public decryption proof)
- What privacy you lose when you introduce a public wrapper
{% endhint %}

## Quickstart

### 1. Generate a standalone repository

```bash
npm run create-example erc7984-wrapper output/erc7984-wrapper
```

### 2. Install, compile, and test

```bash
cd output/erc7984-wrapper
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
npx hardhat --network anvil deploy --tags ERC7984Wrapper
npx hardhat --network anvil wrapper:address

# Step 1: request wrap (creates a pending wrapId)
npx hardhat --network anvil wrapper:request-wrap --amount 10

# Step 2: finalize wrap (requires a clear amount + KMS proof)
npx hardhat --network anvil wrapper:finalize-wrap --wrap-id 1 --clear-amount 10 --proof 0x...

# Optional: unwrap back to ERC7984
npx hardhat --network anvil wrapper:unwrap --amount 4
```

{% hint style="warning" %}
In the mock test environment, the test suite uses `fhevm.publicDecrypt(...)` to produce a
proof automatically.

In a real environment, you need to fetch a decryption proof from the KMS flow used by your deployment/tooling.
{% endhint %}

## Contract walkthrough

The wrapper is `src/erc7984-wrapper/contracts/ERC7984ToERC20Wrapper.sol`.

### The core idea: ERC20 needs clear amounts

When you wrap ERC7984 → ERC20, you must mint an ERC20 amount. That means the amount must be **known in clear** at wrap
finalization time.

This example does that by:

1. receiving an encrypted amount via `confidentialTransferAndCall(...)`
2. marking that ciphertext as publicly decryptable (`FHE.makePubliclyDecryptable`)
3. later verifying a public decryption proof and minting ERC20

### Step 1: request wrap via the ERC7984 receiver hook

The wrapper receives tokens through `onERC7984Received(...)`:

```solidity
function onERC7984Received(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (bytes4) {
  if (msg.sender != address(_token)) revert InvalidToken(msg.sender);

  uint256 wrapId = ++_wrapId;
  _pending[wrapId] = PendingWrap({ user: from, encryptedAmount: encryptedAmount, finalized: false });

  FHE.makePubliclyDecryptable(encryptedAmount);
  emit WrapRequested(wrapId, from, encryptedAmount);
  return IERC7984Receiver.onERC7984Received.selector;
}
```

Key points:

- You must transfer into the wrapper with `confidentialTransferAndCall(...)` so the hook runs.
- The wrapper stores the encrypted handle in `_pending[wrapId]`.
- The wrapper **explicitly opts in to public decryption** for that handle.

{% hint style="danger" %}
By design, `FHE.makePubliclyDecryptable(encryptedAmount)` is a privacy downgrade: once a valid
proof exists, the clear amount can be revealed on-chain.

Only use this pattern if your application accepts that wrapped amounts become public.
{% endhint %}

### Step 2: finalize wrap with a public decryption proof

Finalization verifies `(clear amount, proof)` against the stored handle, then mints ERC20:

```solidity
handles[0] = euint64.unwrap(w.encryptedAmount);
FHE.checkSignatures(handles, abiEncodedClearAmount, decryptionProof);

uint64 clear = abi.decode(abiEncodedClearAmount, (uint64));
_mint(msg.sender, uint256(clear));
```

Two safety properties are worth calling out:

- Only the original user can finalize: `if (w.user != msg.sender) revert NotWrapOwner(wrapId);`
- Finalization is one-shot: `WrapAlreadyFinalized(wrapId)`

### Unwrap: burn ERC20 and transfer back ERC7984

Unwrapping is intentionally simple:

```solidity
_burn(msg.sender, uint256(clearAmount));
euint64 encrypted = FHE.asEuint64(clearAmount);
_token.confidentialTransfer(msg.sender, encrypted);
```

{% hint style="warning" %}
Unwrap takes a **clear** `clearAmount`, so the unwrap amount is public in the transaction.

This is expected: you are moving _from_ public ERC20 back _into_ an encrypted balance representation, not preserving
confidentiality across the entire flow.
{% endhint %}

## Tests walkthrough

The tests are in `src/erc7984-wrapper/test/ERC7984Wrapper.ts`.

### Success cases

#### ✅ Wrap: request + finalize

The test performs the full 2-step flow and asserts:

- `pendingWrap(1)` stores the correct user and handle
- `finalizeWrap(...)` mints ERC20 to the user
- the underlying ERC7984 balance decreases accordingly

#### ✅ Unwrap: burn ERC20 and credit ERC7984

After wrapping, the test unwrapped `4` and checks:

- ERC20 balance decreases by `4`
- ERC7984 confidential balance increases by `4` (after user decryption)

### Failure cases

#### ❌ Finalize by a non-owner reverts

Bob cannot finalize Alice’s wrap:

```typescript
await expect(wrapper.connect(bob).finalizeWrap(1, clear, proof)).to.be.revertedWithCustomError(wrapper, "NotWrapOwner");
```

#### ❌ Double finalize reverts

Finalizing the same `wrapId` twice reverts with `WrapAlreadyFinalized`.

## Hardhat tasks reference

| Task                      | Description                                                   | Example                                                                                         |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `wrapper:address`         | Print wrapper + token addresses                               | `npx hardhat --network anvil wrapper:address`                                                   |
| `wrapper:request-wrap`    | Step 1: transfer ERC7984 into wrapper (emits `WrapRequested`) | `npx hardhat --network anvil wrapper:request-wrap --amount 10`                                  |
| `wrapper:pending-wrap`    | Inspect a pending wrap entry                                  | `npx hardhat --network anvil wrapper:pending-wrap --wrap-id 1`                                  |
| `wrapper:finalize-wrap`   | Step 2: finalize with clear amount + proof                    | `npx hardhat --network anvil wrapper:finalize-wrap --wrap-id 1 --clear-amount 10 --proof 0x...` |
| `wrapper:erc20-balance`   | Read ERC20 balance                                            | `npx hardhat --network anvil wrapper:erc20-balance --account <addr>`                            |
| `wrapper:erc7984-balance` | Decrypt ERC7984 balance for an account                        | `npx hardhat --network anvil wrapper:erc7984-balance --account <addr>`                          |
| `wrapper:unwrap`          | Burn ERC20 and credit ERC7984                                 | `npx hardhat --network anvil wrapper:unwrap --amount 4`                                         |

## Key takeaways

1. **ERC7984 → ERC20 requires disclosure**: to mint ERC20, you must know the wrapped amount in clear.
2. **Transfer-and-call is a clean “deposit” primitive**: `onERC7984Received` turns a transfer into an application event.
3. **Finalize must bind proof to the original ciphertext**: `FHE.checkSignatures` ties `(handle, clear value, proof)`
   together.
4. **Ownership checks matter even with valid proofs**: `NotWrapOwner` prevents others from finalizing your wrap.
5. **This is a privacy trade-off**: wrapping introduces a public surface area—design your UX and threat model
   accordingly.

## Troubleshooting

### "InvalidToken"

**Cause:** Something other than the underlying ERC7984 token called `onERC7984Received`.

**Solution:** Always call the wrapper through the token’s `confidentialTransferAndCall(...)` entry point.

### "NotWrapOwner"

**Cause:** You tried to finalize a wrap from a different address than the original depositor.

**Solution:** Finalize from the same account that performed the request-wrap transfer.

### "I have a wrapId but can't finalize on a real network"

**Cause:** The `wrapper:finalize-wrap` task expects a decryption proof string (`--proof 0x...`). In tests, the mock
runtime generates it automatically.

**Solution:** Integrate a KMS decryption workflow (or your environment’s equivalent) that can produce a proof for the
publicly decryptable handle.

## Further reading

- [ERC7984 basic](erc7984-basic.md) (confidential token mechanics)
- [Public decrypt pitfalls](anti-patterns/05-public-decrypt-pitfalls.md) (why public decryption is dangerous)
