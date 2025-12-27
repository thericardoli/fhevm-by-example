# ERC7984 Wrapper

> Wrap public ERC20 tokens into confidential ERC7984-style balances, then unwrap back using a two-step public decryption
> flow.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example erc7984-wrapper
```

Then run it:

```bash
npm run create-example erc7984-wrapper ./output/erc7984-wrapper
cd ./output/erc7984-wrapper
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** ERC20 wrapping/unwrapping, public decryption, proof verification, privacy
boundaries
{% endhint %}

## Why Wrap ERC20 to ERC7984?

Most DeFi infrastructure—DEXes, lending protocols, CEX integrations—expects public ERC20 tokens. But you may want to
keep balances confidential within your application.

A wrapper token solves this by creating a **bridge between public and private worlds**:

- **Wrap (deposit)**: Convert public ERC20 into confidential ERC7984
- **Unwrap (withdraw)**: Convert confidential ERC7984 back to public ERC20

This lets you enjoy privacy where you need it while maintaining compatibility with the broader ecosystem.

## The Two Flows

| Operation  | Privacy Impact   | Steps Required  |
| ---------- | ---------------- | --------------- |
| **Wrap**   | Public → Private | 1 step (atomic) |
| **Unwrap** | Private → Public | 2 steps (async) |

{% hint style="warning" %}
**Unwrapping Reveals Privacy**

The unwrap flow requires **public decryption**. The encrypted amount becomes publicly visible on-chain. Design your UX
so users understand what becomes public and when.
{% endhint %}

## How Wrapping Works

Wrapping is straightforward because the ERC20 amount is already public:

```
User ERC20 Balance (public) → Wrapper Contract → User ERC7984 Balance (private)
```

1. User approves the wrapper to spend their ERC20
2. Wrapper pulls ERC20 via `transferFrom`
3. Wrapper mints an equivalent confidential amount to the user

{% code title="Wrap Flow (Single Step)" %}

```solidity
function wrapTo(address to, uint256 underlyingAmount) public {
  // Validate amount is divisible by the conversion rate
  if (underlyingAmount % _rate != 0) revert InvalidUnderlyingAmount(underlyingAmount, _rate);

  uint64 wrappedAmount = uint64(underlyingAmount / _rate);

  // Pull ERC20 from sender
  if (!_underlying.transferFrom(msg.sender, address(this), underlyingAmount)) revert ERC20TransferFailed();

  // Mint confidential balance (public amount → encrypted handle)
  euint64 encrypted = FHE.asEuint64(wrappedAmount);
  _mint(to, encrypted);
}
```

{% endcode %}

## How Unwrapping Works

Unwrapping is more complex because we're going from private → public. The amount must be **decrypted** before we can
release ERC20 tokens.

```
User ERC7984 Balance (private) → Public Decryption → User ERC20 Balance (public)
```

### Step 1: Request Unwrap

The user burns their confidential balance and opts the ciphertext into public decryption:

{% code title="Request Unwrap (Step 1)" %}

```solidity
function requestUnwrap(externalEuint64 encryptedAmount, bytes calldata inputProof) external returns (uint256 unwrapId) {
  euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);

  // Burn the confidential balance
  _burn(msg.sender, amount);

  // Store pending unwrap
  unwrapId = ++_unwrapId;
  _pending[unwrapId] = PendingUnwrap({ user: msg.sender, encryptedAmount: amount, finalized: false });

  // ⚠️ This is the privacy boundary!
  // The ciphertext can now be publicly decrypted
  FHE.makePubliclyDecryptable(amount);
  emit UnwrapRequested(unwrapId, msg.sender, amount);
}
```

{% endcode %}

{% hint style="danger" %}
**Privacy Boundary: `makePubliclyDecryptable`**

Once you call `FHE.makePubliclyDecryptable()`, the amount can be decrypted by anyone with the KMS proof. This is an
irreversible privacy-reducing step.
{% endhint %}

### Step 2: Finalize Unwrap

After obtaining the decryption proof from the KMS, the user finalizes the unwrap:

{% code title="Finalize Unwrap (Step 2)" %}

```solidity
function finalizeUnwrap(
  uint256 unwrapId,
  bytes calldata abiEncodedClearWrappedAmount,
  bytes calldata decryptionProof
) external {
  PendingUnwrap storage u = _pending[unwrapId];
  if (u.user == address(0)) revert InvalidUnwrapId(unwrapId);
  if (u.finalized) revert UnwrapAlreadyFinalized(unwrapId);
  if (u.user != msg.sender) revert NotUnwrapOwner(unwrapId);

  // Verify the decryption proof on-chain
  bytes32[] memory handles = new bytes32[](1);
  handles[0] = euint64.unwrap(u.encryptedAmount);
  FHE.checkSignatures(handles, abiEncodedClearWrappedAmount, decryptionProof);

  // Decode the clear amount and release ERC20
  uint64 clearWrapped = abi.decode(abiEncodedClearWrappedAmount, (uint64));
  uint256 underlyingAmount = uint256(clearWrapped) * uint256(_rate);

  u.finalized = true;
  if (!_underlying.transfer(u.user, underlyingAmount)) revert ERC20TransferFailed();
}
```

