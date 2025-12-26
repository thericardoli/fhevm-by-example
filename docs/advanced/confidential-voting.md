# Confidential Voting

> Private yes/no voting where individual votes remain encrypted, but the final tally can be publicly revealed and verified.

{% hint style="info" %}
**Concepts covered:** encrypted vote counting, input proofs, preventing double voting, public result reveal + verification.
{% endhint %}

## Why this example exists

Many governance and polling systems need:

- **privacy** during participation, and
- **public auditability** of the final outcome.

This example stores only **encrypted tallies** on-chain, then reveals the final counts after close using a verifiable proof.

## High-level flow

1. Voters register (one address = one vote).
2. Each voter submits an encrypted boolean using an input proof bound to `(contract, msg.sender)`.
3. The contract updates encrypted tallies (`yesCountEnc`, `noCountEnc`) using `FHE.select`.
4. After the voting window ends, a proposal is closed and tallies become publicly decryptable.
5. Anyone can public-decrypt `(yes,no)` and record the result on-chain by verifying the proof.

{% hint style="warning" %}
**Input proof binding matters.**

If a ciphertext was created for `(contract, userA)` but the transaction is sent by `userB`, `FHE.fromExternal` will revert.
{% endhint %}

## Key contract mechanics

{% code title="contracts/ConfidentialVoting.sol" lineNumbers="true" %}
```solidity
// Vote counting (simplified)
ebool v = FHE.fromExternal(voteExternal, inputProof);

euint32 one = FHE.asEuint32(1);
euint32 zero = FHE.asEuint32(0);

p.yesCountEnc = FHE.add(p.yesCountEnc, FHE.select(v, one, zero));
p.noCountEnc = FHE.add(p.noCountEnc, FHE.select(v, zero, one));
FHE.allowThis(p.yesCountEnc);
FHE.allowThis(p.noCountEnc);
```
{% endcode %}

After close, tallies are made publicly decryptable and verified on-chain using `FHE.checkSignatures`.

## Deploy

{% tabs %}
{% tab title="Localhost" %}
```bash
npm run chain
npx hardhat --network localhost deploy --tags ConfidentialVoting
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

npx hardhat --network sepolia deploy --tags ConfidentialVoting
```
{% endtab %}
{% endtabs %}

## Interact (tasks)

```bash
npx hardhat --network localhost confidential-voting:signers --count 3
npx hardhat --network localhost confidential-voting:register --signer 1
npx hardhat --network localhost confidential-voting:register --signer 2

npx hardhat --network localhost confidential-voting:vote --signer 1 --proposalid 1 --yes true
npx hardhat --network localhost confidential-voting:vote --signer 2 --proposalid 1 --yes false

npx hardhat --network localhost confidential-voting:close --proposalid 1
npx hardhat --network localhost confidential-voting:reveal-result --proposalid 1
npx hardhat --network localhost confidential-voting:record-result --proposalid 1 --abi <ABI> --proof <PROOF>
```

## Anti-patterns & pitfalls

- **Uppercase CLI flags**: Hardhat flags must be lowercase (`--proposalid`).
- **Too-short windows**: use longer windows for end-to-end demos (especially across multiple commands).
- **Missing registration**: `vote` reverts if the sender isn’t registered.

## Next steps

- [Blind Auction](blind-auction.md)
- [Input Proofs](../learn/encryption/input-proofs.md)
- [Public Decrypt](../learn/decryption/public-decrypt-single.md)

