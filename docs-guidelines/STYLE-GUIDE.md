# Style Guide for FHEVM Documentation

This guide defines the writing style, tone, and formatting conventions for all example documentation.

## Language

**All documentation must be written in English.**

- Use American English spelling (e.g., "behavior" not "behaviour")
- Technical terms should use FHEVM/Zama official terminology

## Tone & Voice

### Be Educational, Not Promotional

**Good:**

> Input proofs verify that ciphertexts were created by the claimed sender for the specific contract.

**Bad:**

> Input proofs are an amazing feature that provides incredible security!

### Be Direct and Concise

**Good:**

> Call `FHE.allowThis(handle)` after every operation that produces a new ciphertext handle.

**Bad:**

> It is generally recommended that developers should consider calling the `FHE.allowThis` function...

### Use Second Person ("You")

**Good:**

> You need to grant permission before decryption.

**Bad:**

> The developer needs to grant permission before decryption.

### Explain the "Why"

**Good:**

> `FHE.allowThis(handle)` grants the contract persistent permission to use this ciphertext in future transactions.
> Without it, subsequent operations on this handle will fail.

**Bad:**

> `FHE.allowThis(handle)` grants permission to the contract.

## Formatting Conventions

### Headings

- Use sentence case: `## Contract walkthrough` (not `## Contract Walkthrough`)
- H1 (`#`) only for the document title
- H2 (`##`) for major sections
- H3 (`###`) for subsections
- Don't skip levels (no H2 → H4)

### Code

#### Inline Code

Use backticks for:

- Function names: `increment()`
- Variable names: `_count`
- Type names: `euint32`, `externalEuint32`
- File names: `FHECounter.sol`
- Commands: `npm run test`
- Values: `bytes32(0)`

#### Code Blocks

Always specify language for syntax highlighting:

````markdown
```solidity
// Solidity code
```

```typescript
// TypeScript code
```

```bash
# Shell commands
```
````

For shell commands:

- Use `$` prefix only if showing output
- Don't use `$` for copy-paste blocks

**Copy-paste friendly (preferred):**

```bash
npm install
npm run compile
npm run test
```

**With output:**

```bash
$ npm run test

  FHECounter
    ✓ should increment (234ms)
    ✓ should decrement (198ms)

  2 passing (432ms)
```

### Lists

Use `-` for unordered lists:

```markdown
- Item one
- Item two
- Item three
```

Use `1.` for ordered/sequential steps:

```markdown
1. First step
2. Second step
3. Third step
```

### Tables

Use tables for structured data:

```markdown
| Column A | Column B | Column C |
| -------- | -------- | -------- |
| Value 1  | Value 2  | Value 3  |
```

Align columns with spaces for readability in source.

### GitBook Hints

Use GitBook hint syntax for callouts:

```markdown
{% hint style="info" %} Informational note - neutral information {% endhint %}

{% hint style="warning" %} Warning - potential pitfalls or important caveats {% endhint %}

{% hint style="danger" %} Danger - security issues or breaking changes {% endhint %}

{% hint style="success" %} Success - best practices or positive patterns {% endhint %}
```

**When to use each:**

- `info`: Learning goals, prerequisites, neutral notes
- `warning`: Common mistakes, gotchas, things that might surprise
- `danger`: Security vulnerabilities, data loss risks
- `success`: Best practices, recommended patterns

### GitBook Tabs

Use tabs to show related code side-by-side:

```
{% tabs %}

{% tab title="Contract.sol" %}
\`\`\`solidity
// Contract code
\`\`\`
{% endtab %}

{% tab title="Test.ts" %}
\`\`\`typescript
// Test code
\`\`\`
{% endtab %}

{% endtabs %}
```

## Terminology

### FHEVM-Specific Terms

| Term               | Usage                                                               |
| ------------------ | ------------------------------------------------------------------- |
| `handle`           | The on-chain representation of a ciphertext (e.g., `euint32` value) |
| `ciphertext`       | The encrypted data itself                                           |
| `input proof`      | Proof that ciphertext was created for (contract, sender)            |
| `decryption proof` | Proof used when revealing clear values on-chain                     |
| `ACL`              | Access Control List - permission system for handles                 |
| `transient`        | Permission that lasts only for current transaction                  |
| `persistent`       | Permission that persists across transactions                        |

### Type Names

Always use exact type names from the code:

- `euint32`, `euint64`, `ebool` (encrypted types)
- `externalEuint32` (external encrypted input type)
- `inputProof` (not "input-proof" or "InputProof")

### Function Names

Use exact function names with parentheses:

- `FHE.fromExternal()`
- `FHE.allowThis()`
- `FHE.allow()`
- `FHE.allowTransient()`

## Content Guidelines

### Code Snippets

1. **Keep snippets focused** - Show only relevant code, not entire files
2. **Add comments** - Explain non-obvious lines
3. **Use real code** - Copy from actual source files, don't paraphrase
4. **Highlight changes** - When showing before/after, make differences clear

### Error Messages

When documenting errors:

1. Show the exact error message
2. Explain what causes it
3. Provide the fix

**Example:**

```
### "NotAllowed" error

**Error:**
Error: VM Exception while processing transaction: reverted with custom error 'NotAllowed()'

**Cause:** The operator contract was not granted transient permission on the input handle.

**Fix:** Call `FHE.allowTransient(handle, operatorAddress)` before invoking the operator.
```

Error: VM Exception while processing transaction: reverted with custom error 'NotAllowed()'

