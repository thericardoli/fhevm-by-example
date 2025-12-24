# Summary

- [Introduction](README.md)

## Getting Started

- [FHE Counter](fhe-counter.md)

## FHE Operations

- [Addition](fheadd.md)
- [Conditional Select](fheifthenelse.md)

## Encryption

- [Encrypt Single Value](fhe-encrypt-single-value.md)
- [Encrypt Multiple Values](fhe-encrypt-multiple-values.md)

## Decryption

- [User Decrypt Single Value](fhe-user-decrypt-single-value.md)
- [User Decrypt Multiple Values](fhe-user-decrypt-multiple-values.md)

## Access Control

- [Capability Vault Pattern](access-control.md)

## ERC7984 (Confidential Tokens)

- [ERC7984 Basic](erc7984-basic.md)
- [ERC7984 Wrapper (ERC7984 ↔ ERC20)](erc7984-wrapper.md)
- [Swap ERC7984 → ERC20](swap-erc7984-to-erc20.md)
- [Swap ERC7984 → ERC7984](swap-erc7984-to-erc7984.md)

## Input Proofs

- [Overview](input-proof/README.md)
  - [What is an Input Proof?](input-proof/01-what-is-input-proof.md)
  - [Contract Walkthrough](input-proof/02-contract-walkthrough.md)
  - [Tests Walkthrough](input-proof/03-tests-walkthrough.md)
  - [Tasks Walkthrough](input-proof/04-tasks-walkthrough.md)
  - [Troubleshooting](input-proof/05-troubleshooting.md)

## Anti-Patterns

- [Overview](anti-patterns/README.md)
  - [Ciphertext Handles in Views](anti-patterns/01-ciphertext-handles-in-views.md)
  - [ACL Permission Mistakes](anti-patterns/02-acl-mistakes.md)
  - [Cross-User Proof Binding](anti-patterns/03-cross-user-proof-binding.md)
  - [Public State Exposure](anti-patterns/04-public-state-and-surface-area.md)
  - [Public Decrypt Pitfalls](anti-patterns/05-public-decrypt-pitfalls.md)
  - [Running Tests & Tasks](anti-patterns/06-how-to-run-tests-and-tasks.md)
  - [Security Checklist](anti-patterns/07-checklist.md)
