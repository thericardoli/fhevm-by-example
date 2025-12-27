# Docs Maintainers Guide

This page is for maintaining the GitBook content under `docs/` (structure, navigation, and writing rules).

> The GitBook landing page is `docs/getting-started/README.md` (configured in `.gitbook.yaml`).

## Documentation Structure

The source of truth for navigation is:

- `docs/SUMMARY.md` (sidebar / table of contents)

Current top-level sections:

- Getting Started (`docs/getting-started/*`)
- Learn by Example (`docs/learn/*`)
- Anti-Patterns (`docs/anti-patterns/*`)
- OpenZeppelin Confidential Contracts (`docs/confidential-contracts/*`)
- Advanced Applications (`docs/advanced/*`)
- Reference (`docs/reference/*`)

## Adding or Updating Pages

When you add a new page:

1. Create the Markdown file under the correct folder (keep names `kebab-case.md`)
2. Add it to `docs/SUMMARY.md`
3. Prefer relative links (within `docs/`) so GitBook renders correctly

## Writing Rules (GitBook Markdown)

### Hint blocks

The opening tag must be the only content on its line (no inline text):

```md
{% hint style="info" %}
Text...
{% endhint %}
```

### Keep pages readable

- Prefer short sections and descriptive headings
- Prefer fenced code blocks with a language (`solidity`, `ts`, `bash`)
- Keep line length reasonable (matches the repo’s general 120-char style)

### Navigation consistency

- Page title (`# ...`) should match the sidebar label in `docs/SUMMARY.md`
- Avoid orphan pages: if a page exists, it should be reachable from `docs/SUMMARY.md`

## Suggested Workflow

- Edit content in `docs/**`
- Update sidebar in `docs/SUMMARY.md`
- Preview in GitBook (or your Markdown renderer) and verify links work
