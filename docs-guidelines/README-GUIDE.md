# README Writing Guide

This document defines the writing standards and template for `src/<example>/README.md`, ensuring all example READMEs are
consistent, concise, and easy to get started with.

## Design Principles

### README Positioning

| README                   | Documentation (docs/)           |
| ------------------------ | ------------------------------- |
| **Quick start guide**    | Detailed concept explanation    |
| Tells users "how to run" | Tells users "why it works"      |
| Up and running in 5 min  | Deep learning and understanding |
| Copy-paste commands      | Line-by-line code analysis      |

### Core Principles

1. **Concise** - Only essential information; detailed content goes to documentation
2. **Actionable** - All commands can be directly copied and run
3. **Dual Network** - Cover both local (Anvil) and Sepolia testnet
4. **Consistent** - All example READMEs follow the same structure

---

## Template

````markdown
# [Example Name]

[One-sentence description: what concept this example demonstrates and what problem it solves]

## Why This Matters

[2-3 sentences explaining why developers need to understand this feature and its real-world applications]

## Contracts

| Contract        | Description                      |
| --------------- | -------------------------------- |
| `ContractA.sol` | Brief description of the purpose |
| `ContractB.sol` | Brief description of the purpose |

## Quick Start

### Compile & Test

```bash
npm install
npm run compile
npm test
```

### Deploy & Interact

**Local (Anvil):**

```bash
npx hardhat --network anvil deploy
npx hardhat --network anvil <task-prefix>:<action> [--options]
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set SEPOLIA_RPC_URL

# Deploy and interact
npx hardhat --network sepolia deploy
npx hardhat --network sepolia <task-prefix>:<action> [--options]
```

## Available Tasks

| Task                 | Description      |
| -------------------- | ---------------- |
| `<prefix>:<action1>` | What task 1 does |
| `<prefix>:<action2>` | What task 2 does |

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
````

---

## Section Writing Guidelines

### 1. Title and One-Sentence Description

**Format:**

```markdown
# [Example Name]

[One-sentence description]
```

**Requirements:**

- Title uses the example's official name
- One-sentence description must clarify: **what concept it demonstrates** + **what problem it solves**

**Examples:**

| Example        | Good                                                                                                     | Bad                      |
| -------------- | -------------------------------------------------------------------------------------------------------- | ------------------------ |
| basic          | "Basic FHE operations including encrypted counter, addition, and conditional logic."                     | "Basic examples"         |
| encrypt        | "Demonstrates how to encrypt values from user input and store them on-chain using input proofs."         | "Encryption examples"    |
| access-control | "Demonstrates FHEVM permission management using `FHE.allow`, `FHE.allowThis`, and `FHE.allowTransient`." | "Access control example" |

### 2. Why This Matters

**Format:**

```markdown
## Why This Matters

[2-3 sentences]
```

**Requirements:**

- Explain why this feature is important in real-world development
- May mention specific use cases
- Keep it readable; avoid overly technical language

**Example:**

```markdown
## Why This Matters

In FHEVM, encrypted values (ciphertext handles) require explicit permission management. Without proper ACL setup,
contracts cannot operate on encrypted data, and users cannot decrypt their own values. This example shows the correct
patterns to avoid common permission-related failures.
```

### 3. Contracts

**Format:**

```markdown
## Contracts

| Contract   | Description |
| ---------- | ----------- |
| `Name.sol` | Description |
```

**Requirements:**

- List all contract files
- Descriptions should be brief (one sentence)
- Order by importance or logical sequence

**Example:**

```markdown
## Contracts

| Contract                    | Description                                        |
| --------------------------- | -------------------------------------------------- |
| `CapabilityVault.sol`       | Main vault contract that stores user secrets       |
| `CapabilityOperator.sol`    | Trusted operator for cross-contract FHE operations |
| `BadCapabilityOperator.sol` | Demonstrates incorrect operator implementation     |
```

### 4. Quick Start

**Format:**

````markdown
## Quick Start

### Compile & Test

```bash
npm install
npm run compile
npm test
```

### Deploy & Interact

**Local (Anvil):**

```bash
npx hardhat --network anvil deploy
npx hardhat --network anvil <task>
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set SEPOLIA_RPC_URL

# Deploy and interact
npx hardhat --network sepolia deploy
npx hardhat --network sepolia <task>
```
````

**Requirements:**

