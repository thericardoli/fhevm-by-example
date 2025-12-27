# FHE Basics

This section covers the minimum concepts you need to reason about FHEVM contracts:

- Encrypted types are **ciphertext handles** (not plaintext values)
- FHE operations run in the ciphertext domain and return **new handles**
- Permissions (`allowThis`, `allow`) are required to reuse and decrypt results
- `FHE.select` enables “if/else” without revealing the branch condition

## Pages

- [FHE Overview](fhe-overview.md)
- [FHE Counter](fhe-counter.md)
- [FHE Add](fhe-add.md)
- [FHE Select](fhe-select.md)

{% hint style="info" %}
If you are brand new, start with **FHE Counter** and then move to **FHE Add** and **FHE
Select**.
{% endhint %}
