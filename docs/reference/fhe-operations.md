# FHE Operations

Quick reference for the most commonly used operations in `@fhevm/solidity`.

{% hint style="info" %}
**Source of truth**

The full overload matrix is large. For exact signatures, check `@fhevm/solidity/lib/FHE.sol` (this repo currently pins
`@fhevm/solidity@0.9.1` in `package.json`).
{% endhint %}

Throughout this page, `T` refers to one of the common encrypted integer types: `euint8`, `euint16`, `euint32`,
`euint64`, `euint128`, `euint256`.

## Arithmetic Operations

### add / sub / mul (encrypted arithmetic)

Supported patterns (examples shown for `euint32`):

- `FHE.add(euint32 a, euint32 b) returns (euint32)`
- `FHE.add(euint32 a, uint32 b) returns (euint32)`
- `FHE.add(uint32 a, euint32 b) returns (euint32)`

The same patterns exist for `sub` and `mul`.

{% hint style="warning" %}
**Mixed-width arithmetic**

`FHE.sol` also provides mixed-width overloads that upcast to the larger width (e.g. `add(euint32, euint64)` returns
`euint64`). Prefer using a single width in your state unless you intentionally want widening.
{% endhint %}

### div / rem (encrypted-by-plaintext only)

Division and remainder are defined only with a **plaintext** divisor/modulus (examples shown for `euint32`):

- `FHE.div(euint32 a, uint32 b) returns (euint32)`
- `FHE.rem(euint32 a, uint32 b) returns (euint32)`

## Comparison Operations

| Function       | Description      | Returns |
| -------------- | ---------------- | ------- |
| `FHE.eq(a, b)` | Equal            | `ebool` |
| `FHE.ne(a, b)` | Not equal        | `ebool` |
| `FHE.lt(a, b)` | Less than        | `ebool` |
| `FHE.le(a, b)` | Less or equal    | `ebool` |
| `FHE.gt(a, b)` | Greater than     | `ebool` |
| `FHE.ge(a, b)` | Greater or equal | `ebool` |

## Bitwise Operations

| Function        | Notes                                                 |
| --------------- | ----------------------------------------------------- |
| `FHE.and(a, b)` | `a`/`b` can be encrypted or plaintext (see `FHE.sol`) |
| `FHE.or(a, b)`  | `a`/`b` can be encrypted or plaintext (see `FHE.sol`) |
| `FHE.xor(a, b)` | `a`/`b` can be encrypted or plaintext (see `FHE.sol`) |
| `FHE.not(a)`    | Unary bitwise NOT on encrypted values                 |
| `FHE.shl(a, s)` | Shift left by an 8-bit shift amount                   |
| `FHE.shr(a, s)` | Shift right by an 8-bit shift amount                  |

### shl / shr (shift amount is 8-bit)

Shift operations use an 8-bit shift amount. Common overloads (examples for `euint32`):

- `FHE.shl(euint32 a, uint8 shift) returns (euint32)`
- `FHE.shl(euint32 a, euint8 shift) returns (euint32)`
- `FHE.shr(euint32 a, uint8 shift) returns (euint32)`
- `FHE.shr(euint32 a, euint8 shift) returns (euint32)`

## Control Flow

| Function                 | Description  | Example                        |
| ------------------------ | ------------ | ------------------------------ |
| `FHE.select(cond, a, b)` | If-then-else | `FHE.select(isPositive, x, y)` |

## Conversion

| Function                          | Description                     |
| --------------------------------- | ------------------------------- |
| `FHE.asEuint32(value)`            | Convert plaintext to encrypted  |
| `FHE.fromExternal(handle, proof)` | Import external encrypted input |

## Permission Management

| Function                           | Description                                         |
| ---------------------------------- | --------------------------------------------------- |
| `FHE.allowThis(handle)`            | Grant contract permission                           |
| `FHE.allow(handle, addr)`          | Grant user permission                               |
| `FHE.allowTransient(handle, addr)` | Grant temporary permission                          |
| `FHE.isAllowed(handle, addr)`      | Check permission                                    |
| `FHE.makePubliclyDecryptable(x)`   | Mark ciphertext publicly decryptable                |
| `FHE.cleanTransientStorage()`      | Clear transient ACL/input-proof state (AA/bundling) |

## Utility

| Function                    | Description            |
| --------------------------- | ---------------------- |
| `FHE.isInitialized(handle)` | Check if handle is set |
| `FHE.min(a, b)`             | Encrypted minimum      |
| `FHE.max(a, b)`             | Encrypted maximum      |

---

**Next:** [Encrypted Types](encrypted-types.md)
