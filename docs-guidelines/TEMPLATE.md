# Documentation Template

> **Instructions**: Copy this file and replace all `[PLACEHOLDERS]` and `<!-- COMMENTS -->`. Delete this instruction
> block when done.

# [Example Name]: [One-line description]

<!--
TITLE EXAMPLES:
- "FHE Counter: Building a confidential counter with encrypted state"
- "Input Proofs: Why FHE.fromExternal needs cryptographic proofs"
- "Access Control: Managing ciphertext permissions with capabilities"
-->

## Overview

<!-- 2-3 paragraphs explaining:
1. What this example demonstrates
2. Why FHEVM developers need to understand this
3. How it differs from regular Solidity (if applicable)
-->

[WRITE OVERVIEW HERE]

{% hint style="info" %} **What you'll learn:**

- [Learning goal 1]
- [Learning goal 2]
- [Learning goal 3] {% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

```bash
npm run create-example [example-name] output/[example-name]
```

### 2. Install, Compile, and Test

```bash
cd output/[example-name]
npm install
npm run compile
npm run test
npm run lint
```

### 3. Run Hardhat Tasks (Optional)

```bash
# Deploy the contract
npx hardhat deploy --network anvil --tags [DeployTag]

# Run example tasks
npx hardhat --network anvil [task-name] [--args]
```

## Contract Walkthrough

<!--
Break down the contract code section by section.
Explain WHAT each part does and WHY it's written this way.
Highlight FHEVM-specific patterns.
-->

### Imports and Configuration

```solidity
// [Paste relevant code snippet]
```

<!-- Explain:
- What each import provides
- Why ZamaEthereumConfig is inherited
-->

### State Variables

```solidity
// [Paste relevant code snippet]
```

<!-- Explain:
- Why encrypted types (euint32, ebool) are used
- Why state is private
-->

### [Function Name]

```solidity
// [Paste relevant code snippet]
```

<!-- Explain:
- Function purpose
- Parameter types (externalEuint32 vs euint32)
- FHE operations used
- Permission grants (allowThis, allow)
- Common mistakes to avoid
-->

{% hint style="warning" %} **Common Mistake:** [Describe a common error related to this function] {% endhint %}

## Tests Walkthrough

The test suite demonstrates both successful operations and expected failures.

### Success Cases

#### ✅ [Test Case Name]

```typescript
// [Paste relevant test code]
```

<!-- Explain:
- What this test verifies
- Key assertions
- Why this behavior is expected
-->

### Failure Cases

#### ❌ [Failure Case Name]

```typescript
// [Paste relevant test code]
```

<!-- Explain:
- What error this demonstrates
- Why the error occurs
- How to fix it in production code
-->

## Hardhat Tasks Reference

| Task          | Description   | Example                               |
| ------------- | ------------- | ------------------------------------- |
| `[task-name]` | [Description] | `npx hardhat [task-name] --arg value` |

### Example Session

```bash
# Step 1: [Description]
npx hardhat --network anvil [command-1]

# Step 2: [Description]
npx hardhat --network anvil [command-2]

# Expected output:
# [Show expected output]
```

## Key Takeaways

<!-- 3-5 bullet points summarizing the most important lessons -->

1. **[Takeaway 1]**: [Brief explanation]
2. **[Takeaway 2]**: [Brief explanation]
3. **[Takeaway 3]**: [Brief explanation]

## Troubleshooting

<!-- Common problems and solutions -->

### "[Error message or symptom]"

**Cause:** [Why this happens]

**Solution:** [How to fix it]

### "[Another error]"

**Cause:** [Why this happens]

**Solution:** [How to fix it]

## Further Reading

<!-- Links to related documentation -->

- [Related Example 1](./related-example.md)
- [FHEVM Documentation](https://docs.zama.ai/fhevm)
- [Hardhat Plugin Docs](link)

---

<!--
COMPLETION CHECKLIST (delete when done):
[ ] Overview explains the "why"
[ ] Learning goals are specific and achievable
[ ] Quickstart commands are tested and work
[ ] Contract walkthrough covers all functions
[ ] At least 2 success test cases explained
[ ] At least 1 failure test case explained
[ ] Tasks table is complete
[ ] Key takeaways are actionable
[ ] Troubleshooting has 2+ entries
[ ] All code snippets are syntax-highlighted
[ ] No placeholder text remains
-->