{% endcode %}

## Decimals and Conversion Rate

The wrapper uses a fixed 6-decimal system for the confidential token:

```
wrappedAmount (6 decimals) = underlyingAmount / rate
rate = 10^(underlyingDecimals - 6)
```

For example, with an 18-decimal ERC20:

- `rate = 10^12`
- 1 ERC20 token (1e18 base units) = 1,000,000 wrapped tokens (1e6)

{% hint style="warning" %}
**Decimal Requirements**

The underlying ERC20 must have **at least 6 decimals**. Tokens with fewer decimals (like some older tokens) are not
supported by this wrapper.
{% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags ERC7984Wrapper

# Interact
npx hardhat --network localhost wrapper:address
npx hardhat --network localhost wrapper:wrap --amount 10
npx hardhat --network localhost wrapper:erc20-balance
npx hardhat --network localhost wrapper:erc7984-balance
npx hardhat --network localhost wrapper:request-unwrap --amount 4
npx hardhat --network localhost wrapper:pending-unwrap --unwrap-id 1
npx hardhat --network localhost wrapper:finalize-unwrap \
  --unwrap-id 1 \
  --clear-wrapped-amount 4000000 \
  --proof 0x...
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags ERC7984Wrapper

# Interact
npx hardhat --network sepolia wrapper:address
npx hardhat --network sepolia wrapper:wrap --amount 10
npx hardhat --network sepolia wrapper:erc20-balance
npx hardhat --network sepolia wrapper:erc7984-balance
npx hardhat --network sepolia wrapper:request-unwrap --amount 4
npx hardhat --network sepolia wrapper:pending-unwrap --unwrap-id 1
npx hardhat --network sepolia wrapper:finalize-unwrap --unwrap-id 1 --clear-wrapped-amount 4000000 --proof 0x...
```

{% endtab %} {% endtabs %}

## Available Tasks

| Task                      | Parameters                                         | Description                                     |
| ------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| `wrapper:address`         | `--wrapper`, `--token` (optional)                  | Print contract addresses                        |
| `wrapper:wrap`            | `--amount`, `--to` (optional)                      | Deposit ERC20, mint confidential balance        |
| `wrapper:request-unwrap`  | `--amount`                                         | Burn confidential balance, start public decrypt |
| `wrapper:pending-unwrap`  | `--unwrap-id`                                      | Inspect pending unwrap status                   |
| `wrapper:finalize-unwrap` | `--unwrap-id`, `--clear-wrapped-amount`, `--proof` | Verify proof, release ERC20                     |
| `wrapper:erc20-balance`   | `--account` (optional)                             | Read underlying ERC20 balance                   |
| `wrapper:erc7984-balance` | `--account` (optional)                             | Decrypt confidential wrapper balance            |

## Common Pitfalls

{% hint style="danger" %}
**ERC20 Transfer Return Values**

This wrapper expects `transfer()` and `transferFrom()` to return `true` on success. Some non-standard ERC20 tokens
return nothing or have other behaviors. Always test with your specific token.
{% endhint %}

{% hint style="warning" %}
**Amount Not Divisible by Rate**

If your underlying amount isn't divisible by the conversion rate, the transaction will revert. Always ensure amounts are
properly aligned:

```solidity
// ❌ Will revert if underlyingAmount % rate != 0
wrapper.wrap(1234567); // May not be divisible

// ✅ Use amounts divisible by rate
wrapper.wrap(1000000000000); // 1e12 = 1 wrapped token for 18-decimal underlying
```

{% endhint %}

{% hint style="warning" %}
**Proof Must Match Exactly**

When finalizing, the `abiEncodedClearWrappedAmount` must match exactly what the KMS signed. Any mismatch will cause
`FHE.checkSignatures()` to revert.
{% endhint %}

## Key Takeaways

1. **Wrapping is atomic**: Converting public ERC20 to confidential is a single transaction
2. **Unwrapping requires two steps**: Request (burns balance, starts decryption) → Finalize (verifies proof, releases
   ERC20)
3. **Privacy boundary is explicit**: `makePubliclyDecryptable()` marks exactly when privacy is reduced
4. **On-chain proof verification**: `FHE.checkSignatures()` ensures the decrypted amount is authentic

---

**Next:** [Swap ERC7984 to ERC20](swap-erc7984-to-erc20.md) — Learn how to implement a confidential-to-public swap
