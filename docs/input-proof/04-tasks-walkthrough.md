# 4. Hardhat tasks walkthrough (CLI usage)

This example includes Hardhat tasks so you can try the flow without writing TypeScript scripts.

The tasks source lives at:

- `src/input-proofs/tasks/InputProofs.ts`

When you generate a standalone repo, the generator creates `tasks/index.ts` automatically and updates
`hardhat.config.ts` to import it, so these tasks become available.

## Step 0: deploy the contract

Inside the generated repo:

```bash
npm install

# Deploy using hardhat-deploy
npx hardhat deploy --tags InputProofs
```

If you deploy to a local node (anvil), start it first:

```bash
anvil
```

Then run deploy with:

```bash
npx hardhat --network anvil deploy --tags InputProofs
```

## Task: print the address

```bash
npx hardhat task:address
```

## Task: encrypt and submit `(a,b)`

```bash
npx hardhat task:verify-addition --a 10 --b 32
```

What happens internally:

1. The task calls `fhevm.initializeCLIApi()`.
2. It creates an encryption session bound to `(contractAddress, callerAddress)`.
3. It encrypts both values and obtains `(handles, inputProof)`.
4. It sends the transaction calling `verifyAddition(handles[0], handles[1], inputProof)`.

## Task: decrypt the last sum

```bash
npx hardhat task:decrypt-last-sum
```

This:

1. reads `getMyLastSum()` from the contract,
2. calls user decryption off-chain,
3. prints the clear value.

{% hint style="warning" %}
User decryption requires the ciphertext to be authorized for the user.

That is why the contract calls `FHE.allow(sum, msg.sender)` before storing it.
{% endhint %}
