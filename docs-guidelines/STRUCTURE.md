# Documentation Structure Guide

This document explains **what each section of an example doc should contain** and **why it matters**.

## Section-by-Section Breakdown

---

### 1. Title & One-liner

```markdown
# [Example Name]: [One-line description]
```

**Purpose:** Immediately tell the reader what this example is about.

**Requirements:**

- Example name should match the directory name (e.g., `access-control`, `input-proofs`)
- One-liner should be a complete sentence describing the purpose
- Keep under 80 characters

**Good Examples:**

- `FHE Counter: Building a confidential counter with encrypted state`
- `Input Proofs: Why FHE.fromExternal needs cryptographic proofs`

**Bad Examples:**

- `FHE Counter` (no description)
- `This example shows how to build a counter using FHEVM` (too long, move to overview)

---

### 2. Overview

**Purpose:** Explain the "why" before the "how".

**Requirements:**

- 2-3 paragraphs maximum
- Answer these questions:
  1. What concept/pattern does this example demonstrate?
  2. Why would an FHEVM developer need this?
  3. What's different from regular Solidity? (if applicable)
- NO code in this section

**Structure:**

```markdown
## Overview

[Paragraph 1: What this example demonstrates]

[Paragraph 2: Why it matters / real-world use case]

[Paragraph 3: Key insight or FHEVM-specific consideration]
```

**Example:**

> This example demonstrates how to accept encrypted inputs from users and verify their authenticity using Input Proofs.
>
> In FHEVM, users encrypt data client-side before sending it on-chain. Without proof verification, malicious actors
> could submit arbitrary ciphertext handles, potentially breaking contract invariants or accessing unauthorized data.
>
> Unlike regular Solidity where `msg.sender` is sufficient for authentication, FHEVM requires cryptographic binding
> between the ciphertext, the contract address, and the sender address.

---

### 3. Learning Goals (hint box)

**Purpose:** Set clear expectations for what the reader will learn.

**Requirements:**

- Use GitBook hint syntax: `{% hint style="info" %}`
- 3-5 specific, actionable learning goals
- Start each with an action verb: "Learn", "Understand", "Implement", "Recognize"

**Example:**

```markdown
{% hint style="info" %} **What you'll learn:**

- How to generate encrypted inputs with the Hardhat plugin
- Why `FHE.fromExternal` requires an input proof
- What happens when proofs are missing or mismatched
- Best practices for handling multiple encrypted parameters {% endhint %}
```

---

### 4. Prerequisites

**Purpose:** Help readers self-assess if they're ready for this example.

**Requirements:**

- List knowledge prerequisites
- List tool/environment prerequisites
- Link to setup guides if applicable

**Standard Prerequisites (include in most examples):**

```markdown
## Prerequisites

- Basic Solidity knowledge
- Familiarity with Hardhat testing
- Node.js >= 20 installed
- [Example-specific items]
```

---

### 5. Where the Code Lives

**Purpose:** Help readers find the source files quickly.

**Requirements:**

- Use a table format
- Include ALL relevant files: contracts, tests, tasks, deploy scripts
- Brief description for each file

**Template:**

