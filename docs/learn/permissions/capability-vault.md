# Capability Vault

> A practical example demonstrating the "vault + operator" pattern for cross-contract FHE computations with proper
> permission management.

{% hint style="info" %} 
This example is in the generator at `src/access-control/`. Generate a standalone repo with:

```bash
npm run create-example access-control
```

{% endhint %}

## What you'll learn

- How to store encrypted values with proper persistent permissions
- How to delegate computation to an operator contract using transient permissions
- How to validate that the operator correctly authorized the output handle
- Common failure modes and how to reproduce them

## Why this pattern exists

In real-world applications, you often need to:

1. **Store user secrets** in a vault contract
2. **Delegate computations** to specialized operator contracts
3. **Maintain security** by controlling who can access encrypted data

The challenge: when Contract A calls Contract B with an encrypted handle, Contract B cannot use that handle unless
explicitly authorized. This is where transient permissions shine.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     CapabilityVault                             │
│  - Stores per-user encrypted secrets                            │
│  - Manages operator whitelist                                   │
│  - Grants transient permissions for cross-contract calls        │
│  - Persists results with user decryption permission             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ allowTransient(secret, operator)
                              │ operator.addOne(secret)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   CapabilityOperator                            │
│  - Verifies it has permission on input handle                   │
│  - Computes result (e.g., secret + 1)                           │
│  - Grants vault transient permission on output handle           │
└─────────────────────────────────────────────────────────────────┘
```

## Code walkthrough

### Step 1: Store a user's secret

When a user sets their secret, the vault:

1. Imports the encrypted input with `FHE.fromExternal`
2. Grants itself persistent permission with `FHE.allowThis`
3. Grants the user decryption permission with `FHE.allow`

{% code title="contracts/CapabilityVault.sol" lineNumbers="true" %}

```solidity
function setMySecret(externalEuint32 input, bytes calldata inputProof) external {
  euint32 secret = FHE.fromExternal(input, inputProof);

  // Persist contract permission and grant user permission
  FHE.allowThis(secret);
  FHE.allow(secret, msg.sender);

  _secretOf[msg.sender] = secret;
  _hasSecret[msg.sender] = true;
}
```

{% endcode %}

### Step 2: Delegate computation to an operator

When the vault calls the operator:

1. It checks the operator is whitelisted
2. It grants the operator **transient** permission on the secret
3. It calls the operator
4. It verifies the operator authorized the vault on the output
5. It persists the output with proper permissions

{% code title="contracts/CapabilityVault.sol" lineNumbers="true" %}

```solidity
function computeMySecretPlusOneViaOperator(address operator) external returns (euint32 out) {
  if (!isOperator[operator]) revert OperatorNotWhitelisted();
  if (!_hasSecret[msg.sender]) revert SecretNotSet();

  euint32 secret = _secretOf[msg.sender];

  // Transiently authorize the operator for this transaction
  FHE.allowTransient(secret, operator);

  // Operator computes and transiently authorizes this vault on output
  out = CapabilityOperator(operator).addOne(secret);

  // Verify operator authorized us on the output
  if (!FHE.isAllowed(out, address(this))) revert OutputNotAllowedToVault();

  // Persist output permissions
  FHE.allowThis(out);
  FHE.allow(out, msg.sender);

  _lastResultOf[msg.sender] = out;
}
```

{% endcode %}

### Step 3: Operator computes and authorizes back

The operator:

1. Verifies it has permission on the input
2. Performs the computation
3. Grants the caller (vault) transient permission on the output

{% code title="contracts/CapabilityOperator.sol" lineNumbers="true" %}

```solidity
function addOne(euint32 secretHandle) external returns (euint32 out) {
  if (!FHE.isAllowed(secretHandle, address(this))) {
    revert NotAllowed();
  }

  out = FHE.add(secretHandle, FHE.asEuint32(1));

  // Grant caller transient permission on output
  FHE.allowTransient(out, msg.sender);
}
```

{% endcode %}

{% hint style="warning" %} **Critical: Operator must authorize the output**

The `BadCapabilityOperator` contract demonstrates what happens when the operator forgets to call
`FHE.allowTransient(out, msg.sender)`. The vault's check `FHE.isAllowed(out, address(this))` fails, and the transaction
reverts with `OutputNotAllowedToVault`. {% endhint %}

## Deploy

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy contracts
npx hardhat --network localhost deploy
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy
```