- `Compile & Test` section is the same for all examples
- `Deploy & Interact` section should be adjusted based on the example's actual tasks
- Always include commands for both local and Sepolia networks
- Sepolia section must remind users to set credentials

### 5. Available Tasks

**Format:**

```markdown
## Available Tasks

| Task            | Description |
| --------------- | ----------- |
| `prefix:action` | Description |
```

**Requirements:**

- List all available Hardhat tasks
- Descriptions should be brief and clear
- If a task has parameters, briefly mention them in the description

**Example:**

```markdown
## Available Tasks

| Task                | Description                           |
| ------------------- | ------------------------------------- |
| `counter:address`   | Display deployed contract address     |
| `counter:increment` | Increment the encrypted counter       |
| `counter:decrypt`   | Decrypt and display the counter value |
```

### 6. Documentation

**Format:**

```markdown
## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
```

**Requirements:**

- Fixed format; link to be filled in later
- Link should point to the corresponding documentation in `docs/` directory

---

## Complete Example

Here is a complete example for `src/access-control/README.md`:

````markdown
# Access Control

Demonstrates FHEVM permission management using `FHE.allow`, `FHE.allowThis`, and `FHE.allowTransient` to control who can
operate on encrypted values.

## Why This Matters

In FHEVM, encrypted values (ciphertext handles) require explicit permission management. Without proper ACL setup,
contracts cannot operate on encrypted data, and users cannot decrypt their own values. This example shows the correct
patterns for single-contract and cross-contract FHE operations.

## Contracts

| Contract                    | Description                                        |
| --------------------------- | -------------------------------------------------- |
| `CapabilityVault.sol`       | Main vault storing encrypted user secrets          |
| `CapabilityOperator.sol`    | Trusted operator for cross-contract FHE operations |
| `BadCapabilityOperator.sol` | Demonstrates incorrect operator patterns           |

## Quick Start

### Compile & Test

```bash
npm install
npm run compile
npm test
```

### Deploy & Interact

**Local (Anvil):**

```bash
npx hardhat --network anvil deploy
npx hardhat --network anvil vault:set-secret --value 42
npx hardhat --network anvil vault:decrypt-secret
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set SEPOLIA_RPC_URL

# Deploy and interact
npx hardhat --network sepolia deploy
npx hardhat --network sepolia vault:set-secret --value 42
npx hardhat --network sepolia vault:decrypt-secret
```

## Available Tasks

| Task                        | Description                                   |
| --------------------------- | --------------------------------------------- |
| `vault:address`             | Display deployed vault address                |
| `vault:set-secret`          | Store an encrypted secret (--value required)  |
| `vault:decrypt-secret`      | Decrypt and display your secret               |
| `vault:double-via-operator` | Double your secret using the trusted operator |

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
````

---

## Checklist

After writing a README, use the following checklist to verify:

- [ ] Does the one-sentence description clearly state the concept and problem?
- [ ] Does "Why This Matters" explain the real-world value?
- [ ] Does the Contracts table list all contracts?
- [ ] Can the Quick Start commands be directly copied and run?
- [ ] Are commands for both Local and Sepolia included?
- [ ] Does Available Tasks list all available tasks?
- [ ] Is the Documentation link placeholder present?

---

## Special Cases

### Examples Without Hardhat Tasks

If an example only has tests and no tasks (e.g., `basic`), omit the `Deploy & Interact` and `Available Tasks` sections:

````markdown
## Quick Start

```bash
npm install
npm run compile
npm test
```

Tests demonstrate all FHE operations. See the `test/` directory for specific usage.
````

### Anti-patterns Example

For examples demonstrating incorrect practices, make it clear in the description:

```markdown
# Anti-patterns

Demonstrates common FHEVM mistakes and how they manifest as failures. **This is intentionally incorrect code for
educational purposes.**
```

### Complex Multi-Contract Examples

For complex examples with multiple contracts (e.g., swap, vesting), add a brief relationship explanation after the
Contracts table:

```markdown
## Contracts

| Contract                  | Description                            |
| ------------------------- | -------------------------------------- |
| `ERC7984.sol`             | Base confidential token implementation |
| `ExampleERC7984Token.sol` | Mintable test token                    |
| `SwapERC7984ToERC20.sol`  | Swap contract handling the exchange    |

The swap contract receives ERC7984 tokens via `confidentialTransferAndCall` and issues ERC20 tokens after public
decryption.
```
