# Encrypted Types

All encrypted types available in FHEVM.

## Integer Types

| Type       | Plaintext Equivalent | Bits |
| ---------- | -------------------- | ---- |
| `euint4`   | -                    | 4    |
| `euint8`   | `uint8`              | 8    |
| `euint16`  | `uint16`             | 16   |
| `euint32`  | `uint32`             | 32   |
| `euint64`  | `uint64`             | 64   |
| `euint128` | `uint128`            | 128  |
| `euint256` | `uint256`            | 256  |

## Other Types

| Type        | Plaintext Equivalent | Description       |
| ----------- | -------------------- | ----------------- |
| `ebool`     | `bool`               | Encrypted boolean |
| `eaddress`  | `address`            | Encrypted address |
| `ebytes64`  | `bytes8`             | Encrypted bytes   |
| `ebytes128` | `bytes16`            | Encrypted bytes   |
| `ebytes256` | `bytes32`            | Encrypted bytes   |

## External Input Types

For function parameters accepting encrypted inputs:

| External Type      | Internal Type |
| ------------------ | ------------- |
| `externalEbool`    | `ebool`       |
| `externalEuint8`   | `euint8`      |
| `externalEuint16`  | `euint16`     |
| `externalEuint32`  | `euint32`     |
| `externalEuint64`  | `euint64`     |
| `externalEuint128` | `euint128`    |
| `externalEuint256` | `euint256`    |
| `externalEaddress` | `eaddress`    |

## Usage Example

```solidity
import { FHE, euint32, euint64, ebool, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";

contract Example {
  euint32 private _balance;
  euint64 private _timestamp;
  ebool private _isActive;

  function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balance = FHE.add(_balance, value);
    FHE.allowThis(_balance);
  }
}
```

---

**Next:** [Hardhat Tasks](hardhat-tasks.md)
