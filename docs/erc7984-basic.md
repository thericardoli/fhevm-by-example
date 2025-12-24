# ERC7984 basic: a minimal confidential fungible token

This example implements a **learning-focused ERC7984-style confidential fungible token** on FHEVM.

Unlike ERC20, balances and transfer amounts are encrypted (`euint64`). The token updates balances with homomorphic
operations and uses the FHEVM ACL to control who can _use_ a ciphertext handle (including who can decrypt it off-chain
with `userDecrypt`).

{% hint style="info" %}
**What you'll learn:**

- How an ERC7984-style token stores encrypted balances and total supply (`euint64`)
- How to transfer encrypted amounts using `FHE.fromExternal()` and input proofs
- How to reason about “insufficient balance” without branching (using `FHE.select`)
- How an operator pattern works when amounts are encrypted (and why it uses ACL checks)
{% endhint %}

## Quickstart

### 1. Generate a standalone repository

From the generator repo root:

```bash
npm run create-example erc7984-basic output/erc7984-basic
```

### 2. Install, compile, and test

```bash
cd output/erc7984-basic
npm install
npm run compile
npm run test
npm run lint
```

### 3. Run Hardhat tasks (optional)

```bash
# Terminal A: start a local node
npx hardhat node

# Terminal B: deploy
npx hardhat --network anvil deploy --tags ERC7984Basic

# Mint / transfer / decrypt balances
npx hardhat --network anvil erc7984:mint --to <alice> --amount 100
npx hardhat --network anvil erc7984:transfer --to <bob> --amount 30
npx hardhat --network anvil erc7984:balance --account <alice>
```

## Contract walkthrough

This walkthrough focuses on the FHEVM-specific parts in `src/erc7984-basic/contracts/ERC7984.sol`.

### Encrypted balances and operators

Balances and supply are ciphertext handles:

```solidity
mapping(address holder => euint64 balance) private _balances;
euint64 private _totalSupply;
```

Operators are **time-limited**:

```solidity
mapping(address holder => mapping(address operator => uint48)) private _operators;

function isOperator(address holder, address spender) public view returns (bool) {
    return holder == spender || block.timestamp < _operators[holder][spender];
}
```

This is similar to “approval” semantics, but (intentionally) simplified for teaching. You still need ACL checks when an
operator uses ciphertext handles (next section).

### `confidentialTransfer(...)`: encrypted inputs + input proofs

The “external encrypted input” overload uses `FHE.fromExternal()`:

```solidity
function confidentialTransfer(
  address to,
  externalEuint64 encryptedAmount,
  bytes calldata inputProof
) external returns (euint64 transferred) {
  return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
}
```

You should treat `encryptedAmount` as _untrusted_ until it is converted with a valid `inputProof` (see the
[Input proofs](input-proof/README.md) chapter for the security model).

{% hint style="warning" %}
If you try to pass a ciphertext handle that you did not encrypt for this `(contract, sender)` pair,
`FHE.fromExternal()` will fail proof verification.
{% endhint %}

### `confidentialTransfer(to, euint64 amount)`: ACL-gated handle usage

The “handle” overload requires that the caller is allowed to use that handle:

```solidity
if (!FHE.isAllowed(amount, msg.sender)) {
    revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
}
```

This is the critical difference from ERC20: **knowing a handle is never sufficient**.

### `_update(...)`: insufficient balance without branching

In a normal ERC20, “insufficient balance” reverts. Here, the contract avoids branching on a secret by computing:

1. `ok = (amount <= fromBalance)` with `FHE.le`
2. `newFromBalance = ok ? (fromBalance - amount) : fromBalance`
3. `transferred = ok ? amount : 0`

```solidity
ebool ok = FHE.le(amount, fromBal);
euint64 newFromBal = FHE.select(ok, FHE.sub(fromBal, amount), fromBal);
transferred = FHE.select(ok, amount, FHE.asEuint64(0));
```

{% hint style="warning" %}
This example **does not revert** on insufficient balance: it transfers `0` and leaves
balances unchanged.

That behavior is easy to test and reason about, but it is not an ERC20-equivalent UX. If you need “revert on
insufficient balance”, you must design a pattern that does not branch on a secret (or uses a public check).
{% endhint %}

### ACL: making future operations and decryptions possible

After every operation that produces a new ciphertext (supply, balances, `transferred`), the contract persists and grants
permissions:

```solidity
FHE.allowThis(newToBal);
FHE.allow(newToBal, to);
```

Refer to [Access control](access-control.md) for a deeper explanation of persistent vs transient permissions and common
mistakes.

### `confidentialTransferAndCall(...)`: token + hook

The `*AndCall` functions transfer tokens and then call `onERC7984Received(...)` if the receiver is a contract:

