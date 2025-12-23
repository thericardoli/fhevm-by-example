# GitBook Markdown Syntax Reference

This document covers all GitBook-specific Markdown syntax and formatting options. Use these elements to create visually
rich and interactive documentation.

## Standard Markdown (Works Everywhere)

These elements work in GitBook, GitHub, and most Markdown viewers.

### Headings

```markdown
# H1 - Page Title (use only once per page)

## H2 - Major Section

### H3 - Subsection

#### H4 - Sub-subsection
```

### Text Formatting

```markdown
**Bold text** _Italic text_ ~~Strikethrough~~ `inline code` [Link text](https://example.com)
```

### Lists

```markdown
Unordered:

- Item one
- Item two
  - Nested item

Ordered:

1. First step
2. Second step
3. Third step
```

### Code Blocks

Always specify the language for syntax highlighting:

````markdown
```solidity
contract Example {
  uint256 public value;
}
```

```typescript
const value: number = 42;
```

```bash
npm install
npm run test
```
````

Supported languages: `solidity`, `typescript`, `javascript`, `bash`, `json`, `yaml`, `markdown`, `python`, `go`, `rust`

### Tables

```markdown
| Column A | Column B | Column C |
| -------- | -------- | -------- |
| Value 1  | Value 2  | Value 3  |
| Value 4  | Value 5  | Value 6  |
```

**Alignment:**

```markdown
| Left | Center | Right |
| :--- | :----: | ----: |
| L    |   C    |     R |
```

### Blockquotes

```markdown
> This is a blockquote. It can span multiple lines.
```

### Horizontal Rule

```markdown
---
```

### Images

```markdown
![Alt text](./images/screenshot.png) ![External image](https://example.com/image.png)
```

---

## GitBook-Specific Syntax

These elements only render properly in GitBook. They will show as raw text in GitHub or VS Code.

### Hints / Callouts

Use hints to highlight important information. Four styles are available.

{% hint style="danger" %} **Critical Formatting Rule:** The `{% hint %}` and `{% endhint %}` tags MUST be on their own
lines. Content must start on a new line after `{% hint %}` and end on the line before `{% endhint %}`. Never put content
on the same line as the tags. {% endhint %}

#### Info (Blue) - Neutral Information

```markdown
{% hint style="info" %} **Learning Goal:** By the end of this section, you will understand how to encrypt values
client-side. {% endhint %}
```

**Use for:** Learning goals, prerequisites, neutral notes, tips

#### Warning (Yellow) - Potential Pitfalls

```markdown
{% hint style="warning" %} 
**Common Mistake:** Forgetting to call `FHE.allowThis()` will cause decryption to fail in
subsequent transactions. 
{% endhint %}
```

**Use for:** Common mistakes, gotchas, things that might surprise readers

#### Danger (Red) - Critical Issues

```markdown
{% hint style="danger" %} 
**Security Risk:** Never expose decrypted values in public view functions. This defeats the
purpose of encryption. 
{% endhint %}
```

**Use for:** Security vulnerabilities, data loss risks, breaking changes

#### Success (Green) - Best Practices

```markdown
{% hint style="success" %} 
**Best Practice:** Always grant both `allowThis()` and `allow(user)` permissions when storing
encrypted values. 
{% endhint %}
```

**Use for:** Recommended patterns, correct approaches, verified solutions

#### Correct vs Incorrect Formatting

{% tabs %}

{% tab title="✅ Correct" %}

```markdown
{% hint style="info" %} **Title:** Content goes here on its own line.

Multi-line content is also fine. {% endhint %}
```

{% endtab %}

{% tab title="❌ Wrong" %}

```markdown
{% hint style="info" %} **Title:** Content on same line as tag. {% endhint %}
```

This will NOT render correctly in GitBook!

{% endtab %}

{% endtabs %}

### Tabs

Use tabs to show alternative implementations or related code side-by-side:

````markdown
{% tabs %}

