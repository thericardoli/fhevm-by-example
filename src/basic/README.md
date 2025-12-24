# Basic

Basic FHE operations including encrypted counter, addition, and conditional logic using `FHE.add`, `FHE.sub`, `FHE.ge`,
and `FHE.select`.

## Why This Matters

These are the fundamental building blocks of any FHEVM application. Understanding how to perform arithmetic and
conditional operations on encrypted values is essential before building more complex privacy-preserving contracts.

## Contracts

| Contract            | Description                                                       |
| ------------------- | ----------------------------------------------------------------- |
| `FHECounter.sol`    | Encrypted counter with increment/decrement using `FHE.add/sub`    |
| `FHEAdd.sol`        | Demonstrates encrypted addition and FHE permission patterns       |
| `FHEIfThenElse.sol` | Encrypted conditional logic using `FHE.ge` and `FHE.select` (max) |

## Quick Start

```bash
npm install
npm run compile
npm test
```

Tests demonstrate all FHE operations. See the `test/` directory for specific usage.

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
