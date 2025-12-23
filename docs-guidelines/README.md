# Documentation Guidelines for FHEVM Examples

This directory contains the **documentation standards, templates, and checklists** for writing example documentation in
this project.

## Why This Exists

The Zama Bounty requires **"self-contained documentation"** for each example. Good documentation is a key judging
criterion. This guide ensures:

1. **Consistency** - All examples follow the same structure
2. **Completeness** - Nothing important is missed
3. **Quality** - Documentation is educational, not just code dumps
4. **Maintainability** - Anyone (human or AI) can continue the work

## Directory Contents

| File                                             | Purpose                                          |
| ------------------------------------------------ | ------------------------------------------------ |
| [TEMPLATE.md](./TEMPLATE.md)                     | Copy-paste template for new example docs         |
| [STYLE-GUIDE.md](./STYLE-GUIDE.md)               | Writing style, tone, and formatting rules        |
| [STRUCTURE.md](./STRUCTURE.md)                   | Detailed explanation of each doc section         |
| [GITBOOK-SYNTAX.md](./GITBOOK-SYNTAX.md)         | **GitBook Markdown syntax reference & examples** |
| [EXAMPLES-CHECKLIST.md](./EXAMPLES-CHECKLIST.md) | Per-example requirements and status tracker      |

## Quick Start for Contributors

### Writing a New Example Doc

1. **Copy the template**: `cp docs-guidelines/TEMPLATE.md docs/<your-example>.md`
2. **Check example requirements**: Look up your example in `EXAMPLES-CHECKLIST.md`
3. **Fill in each section**: Use `STRUCTURE.md` as reference
4. **Add rich formatting**: Use `GITBOOK-SYNTAX.md` for hints, tabs, and other GitBook elements
5. **Follow style guide**: Consult `STYLE-GUIDE.md` for tone and formatting
6. **Update the checklist**: Mark completed items in `EXAMPLES-CHECKLIST.md`

### Reviewing Existing Docs

1. Open `EXAMPLES-CHECKLIST.md` to see current status
2. Compare existing doc against `TEMPLATE.md`
3. Add missing sections
4. Fix style issues per `STYLE-GUIDE.md`

## Documentation Quality Tiers

We define three quality levels:

| Tier         | Description             | Sections Required                        |
| ------------ | ----------------------- | ---------------------------------------- |
| **Minimal**  | Code-only, GitBook tabs | Contract code, Test code                 |
| **Standard** | Adds explanation        | + Intro, Quickstart, Key Takeaways       |
| **Complete** | Full educational value  | + Walkthrough, Troubleshooting, Diagrams |

**Target: All examples should reach "Complete" tier.**

## Key Principles

1. **Teach, don't just show** - Explain WHY, not just WHAT
2. **Runnable first** - Reader should be able to run the example in < 5 minutes
3. **Error-driven learning** - Show what fails and why
4. **Progressive disclosure** - Start simple, add complexity
5. **Self-contained** - Each doc should stand alone

## GitBook Compatibility

All documentation is designed to be compatible with **GitBook**. Key points:

- `docs/SUMMARY.md` defines the navigation structure
- GitBook-specific syntax (`{% hint %}`, `{% tabs %}`) is used for rich formatting
- See [GITBOOK-SYNTAX.md](./GITBOOK-SYNTAX.md) for complete syntax reference
- See [STYLE-GUIDE.md](./STYLE-GUIDE.md#gitbook-deployment-guide) for deployment instructions

### GitBook Elements Quick Reference

| Element      | Syntax                            | Use For                  |
| ------------ | --------------------------------- | ------------------------ |
| Info Hint    | `{% hint style="info" %}`         | Learning goals, tips     |
| Warning Hint | `{% hint style="warning" %}`      | Common mistakes, gotchas |
| Danger Hint  | `{% hint style="danger" %}`       | Security issues          |
| Success Hint | `{% hint style="success" %}`      | Best practices           |
| Tabs         | `{% tabs %}{% tab title="..." %}` | Contract/Test code pairs |
| Expandable   | `<details><summary>`              | Advanced content         |

For full syntax examples and patterns, see **[GITBOOK-SYNTAX.md](./GITBOOK-SYNTAX.md)**.

### Quick Deploy to GitBook

1. Create account at https://app.gitbook.com
2. Create new space → Import from Git
3. Connect your GitHub repository
4. GitBook auto-syncs from `docs/` folder

For detailed instructions, see the **GitBook Deployment Guide** section in [STYLE-GUIDE.md](./STYLE-GUIDE.md).