```solidity
try IERC7984Receiver(to).onERC7984Received(operator, from, encryptedAmount, data) returns (bytes4 retval) {
    if (retval != IERC7984Receiver.onERC7984Received.selector) revert ERC7984ReceiverRejected(to);
} catch {
    revert ERC7984ReceiverRejected(to);
}
```

Use this when you want “transfer + application logic” in one transaction, with the encrypted amount passed as a handle.

### Public disclosure helpers (demo only)

`requestDiscloseEncryptedAmount()` marks a handle as publicly decryptable, and `discloseEncryptedAmount()` verifies the
KMS proof and emits the clear value:

```solidity
FHE.makePubliclyDecryptable(encryptedAmount);
FHE.checkSignatures(handles, abiEncodedCleartext, decryptionProof);
emit AmountDisclosed(encryptedAmount, cleartextAmount);
```

{% hint style="danger" %}
Public decryption is almost always a privacy leak.

If you need to reveal amounts, prefer **selective disclosure** to specific parties. See
[Public decrypt pitfalls](anti-patterns/05-public-decrypt-pitfalls.md).
{% endhint %}

## Tests walkthrough

The test suite is `src/erc7984-basic/test/ERC7984Basic.ts`.

### Success cases

#### ✅ Mint to an account and decrypt balance

This test mints an encrypted amount and verifies that the recipient can decrypt their balance via `userDecrypt`:

```typescript
const mintInput = await fhevm.createEncryptedInput(tokenAddr, deployer.address).add64(100).encrypt();
await token.mint(alice.address, mintInput.handles[0], mintInput.inputProof);

const encBal = await token.confidentialBalanceOf(alice.address);
const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, alice);
expect(clearBal).to.eq(100);
```

#### ✅ Transfer with encrypted inputs

Alice encrypts `30` for the token contract and calls the `externalEuint64` transfer overload. Both sides then decrypt
their balances to assert the update.

### Failure cases

#### ❌ Unauthorized operator transfer reverts

The token enforces an operator check for `confidentialTransferFrom(...)`:

```typescript
await expect(
  token.connect(bob)["confidentialTransferFrom(address,address,bytes32,bytes)"](alice.address, bob.address, h, proof),
).to.be.revertedWithCustomError(token, "ERC7984UnauthorizedSpender");
```

#### ❌ “Insufficient balance” transfers 0 (no revert)

This test shows the “no-branching” design: transferring more than the balance leaves the sender unchanged and credits
`0` to the receiver.

## Hardhat tasks reference

| Task                   | Description                                                    | Example                                                                             |
| ---------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `erc7984:address`      | Print the deployed token address                               | `npx hardhat --network anvil erc7984:address`                                       |
| `erc7984:mint`         | Mint tokens to an address (clear amount encrypted client-side) | `npx hardhat --network anvil erc7984:mint --to <addr> --amount 100`                 |
| `erc7984:balance`      | Query `confidentialBalanceOf` and decrypt it for the caller    | `npx hardhat --network anvil erc7984:balance --account <addr>`                      |
| `erc7984:transfer`     | Transfer tokens (clear amount encrypted client-side)           | `npx hardhat --network anvil erc7984:transfer --to <addr> --amount 30`              |
| `erc7984:set-operator` | Set a time-limited operator for the caller                     | `npx hardhat --network anvil erc7984:set-operator --operator <addr> --until <unix>` |

## Key takeaways

1. **ERC7984-style tokens rely on ACL**: handle possession is not ownership—permissions control usage and decryption.
2. **Input proofs matter**: treat encrypted inputs as untrusted until validated by `FHE.fromExternal()`.
3. **No branching on secrets changes UX**: this example transfers `0` instead of reverting on insufficient balance.
4. **Hooks pass encrypted amounts as handles**: `*AndCall` enables “transfer + app logic” without revealing amounts.
5. **Public decryption is risky**: use it only if you are comfortable revealing amounts publicly.

## Troubleshooting

### "Test suite cannot run on Sepolia Testnet"

**Cause:** This example uses the FHEVM mock runtime for deterministic tests.

**Solution:** Run tests locally (default Hardhat network). Do not run this test suite against Sepolia.

### "ERC7984UnauthorizedSpender"

**Cause:** You called `confidentialTransferFrom*` without being an active operator for `from`.

**Solution:** Call `setOperator(operator, until)` from the holder first, and ensure `block.timestamp < until`.

### "ERC7984UnauthorizedUseOfEncryptedAmount"

**Cause:** You passed an `euint64` handle that the caller is not allowed to use.

**Solution:** Use the `externalEuint64` + `inputProof` overload, or ensure permissions were granted (see
[Access control](access-control.md)).

## Further reading

- [Access control](access-control.md) (ACL patterns and common permission mistakes)
- [Input proofs](input-proof/README.md) (why ciphertext inputs need proofs)
- [Anti-patterns](anti-patterns/README.md) (privacy and security pitfalls)
