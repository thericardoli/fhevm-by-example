# FHE Operations

Quick reference for all FHE operations available in `@fhevm/solidity`.

## Arithmetic Operations

| Function        | Description    | Example         |
| --------------- | -------------- | --------------- |
| `FHE.add(a, b)` | Addition       | `FHE.add(x, y)` |
| `FHE.sub(a, b)` | Subtraction    | `FHE.sub(x, y)` |
| `FHE.mul(a, b)` | Multiplication | `FHE.mul(x, y)` |
| `FHE.div(a, b)` | Division       | `FHE.div(x, y)` |
| `FHE.rem(a, b)` | Remainder      | `FHE.rem(x, y)` |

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

| Function        | Description |
| --------------- | ----------- |
| `FHE.and(a, b)` | Bitwise AND |
| `FHE.or(a, b)`  | Bitwise OR  |
| `FHE.xor(a, b)` | Bitwise XOR |
| `FHE.not(a)`    | Bitwise NOT |
| `FHE.shl(a, b)` | Shift left  |
| `FHE.shr(a, b)` | Shift right |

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

| Function                           | Description                |
| ---------------------------------- | -------------------------- |
| `FHE.allowThis(handle)`            | Grant contract permission  |
| `FHE.allow(handle, addr)`          | Grant user permission      |
| `FHE.allowTransient(handle, addr)` | Grant temporary permission |
| `FHE.isAllowed(handle, addr)`      | Check permission           |

## Utility

| Function                    | Description            |
| --------------------------- | ---------------------- |
| `FHE.isInitialized(handle)` | Check if handle is set |
| `FHE.min(a, b)`             | Encrypted minimum      |
| `FHE.max(a, b)`             | Encrypted maximum      |

---

**Next:** [Encrypted Types](encrypted-types.md)