{% tab title="Contract.sol" %}

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Example {
  // Contract code here
}
```

{% endtab %}

{% tab title="Test.ts" %}

```typescript
import { expect } from "chai";

describe("Example", function () {
  // Test code here
});
```

{% endtab %}

{% tab title="Deploy.ts" %}

```typescript
import { ethers } from "hardhat";

async function main() {
  // Deploy code here
}
```

{% endtab %}

{% endtabs %}
````

**Best practices for tabs:**

- Use for Contract/Test/Deploy code groups
- Use for showing the same concept in different languages
- Use for Before/After comparisons
- Keep tab titles short (max 20 characters)

### Expandable Sections (Details)

Use for optional/advanced content that shouldn't clutter the main flow:

```markdown
<details>
<summary>Click to expand: Advanced Configuration Options</summary>

Here is the detailed content that is hidden by default.

You can include:

- Lists
- Code blocks
- Any other Markdown

</details>
```

### File Embeds

Reference downloadable files:

```markdown
{% file src="./assets/example-config.json" %} Download the example configuration {% endfile %}
```

### URL Embeds

Embed external content (YouTube, CodeSandbox, etc.):

```markdown
{% embed url="https://www.youtube.com/watch?v=VIDEO_ID" %} Video description here {% endembed %}
```

### API Method Blocks

For documenting API endpoints or function signatures:

````markdown
{% swagger method="post" path="/api/encrypt" baseUrl="https://api.example.com" summary="Encrypt a value" %}
{% swagger-description %} Encrypts a plaintext value and returns a ciphertext handle. {% endswagger-description %}

{% swagger-parameter in="body" name="value" type="number" required="true" %} The value to encrypt
{% endswagger-parameter %}

{% swagger-response status="200" description="Success" %}

```json
{
  "handle": "0x1234..."
}
```

{% endswagger-response %} {% endswagger %}
````

---

## Page Configuration

### Page Description

Add a description that appears in search results and social previews:

```markdown
---
description: Learn how to build a confidential counter using FHEVM
---

# FHE Counter
```

### Page Icon

Add an emoji icon that appears in the sidebar:

In `SUMMARY.md`:

```markdown
- [🔐 Access Control](access-control.md)
- [⚡ Quick Start](quickstart.md)
- [⚠️ Anti-Patterns](anti-patterns/README.md)
```

Or in the page itself (YAML frontmatter):

```markdown
---
icon: lock
---

# Access Control
```

### Hide Table of Contents

For pages that don't need a right-side TOC:

```markdown
---
layout: landing
---

# Welcome Page
```

---

## Recommended Patterns for FHEVM Docs

### Pattern 1: Function Documentation

````markdown
### `FHE.fromExternal()`

Converts an external ciphertext handle into an internal encrypted type.

```solidity
euint32 value = FHE.fromExternal(externalHandle, inputProof);
```

| Parameter        | Type              | Description                              |
| ---------------- | ----------------- | ---------------------------------------- |
| `externalHandle` | `externalEuint32` | Handle from client encryption            |
| `inputProof`     | `bytes`           | Zero-knowledge proof of valid encryption |

**Returns:** `euint32` - The internal encrypted value

{% hint style="warning" %} The proof must be generated for the same `(contractAddress, senderAddress)` pair, or the call
will revert. {% endhint %}
````

### Pattern 2: Step-by-Step Guide

````markdown
## How to encrypt a value

### Step 1: Create encryption input

```typescript
const input = fhevm.createEncryptedInput(contractAddress, userAddress);
```

{% hint style="info" %} The encryption is bound to this specific contract and user pair. {% endhint %}

### Step 2: Add values to encrypt

```typescript
input.add32(123456); // Add a uint32 value
```

### Step 3: Generate proof

```typescript
const encrypted = await input.encrypt();
// encrypted.handles[0] = ciphertext handle
// encrypted.inputProof = zero-knowledge proof
```

{% hint style="success" %} You can add multiple values and encrypt them together with a single proof. {% endhint %}
````

### Pattern 3: Success vs Failure Comparison

````markdown
## Permission handling

{% tabs %}

{% tab title="✅ Correct" %}

```solidity
function store(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  _stored = value;

  // Grant permissions to both contract and user
  FHE.allowThis(_stored);
  FHE.allow(_stored, msg.sender);
}
```

Both contract and user can access the value. {% endtab %}

{% tab title="❌ Wrong" %}

```solidity
function store(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  _stored = value;

  // Missing allowThis!
  FHE.allow(_stored, msg.sender);
}
```

User decryption will fail because the contract lacks permission. {% endtab %}

{% endtabs %}
````

### Pattern 4: Troubleshooting Entry

````markdown
### "NotAllowed" error when calling operator

{% hint style="danger" %}

```
Error: VM Exception: reverted with custom error 'NotAllowed()'
```

{% endhint %}

**Cause:** The operator contract was not granted transient permission on the input handle.

**Solution:**

```solidity
// Before calling the operator, grant transient permission
FHE.allowTransient(secretHandle, operatorAddress);
operator.compute(secretHandle);
```

**See also:** [Access Control](./access-control.md)
````

### Pattern 5: Concept Comparison Table

```markdown
## Permission types comparison

