# Decryption Mechanisms

This page explains how to reveal encrypted values when needed.

## Two Types of Decryption

FHEVM provides two ways to decrypt values:

| Type                  | Who sees the result      | Use case                      |
| --------------------- | ------------------------ | ----------------------------- |
| **User Decryption**   | Only the authorized user | Private balance checks        |
| **Public Decryption** | Everyone (on-chain)      | Auction winners, game results |

## User Decryption

User decryption reveals a value only to a specific authorized user. The decryption happens off-chain via the relayer.

### Requirements

1. The user must have permission (`FHE.allow` was called)
2. The contract must have stored the handle
3. Decryption is initiated off-chain

### Contract Side

```solidity
contract Vault {
  mapping(address => euint32) private _balances;

  function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balances[msg.sender] = FHE.add(_balances[msg.sender], value);

    // Grant permissions for user decryption
    FHE.allowThis(_balances[msg.sender]);
    FHE.allow(_balances[msg.sender], msg.sender); // User can decrypt
  }

  function getBalance() external view returns (euint32) {
    return _balances[msg.sender]; // Returns encrypted handle
  }
}
```

### Client Side (Test)

```typescript
import { fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

// Get the encrypted handle
const encryptedBalance = await vault.getBalance();

// Decrypt (only works if user has permission)
const balance = await fhevm.userDecryptEuint(
  FhevmType.euint32,
  encryptedBalance,
  vaultAddress,
  alice, // The signer with permission
);

console.log(`Balance: ${balance}`);
```

### Client Side (Production)

```typescript
import { createInstance } from "@fhevm/sdk";

// Create FHEVM instance
const instance = await createInstance({ network: "sepolia" });

// Generate keypair for decryption
const { publicKey, privateKey } = instance.generateKeypair();

// Get encrypted handle from contract
const encryptedBalance = await vault.getBalance();

// Request decryption via relayer
const decrypted = await instance.userDecrypt(encryptedBalance, privateKey);
```

## Public Decryption

Public decryption reveals a value on-chain for everyone to see. This is an asynchronous process that uses callbacks.

### When to Use

- Revealing auction winners
- Publishing game results
- Any case where the decrypted value should be public

### Step 1: Request Decryption

```solidity
import { GatewayDecryptionConfig, GatewayDecryption } from "@fhevm/solidity/gateway/GatewayDecryption.sol";

contract Auction is GatewayDecryption {
  euint32 private _winningBid;
  uint32 public revealedWinningBid;

  function revealWinner() external {
    // Request public decryption
    uint256[] memory cts = new uint256[](1);
    cts[0] = GatewayDecryption.toUint256(_winningBid);

    GatewayDecryption.requestDecryption(
      cts,
      this.onWinnerRevealed.selector, // Callback function
      0, // Request ID
      block.timestamp + 1 hours // Deadline
    );
  }

  // Callback - called by the gateway after decryption
  function onWinnerRevealed(uint256 requestId, uint32 decryptedBid) public onlyGateway {
    revealedWinningBid = decryptedBid;
    emit WinnerRevealed(decryptedBid);
  }
}
```

### Step 2: Wait for Callback

Public decryption is **asynchronous**:

1. Your contract requests decryption
2. The gateway processes the request
3. The gateway calls your callback function
4. Your contract receives the decrypted value

```
┌──────────────────────────────────────────────────────────────────┐
│                  Public Decryption Flow                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│   Contract                    Gateway                            │
│      │                           │                               │
│      │  requestDecryption()      │                               │
│      │ ─────────────────────────►│                               │
│      │                           │                               │
│      │                           │ (processes decryption)        │
│      │                           │                               │
│      │   onWinnerRevealed()      │                               │
│      │ ◄─────────────────────────│                               │
│      │                           │                               │
│      │  (store/emit result)      │                               │
│      │                           │                               │
└──────────────────────────────────────────────────────────────────┘
```

### Multiple Values

You can request decryption of multiple values at once:

```solidity
function revealResults() external {
  uint256[] memory cts = new uint256[](3);
  cts[0] = GatewayDecryption.toUint256(_value1);
  cts[1] = GatewayDecryption.toUint256(_value2);
  cts[2] = GatewayDecryption.toUint256(_value3);

  GatewayDecryption.requestDecryption(cts, this.onResultsRevealed.selector, 0, block.timestamp + 1 hours);
}

function onResultsRevealed(uint256 requestId, uint32 val1, uint32 val2, uint32 val3) public onlyGateway {
  // Handle all three decrypted values
}
```

## Comparison

| Aspect         | User Decryption                       | Public Decryption                |
| -------------- | ------------------------------------- | -------------------------------- |
| **Visibility** | Only authorized user                  | Everyone                         |
| **Execution**  | Off-chain (relayer)                   | On-chain (callback)              |
| **Timing**     | Synchronous (from user's perspective) | Asynchronous (requires callback) |
| **Gas Cost**   | No on-chain cost                      | Callback uses gas                |
| **Use Case**   | Private data viewing                  | Public reveals                   |

## Testing Decryption

### User Decryption in Tests

```typescript
import { FhevmType } from "@fhevm/hardhat-plugin";

it("should allow user to decrypt their balance", async () => {
  // ... deposit some encrypted value ...

  const encryptedBalance = await vault.connect(alice).getBalance();

  const balance = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedBalance, vaultAddress, alice);

  expect(balance).to.equal(100n);
});
```

### Public Decryption in Tests

```typescript
it("should reveal winner publicly", async () => {
  // Request decryption
  await auction.revealWinner();

  // In tests, the mock gateway processes immediately
  // In production, you'd wait for the callback

  const winner = await auction.revealedWinningBid();
  expect(winner).to.be.gt(0);
});
```

## Best Practices

### 1. Prefer User Decryption When Possible

Public decryption reveals data to everyone. Only use it when the data must be public.

### 2. Set Reasonable Deadlines

For public decryption, set appropriate deadlines:

```solidity
GatewayDecryption.requestDecryption(
    cts,
    this.callback.selector,
    0,
    block.timestamp + 1 hours  // Reasonable deadline
);
```

### 3. Handle Callback Failures

Consider what happens if the callback fails or times out:

```solidity
function onReveal(uint256 requestId, uint32 value) public onlyGateway {
  require(!revealed, "Already revealed");
  revealed = true;
  revealedValue = value;
}
```

### 4. Grant Permissions Before Decryption

For user decryption, ensure `FHE.allow` was called:

```solidity
// At storage time
FHE.allow(handle, user);

// Later, user can decrypt
```

---

**Next:** [Anti-Patterns Overview](../../anti-patterns/README.md)
