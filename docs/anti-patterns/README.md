# Anti-Patterns

Common mistakes when developing with FHEVM and how to avoid them.

{% hint style="danger" %}
**Learn from others' mistakes!**

These anti-patterns are collected from real-world issues. Understanding them will save you debugging time.
{% endhint %}

## Categories

| Page | Description |
|------|-------------|
| [Permission Mistakes](permission-mistakes.md) | Errors with `allowThis`, `allow`, and ACL |
| [Input Proof Mistakes](input-proof-mistakes.md) | Errors with encrypted inputs |
| [View Function Mistakes](view-function-mistakes.md) | Incorrect use of view functions |

## Quick Reference

### Most Common Mistakes

1. **Forgetting `FHE.allowThis`** after FHE operations
2. **Wrong sender** in input proof
3. **Returning encrypted values** from view functions expecting decryption
4. **Missing `FHE.allow`** for user decryption

---

**Start with:** [Permission Mistakes](permission-mistakes.md)