{% endtab %} {% endtabs %}

For detailed deployment instructions, see:

- [Localhost deployment](../../deployment/localhost.md)
- [Sepolia deployment](../../deployment/sepolia.md)

## Interact with the contract

{% tabs %} {% tab title="Localhost" %}

```bash
# Print deployed addresses
npx hardhat --network localhost access-control:address

# Store an encrypted secret
npx hardhat --network localhost access-control:set-secret --value 42

# Read and decrypt your secret
npx hardhat --network localhost access-control:get-secret

# Compute secret+1 via operator
npx hardhat --network localhost access-control:compute-plus-one

# Read and decrypt the result
npx hardhat --network localhost access-control:get-last-result
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
npx hardhat --network sepolia access-control:address
npx hardhat --network sepolia access-control:set-secret --value 42
npx hardhat --network sepolia access-control:get-secret
npx hardhat --network sepolia access-control:compute-plus-one
npx hardhat --network sepolia access-control:get-last-result
```

{% endtab %} {% endtabs %}

## Available tasks

| Task                               | Parameters                | Description                                      |
| ---------------------------------- | ------------------------- | ------------------------------------------------ |
| `access-control:address`           | —                         | Print deployed vault + operator addresses        |
| `access-control:register-operator` | `--allowed <true\|false>` | Whitelist or de-whitelist the operator           |
| `access-control:set-secret`        | `--value <uint32>`        | Encrypt and store your secret                    |
| `access-control:get-secret`        | —                         | Read + user-decrypt your secret                  |
| `access-control:compute-plus-one`  | —                         | Compute `secret + 1` via the operator call chain |
| `access-control:get-last-result`   | —                         | Read + user-decrypt your last result             |

## Common pitfalls

{% hint style="danger" %}
**Pitfall 1: Missing `allowTransient` on input**
If the vault forgets to call `FHE.allowTransient(secret, operator)` before calling the operator, the operator's
`FHE.isAllowed` check fails and reverts with `NotAllowed`.

The contract includes `computeMySecretViaOperatorWithoutTransient` to demonstrate this failure. 
{% endhint %}

{% hint style="danger" %}
**Pitfall 2: Granting transient permission to wrong address**

If the vault calls `FHE.allowTransient(secret, wrongAddress)` instead of the actual operator, the operator cannot use
the handle.

The contract includes `computeMySecretViaOperatorWrongTransient` to demonstrate this. 
{% endhint %}

{% hint style="danger" %}
**Pitfall 3: Operator forgets to authorize output**

If the operator forgets `FHE.allowTransient(out, msg.sender)`, the vault's permission check fails with
`OutputNotAllowedToVault`.

See `BadCapabilityOperator` for this anti-pattern.
{% endhint %}

{% hint style="danger" %}
**Pitfall 4: Missing `allowThis` on stored output**

The contract includes `badMissingAllowThisOnOutput` to demonstrate: the transaction succeeds, but user decryption fails
later because the contract lost permission on the handle. 
{% endhint %}

{% hint style="danger" %}
**Pitfall 5: Expecting transient permissions to persist**

Transient permissions only last for the current transaction. If you grant `allowTransient` in tx1 and try to use it in
tx2, it will fail.

The test `"allowTransient does not persist across transactions"` verifies this behavior. 
{% endhint %}

## Files

| File                                  | Description                                        |
| ------------------------------------- | -------------------------------------------------- |
| `contracts/CapabilityVault.sol`       | Main vault contract with per-user secrets          |
| `contracts/CapabilityOperator.sol`    | Correct operator implementation                    |
| `contracts/BadCapabilityOperator.sol` | Deliberately broken operator (missing output auth) |
| `test/CapabilityVault.ts`             | Comprehensive test suite with failure cases        |
| `tasks/CapabilityVault.ts`            | Hardhat tasks for CLI interaction                  |
| `deploy/deploy.ts`                    | Deployment script                                  |

## Next steps

- [Permission System (ACL)](README.md) — Learn the fundamentals of FHEVM permissions
- [Permission Mistakes](../../anti-patterns/permission-mistakes.md) — More anti-patterns to avoid
- [Input Proofs](../encryption/input-proofs.md) — How encrypted inputs are bound to (contract, user) pairs
- [User Decrypt](../decryption/user-decrypt-single.md) — How users decrypt their encrypted data