| Permission                         | Scope    | Duration        | Use Case               |
| ---------------------------------- | -------- | --------------- | ---------------------- |
| `FHE.allowThis(handle)`            | Contract | Persistent      | Store encrypted state  |
| `FHE.allow(handle, user)`          | User     | Persistent      | Enable user decryption |
| `FHE.allowTransient(handle, addr)` | Address  | Current tx only | Cross-contract calls   |

{% hint style="info" %} Transient permissions are automatically revoked when the transaction ends. {% endhint %}
```

### Pattern 6: Code with Line Highlights

For emphasizing specific lines (note: GitBook-specific):

````markdown
```solidity {3,7-8}
function increment(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  _count = FHE.add(_count, value); // Line 3: Core FHE operation

  // Lines 7-8: Critical permission grants
  FHE.allowThis(_count);
  FHE.allow(_count, msg.sender);
}
```
````

---

## Usage Guidelines

### When to Use Each Element

| Element            | Use When                                            |
| ------------------ | --------------------------------------------------- |
| **Hint (info)**    | Stating prerequisites, learning goals, neutral tips |
| **Hint (warning)** | Highlighting common mistakes, non-obvious behavior  |
| **Hint (danger)**  | Security issues, breaking changes, data loss risks  |
| **Hint (success)** | Best practices, recommended patterns                |
| **Tabs**           | Showing contract + test code together               |
| **Tables**         | Comparing options, listing parameters               |
| **Code blocks**    | Any code example                                    |
| **Expandable**     | Advanced/optional content                           |

### Frequency Guidelines

- **Hints:** 1-3 per major section (don't overuse)
- **Tabs:** Use for every contract example (Contract/Test pair minimum)
- **Tables:** Use for structured data (parameters, comparisons)
- **Code blocks:** As many as needed, but explain each one

### Accessibility

- Always add alt text to images
- Don't rely on color alone (hints have icons too)
- Keep tab titles descriptive
- Use semantic headings (don't skip levels)

---

## Quick Reference Card

```markdown
# Hints (MUST use newlines!)

{% hint style="info" %} Info content here {% endhint %}

{% hint style="warning" %} Warning content here {% endhint %}

{% hint style="danger" %} Danger content here {% endhint %}

{% hint style="success" %} Success content here {% endhint %}

# Tabs

{% tabs %} {% tab title="Tab 1" %} Content {% endtab %} {% tab title="Tab 2" %} Content {% endtab %} {% endtabs %}

# Expandable

<details>
<summary>Title</summary>
Hidden content
</details>

# Embed

{% embed url="https://..." %}

# File

{% file src="./file.pdf" %}
```
