# Confidential Vesting

> A linear vesting wallet for ERC7984-style confidential tokens, keeping allocation and release amounts encrypted
> on-chain.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example confidential-vesting
```

Then run it:

```bash
npm run create-example confidential-vesting ./output/confidential-vesting
cd ./output/confidential-vesting
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** encrypted arithmetic with clear constants, safe encrypted math using
`FHE.select`, ACL permissions (who can decrypt which ciphertexts), ERC7984 confidential token integration.
{% endhint %}

## Why this example exists

Vesting schedules are common in token distribution, but the **allocation size** and **release amounts** can be sensitive
information:

- Employee compensation packages
- Token grants for strategic partners
- Private allocations in protocol treasuries
- Founder/team vesting that shouldn't be publicly visible

This example demonstrates how to implement standard linear vesting while keeping all amounts confidential. The vesting
schedule (start time, duration) remains public, but the actual token amounts are encrypted.

## How it works

### High-level flow

```
1. Deploy ExampleERC7984Token (confidential token)
2. Deploy ConfidentialVestingWallet (references token, beneficiary, start, duration)
3. Owner funds the vesting wallet with confidential tokens (mint or transfer)
4. Owner initializes the encrypted total allocation with an input proof
5. Anyone can call release() at any time
   └── Contract computes vested amount on ciphertexts
   └── Transfers releasable tokens to beneficiary
6. Beneficiary can decrypt their allocation and released amounts
```

{% hint style="warning" %}
**Funding and allocation are separate.**

The vesting wallet can only release tokens it actually holds. Setting an allocation of 1000 tokens means nothing if the
wallet only holds 100 tokens.
{% endhint %}

## Key contract mechanics

### Encrypted vesting calculation

{% code title="contracts/ConfidentialVestingWallet.sol" lineNumbers="true" %}

```solidity
/// @notice Computes the encrypted vested amount at the current timestamp.
function _vestedAmount() internal returns (euint64) {
  if (block.timestamp < _start) {
    return FHE.asEuint64(0);
  }

  uint64 elapsed = uint64(block.timestamp) - _start;
  if (_duration == 0 || elapsed + 1 > _duration) {
    return _totalAllocation;
  }

  // vested = total * elapsed / duration
  euint64 mul = FHE.mul(_totalAllocation, elapsed);
  return FHE.div(mul, _duration);
}
```

{% endcode %}

Notice how `_totalAllocation` is encrypted (`euint64`), but `elapsed` and `_duration` are clear values (`uint64`). FHEVM
allows mixing encrypted and clear values in arithmetic operations.

### Safe encrypted subtraction

{% code title="contracts/ConfidentialVestingWallet.sol" lineNumbers="true" %}

```solidity
function release() external returns (euint64 releasedAmount) {
  if (!_allocationInitialized) revert AllocationNotInitialized();

  euint64 vested = _vestedAmount();

  // Prevent underflow in the encrypted domain
  ebool ok = FHE.le(_released, vested);
  euint64 releasable = FHE.select(ok, FHE.sub(vested, _released), FHE.asEuint64(0));

  // Update released = released + releasable
  _released = FHE.add(_released, releasable);
  FHE.allowThis(_released);
  FHE.allow(_released, _beneficiary);

  // Ensure this vesting wallet can use `releasable` as the transfer amount
  FHE.allowThis(releasable);
  FHE.allow(releasable, address(_token));
  _token.confidentialTransfer(_beneficiary, releasable);

  emit Released(releasable);
  return releasable;
}
```

{% endcode %}

{% hint style="danger" %}
**Why use `FHE.select` for subtraction?**

In FHE, you cannot branch on encrypted values. If `_released > vested` due to rounding, `FHE.sub(vested, _released)`
would underflow. The pattern `FHE.select(ok, FHE.sub(a, b), 0)` ensures safe subtraction by returning 0 when the
condition fails.
{% endhint %}

### Permission management

The contract carefully manages who can decrypt which values:

```solidity
// In initializeAllocation():
FHE.allowThis(_totalAllocation);
FHE.allow(_totalAllocation, _beneficiary);  // Beneficiary can decrypt
FHE.allowThis(_released);
FHE.allow(_released, _beneficiary);         // Beneficiary can decrypt

// In release():
FHE.allowThis(_released);
FHE.allow(_released, _beneficiary);
FHE.allowThis(releasable);
FHE.allow(releasable, address(_token));     // Token contract needs access for transfer
```

## Code comparison: Standard vs Confidential vesting

{% tabs %} {% tab title="Standard Vesting" %}

```solidity
contract VestingWallet {
  uint256 private _totalAllocation;
  uint256 private _released;

  function release() external {
    uint256 vested = vestedAmount();
    uint256 releasable = vested - _released;
    _released += releasable;
    token.transfer(_beneficiary, releasable);
  }

  function vestedAmount() public view returns (uint256) {
    if (block.timestamp < _start) return 0;
    if (block.timestamp >= _start + _duration) return _totalAllocation;
    return (_totalAllocation * (block.timestamp - _start)) / _duration;
  }
}
```

{% endtab %}

{% tab title="Confidential Vesting" %}

