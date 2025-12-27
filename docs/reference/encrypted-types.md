# Encrypted Types

Encrypted types available in FHEVM.

These are Solidity user-defined value types (`type X is bytes32;`) defined by the `encrypted-types` dependency and
re-exported by `@fhevm/solidity`. The source of truth is `EncryptedTypes.sol` in `encrypted-types`.

## Core types (commonly used)

| Type       | Plaintext Equivalent | Notes                              |
| ---------- | -------------------- | ---------------------------------- |
| `ebool`    | `bool`               | Encrypted boolean (2-bit encoding) |
| `eaddress` | `address`            | Encrypted address (160-bit)        |
| `euint8`   | `uint8`              | Encrypted unsigned integer         |
| `euint16`  | `uint16`             | Encrypted unsigned integer         |
| `euint32`  | `uint32`             | Encrypted unsigned integer         |
| `euint64`  | `uint64`             | Encrypted unsigned integer         |
| `euint128` | `uint128`            | Encrypted unsigned integer         |
| `euint256` | `uint256`            | Encrypted unsigned integer         |
| `eint8`    | `int8`               | Encrypted signed integer           |
| `eint16`   | `int16`              | Encrypted signed integer           |
| `eint32`   | `int32`              | Encrypted signed integer           |
| `eint64`   | `int64`              | Encrypted signed integer           |
| `eint128`  | `int128`             | Encrypted signed integer           |
| `eint256`  | `int256`             | Encrypted signed integer           |

{% hint style="info" %} **More widths exist**

`encrypted-types` also defines additional integer widths (e.g., `euint24`, `euint40`, … up to `euint256`, and the
matching `eint*` set). If you need an uncommon bit-width, check `EncryptedTypes.sol`. {% endhint %}

## Encrypted bytes types

Encrypted bytes are defined as `ebytes1` through `ebytes32` (mirroring Solidity `bytes1`…`bytes32`).

## External Input Types

For function parameters accepting encrypted inputs:

| External Type      | Internal Type |
| ------------------ | ------------- |
| `externalEbool`    | `ebool`       |
| `externalEaddress` | `eaddress`    |
| `externalEuint8`   | `euint8`      |
| `externalEuint16`  | `euint16`     |
| `externalEuint32`  | `euint32`     |
| `externalEuint64`  | `euint64`     |
| `externalEuint128` | `euint128`    |
| `externalEuint256` | `euint256`    |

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

{% hint style="warning" %} **SDK support note**

The relayer SDK encrypted-input builder (`createEncryptedInput(...).add*()`) supports a common subset of types (`bool`,
`uint{8,16,32,64,128,256}`, and `address`). Even though `encrypted-types` defines more widths, not every width is
necessarily supported by the current SDK input builder. {% endhint %}

---

**Next:** [Hardhat Tasks](hardhat-tasks.md)