```

**Cause:** The operator contract was not granted transient permission on the input handle.

**Fix:** Call `FHE.allowTransient(handle, operatorAddress)` before invoking the operator.
```

### Cross-References

Link to other docs using relative paths:

```markdown
See [Input Proofs](./input-proof/README.md) for more details.
```

For sections within the same doc:

```markdown
See [Troubleshooting](#troubleshooting) below.
```

## Common Mistakes to Avoid

### Don't Do This

1. **Vague explanations**
   - Bad: "This function does encryption stuff"
   - Good: "This function converts an external ciphertext handle into an internal euint32 after verifying the input
     proof"

2. **Missing context**
   - Bad: "Call `allowThis()` here"
   - Good: "Call `FHE.allowThis(_count)` to grant the contract permission to use this handle in future transactions"

3. **Assuming knowledge**
   - Bad: "As you know, handles need ACL permissions"
   - Good: "Handles require ACL permissions before they can be used. Without `allowThis()`, subsequent operations will
     fail."

4. **Inconsistent formatting**
   - Bad: Mixing `allowThis`, `FHE.allowThis()`, and `allow_this`
   - Good: Always use `FHE.allowThis()`

5. **Dead links**
   - Always verify links work before committing

6. **Outdated code**
   - Code snippets must match the actual source files
   - Update docs when code changes

## Review Checklist

Before submitting documentation:

- [ ] All code snippets have syntax highlighting
- [ ] All commands are tested and work
- [ ] No spelling errors
- [ ] Consistent terminology throughout
- [ ] GitBook hints used appropriately
- [ ] Links are valid
- [ ] Tone is educational, not promotional
- [ ] The "why" is explained, not just the "what"

---

## GitBook Deployment Guide

This section explains how to deploy docs to GitBook and the required file structure.

### Required Files for GitBook

GitBook requires two key files in your docs directory:

| File         | Purpose                                    |
| ------------ | ------------------------------------------ |
| `README.md`  | The landing page (first page visitors see) |
| `SUMMARY.md` | Table of contents / navigation structure   |

### SUMMARY.md Structure

The `SUMMARY.md` file defines the sidebar navigation. It uses a specific Markdown format:

```markdown
# Summary

## Section Name

- [Page Title](path/to/page.md)
- [Another Page](another-page.md)
  - [Nested Page](nested/page.md)

## Another Section

- [More Content](more.md)
```

**Rules:**

- Use `##` for section headers (groups in sidebar)
- Use `-` for page links
- Indent with 2 spaces for nested pages
- Paths are relative to the docs root
- Empty `()` means "coming soon" placeholder

**Current Project Example** (`docs/SUMMARY.md`):

```markdown
## Basic

- [FHE counter](fhe-counter.md)
- FHE Operations
  - [Add](fheadd.md)
  - [If then else](fheifthenelse.md)

## Access Control

- [Access Control](access-control.md)
```

### GitBook Configuration File

Create a `.gitbook.yaml` file at the **repository root** to configure GitBook:

```yaml
root: ./docs/

structure:
  readme: ./README.md
  summary: ./SUMMARY.md
```

This tells GitBook:

- Look for docs in the `./docs/` folder
- Use `README.md` as the landing page
- Use `SUMMARY.md` for navigation

### Deploying to GitBook

#### Option 1: GitBook Cloud with Git Sync (Recommended)

1. **Create a GitBook account** at https://app.gitbook.com

2. **Create a new space**:
   - Click "New Space"
   - Choose "Import from Git"

3. **Connect your GitHub repository**:
   - Authorize GitBook to access your GitHub
   - Select your repository
   - Choose the branch (usually `main`)

4. **Configure the sync**:
   - GitBook will auto-detect `docs/` if you have `.gitbook.yaml`
   - Or manually set the docs folder path

5. **Publish**:
   - Changes pushed to GitHub will auto-sync to GitBook
   - GitBook provides a public URL like `https://your-org.gitbook.io/your-space`

#### Option 2: GitBook CLI (Legacy)

The old `gitbook-cli` is deprecated. Use Git Sync instead.

### GitBook-Specific Syntax Reference

These work in GitBook but may not render in standard Markdown viewers:

#### Hints/Callouts

```
{% hint style="info" %}
This is an info box.
{% endhint %}
```

#### Tabs

```
{% tabs %}
{% tab title="Tab 1" %}
Content for tab 1
{% endtab %}
{% tab title="Tab 2" %}
Content for tab 2
{% endtab %}
{% endtabs %}
```

#### Embeds

```
{% embed url="https://youtube.com/watch?v=..." %}
```

#### File Downloads

```
{% file src="./path/to/file.pdf" %}
```

### Testing Locally Before Deploying

Since GitBook-specific syntax won't render in VS Code or GitHub:

1. **Preview with GitBook**: Push to a branch and use GitBook's preview
2. **Use standard Markdown**: For elements that must work everywhere, use standard syntax
3. **Test the SUMMARY.md**: Ensure all links resolve correctly

### Troubleshooting GitBook

#### "Page not found" errors

- Check that the path in `SUMMARY.md` matches the actual file location
- Paths are case-sensitive
- Ensure no typos in file extensions (`.md`)

#### Changes not syncing

- Check GitBook sync status in dashboard
- Verify webhook is configured in GitHub repo settings
- Try manual sync from GitBook dashboard

#### Hints/Tabs not rendering

- Ensure no extra spaces inside `{% %}` tags
- Check for matching open/close tags
- GitBook syntax is whitespace-sensitive