```markdown
## Where the Code Lives

| File                             | Description       |
| -------------------------------- | ----------------- |
| `src/[example]/contracts/*.sol`  | Smart contracts   |
| `src/[example]/test/*.ts`        | Test suite        |
| `src/[example]/tasks/*.ts`       | Hardhat CLI tasks |
| `src/[example]/deploy/deploy.ts` | Deployment script |
```

---

### 6. Quickstart

**Purpose:** Get the reader to a working state in under 5 minutes.

**Requirements:**

- Three sub-sections: Generate, Build, Run
- All commands must be copy-pasteable
- Include expected output where helpful
- Test all commands before documenting

**Template:**

```markdown
## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

\`\`\`bash npm run create-example [example-name] output/[example-name] \`\`\`

### 2. Install, Compile, and Test

\`\`\`bash cd output/[example-name] npm install npm run compile npm run test \`\`\`

### 3. Run Tasks (Optional)

\`\`\`bash npx hardhat deploy --network anvil --tags [Tag] npx hardhat --network anvil [task-name] \`\`\`
```

---

### 7. Contract Walkthrough

**Purpose:** The educational core - explain the contract code in depth.

**Requirements:**

- Break contract into logical sections
- For each section:
  - Show the code snippet
  - Explain WHAT it does
  - Explain WHY it's written this way
  - Highlight FHEVM-specific patterns
  - Note common mistakes (use warning hints)
- Cover ALL public/external functions

**Structure:**

```markdown
## Contract Walkthrough

### Imports and Configuration

[Code + explanation]

### State Variables

[Code + explanation]

### Function: [name]

[Code + explanation] [Warning hint for common mistake]

### Function: [name]

[Code + explanation]
```

**Key Questions to Answer for Each Function:**

1. What are the parameter types and why? (`externalEuint32` vs `euint32`)
2. What FHE operations are performed?
3. What permissions are granted and to whom?
4. What would break if we removed a line?

---

### 8. Tests Walkthrough

**Purpose:** Show correct usage AND demonstrate what failures look like.

**Requirements:**

- Separate success cases (✅) from failure cases (❌)
- For success cases: explain what's being verified
- For failure cases: explain WHY it fails and HOW to fix it
- Include actual test code snippets
- Minimum: 2 success cases, 1 failure case

**Structure:**

```markdown
## Tests Walkthrough

### Success Cases

#### ✅ [Test name]

[Code snippet] [Explanation]

### Failure Cases

#### ❌ [Test name]

[Code snippet] [Why it fails] [How to fix]
```

---

### 9. Hardhat Tasks Reference

**Purpose:** Document CLI interface for interactive exploration.

**Requirements:**

- Table of all available tasks
- Example session showing typical workflow
- Include expected output

**Template:**

```markdown
## Hardhat Tasks Reference

| Task        | Description  | Example                             |
| ----------- | ------------ | ----------------------------------- |
| `task:name` | What it does | `npx hardhat task:name --arg value` |

### Example Session

\`\`\`bash

# Deploy

npx hardhat deploy --network anvil --tags Example

# Interact

npx hardhat --network anvil task:do-something --value 123

# Output: Transaction hash: 0x...

\`\`\`
```

---

### 10. Key Takeaways

**Purpose:** Summarize the most important lessons for quick reference.

**Requirements:**

- 3-5 bullet points
- Each should be actionable or memorable
- Bold the key phrase, then explain briefly

**Example:**

```markdown
## Key Takeaways

1. **Always call `FHE.allowThis()`** after creating or modifying encrypted state to enable future contract operations.
2. **Input proofs bind ciphertext to (contract, sender)** - you cannot reuse encrypted inputs across different contracts
   or users.
3. **`allowTransient` is transaction-scoped** - permissions do not persist; use `allow` for persistent access.
```

---

### 11. Troubleshooting

**Purpose:** Help readers debug common issues.

**Requirements:**

- At least 2 entries per example
- Format: Symptom → Cause → Solution
- Include actual error messages when possible

**Template:**

```markdown
## Troubleshooting

### "Error: NotAllowed" when calling operator

**Cause:** The vault did not call `FHE.allowTransient(handle, operatorAddress)` before invoking the operator.

**Solution:** Ensure `allowTransient` is called with the correct operator address in the same transaction.

### Decryption returns unexpected value

**Cause:** Likely forgot `FHE.allow(handle, userAddress)` when storing the encrypted value.

**Solution:** Add `FHE.allow(handle, msg.sender)` after any operation that produces a new handle the user should be able
to decrypt.
```

---

### 12. Further Reading (Optional)

**Purpose:** Point readers to related resources.

**Requirements:**

- Link to related examples in this repo
- Link to official FHEVM docs
- Only include genuinely useful links

---

## Section Checklist

Use this checklist when reviewing documentation:

```
[ ] Title is descriptive and matches directory name
[ ] Overview explains WHY, not just WHAT
[ ] Learning goals are specific and achievable
[ ] Prerequisites are listed
[ ] File locations table is complete
[ ] Quickstart commands are tested
[ ] Contract walkthrough covers all functions
[ ] Success test cases are explained (min 2)
[ ] Failure test cases are explained (min 1)
[ ] Tasks reference table exists
[ ] Key takeaways are actionable (3-5 items)
[ ] Troubleshooting has 2+ entries
[ ] All code is syntax-highlighted
[ ] No TODOs or placeholders remain
[ ] GitBook hints used appropriately
```