```solidity
contract ConfidentialVestingWallet is ZamaEthereumConfig {
  euint64 private _totalAllocation; // Encrypted!
  euint64 private _released; // Encrypted!

  function release() external returns (euint64) {
    euint64 vested = _vestedAmount();
    // Safe subtraction with FHE.select
    ebool ok = FHE.le(_released, vested);
    euint64 releasable = FHE.select(ok, FHE.sub(vested, _released), FHE.asEuint64(0));

    _released = FHE.add(_released, releasable);
    FHE.allowThis(_released);
    FHE.allow(_released, _beneficiary);

    FHE.allowThis(releasable);
    FHE.allow(releasable, address(_token));
    _token.confidentialTransfer(_beneficiary, releasable);

    return releasable;
  }
}
```

{% endtab %} {% endtabs %}

| Aspect                | Standard           | Confidential                       |
| --------------------- | ------------------ | ---------------------------------- |
| Allocation visibility | Public             | Encrypted                          |
| Released amount       | Public             | Encrypted                          |
| Vesting math          | `a - b`            | `FHE.select(ok, FHE.sub(a, b), 0)` |
| Transfer              | `token.transfer()` | `token.confidentialTransfer()`     |
| Who can see amounts   | Everyone           | Only beneficiary                   |

## Who can decrypt what?

Understanding ACL permissions is crucial:

| Ciphertext                     | Who can decrypt | Why                                                     |
| ------------------------------ | --------------- | ------------------------------------------------------- |
| `_totalAllocation`             | Beneficiary     | Granted via `FHE.allow(_totalAllocation, _beneficiary)` |
| `_released`                    | Beneficiary     | Granted via `FHE.allow(_released, _beneficiary)`        |
| Beneficiary's token balance    | Beneficiary     | ERC7984 grants balance access to the owner              |
| Vesting wallet's token balance | **Nobody**      | Contract addresses have no private key                  |

{% hint style="info" %}
**Contract-owned ciphertexts cannot be user-decrypted.**

A contract address has no private key, so there's no way to perform user decryption on balances held by the vesting
wallet. If you need to reveal this information, implement explicit public decryption logic.
{% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags ConfidentialVesting

# Interact
npx hardhat --network localhost vesting:address
npx hardhat --network localhost vesting:initialize --amount 1000
npx hardhat --network localhost vesting:status
npx hardhat --network localhost vesting:release
npx hardhat --network localhost vesting:allocation
npx hardhat --network localhost vesting:released
npx hardhat --network localhost vesting:beneficiary-balance
npx hardhat --network localhost vesting:wallet-balance
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags ConfidentialVesting

# Interact
npx hardhat --network sepolia vesting:address
npx hardhat --network sepolia vesting:initialize --amount 1000
npx hardhat --network sepolia vesting:status
npx hardhat --network sepolia vesting:release
npx hardhat --network sepolia vesting:allocation
npx hardhat --network sepolia vesting:released
npx hardhat --network sepolia vesting:beneficiary-balance
npx hardhat --network sepolia vesting:wallet-balance
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

## Available tasks

| Task                          | Parameters          | Description                                         |
| ----------------------------- | ------------------- | --------------------------------------------------- |
| `vesting:address`             | —                   | Print vesting wallet, token addresses, and schedule |
| `vesting:initialize`          | `--amount <uint64>` | Fund wallet and initialize encrypted allocation     |
| `vesting:release`             | —                   | Release vested tokens to beneficiary                |
| `vesting:allocation`          | —                   | Decrypt total allocation (beneficiary only)         |
| `vesting:released`            | —                   | Decrypt released amount (beneficiary only)          |
| `vesting:beneficiary-balance` | —                   | Decrypt beneficiary's token balance                 |
| `vesting:wallet-balance`      | —                   | Print wallet balance handle (not decryptable)       |
| `vesting:status`              | —                   | Print vesting progress (time/percent)               |

## Anti-patterns & pitfalls

{% hint style="danger" %}
**Allocating without funding**

```solidity
// ❌ Wrong: Set allocation but wallet has no tokens
vesting.initializeAllocation(encryptedAmount, proof);
// release() will transfer 0 tokens because wallet balance is 0

// ✅ Correct: Fund first, then allocate
token.mint(vestingAddress, encryptedAmount, proof);  // Fund wallet
vesting.initializeAllocation(encryptedAmount, proof); // Set allocation
```

{% endhint %}

{% hint style="danger" %}
**Trying to decrypt contract balances**

```typescript
// ❌ Wrong: Contract addresses have no private key
const walletBalance = await token.confidentialBalanceOf(vestingAddress);
await fhevm.userDecryptEuint(FhevmType.euint64, walletBalance, tokenAddress, signer);
// This will fail!

// ✅ Correct: Just display the handle, or implement public decryption
console.log(`Wallet balance handle: ${walletBalance}`);
```

{% endhint %}

{% hint style="danger" %}
**Forgetting ACL for transfer amounts**

```solidity
// ❌ Wrong: Token contract can't read the transfer amount
_token.confidentialTransfer(_beneficiary, releasable);

// ✅ Correct: Grant token contract permission first
FHE.allowThis(releasable);
FHE.allow(releasable, address(_token));
_token.confidentialTransfer(_beneficiary, releasable);
```

{% endhint %}

## Next steps

- [ERC7984 Basic](erc7984-basic.md) — Learn the basics of confidential tokens
- [ERC7984 Wrapper](erc7984-wrapper.md) — Wrap existing ERC20 tokens
- [Permission System (ACL)](../learn/permissions/README.md) — Deep dive into FHE permissions
- [Decryption](../learn/decryption/README.md) — User vs public decryption
