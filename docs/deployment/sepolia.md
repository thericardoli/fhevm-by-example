# Deploy to Sepolia

Deploy your FHEVM contracts to Sepolia testnet.

## Prerequisites

- Node.js LTS (v20, v22, or v24)
- Project dependencies installed (`npm install`)
- Contracts compiled (`npm run compile`)
- Sepolia ETH in your wallet

## Step 1: Get Sepolia ETH

Get test ETH from a faucet:

- [Sepolia Faucet](https://sepoliafaucet.com/)
- [Alchemy Sepolia Faucet](https://www.alchemy.com/faucets/ethereum-sepolia)
- [Infura Sepolia Faucet](https://www.infura.io/faucet/sepolia)

## Step 2: Configure Credentials

Set up your credentials using Hardhat's vars system:

```bash
# Set your wallet mnemonic (12 or 24 words)
npx hardhat vars set MNEMONIC
# Enter your mnemonic when prompted

# Set Infura API key for RPC access
npx hardhat vars set INFURA_API_KEY
# Enter your Infura Project ID when prompted

# (Optional) Set Etherscan API key for contract verification
npx hardhat vars set ETHERSCAN_API_KEY
```

{% hint style="warning" %}
**Security:**

- Never share your mnemonic
- Never commit credentials to version control
- The vars system stores credentials securely on your machine {% endhint %}

## Step 3: Deploy

```bash
npx hardhat --network sepolia deploy
```

Or use the npm script:

```bash
npm run deploy:sepolia
```

Expected output:

```
deploying "FHECounter" (tx: 0x123...)
FHECounter deployed to: 0xYourContractAddress
```

## Step 4: Verify Contract (Optional)

Verify your contract on Etherscan:

```bash
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Step 5: Interact with Contract

Use Hardhat tasks:

```bash
# Check deployed address
npx hardhat --network sepolia task:address

# Interact
npx hardhat --network sepolia task:increment --value 5
npx hardhat --network sepolia task:decrypt-count
```

## Checking Deployment Status

View your transaction on [Sepolia Etherscan](https://sepolia.etherscan.io/):

```
https://sepolia.etherscan.io/address/<YOUR_CONTRACT_ADDRESS>
```

## Troubleshooting

<details>
<summary>Error: insufficient funds</summary>

Your wallet doesn't have enough Sepolia ETH. Get more from a faucet.

</details>

<details>
<summary>Error: MNEMONIC not set</summary>

Run `npx hardhat vars set MNEMONIC` and enter your wallet mnemonic.

</details>

<details>
<summary>Error: network timeout</summary>

Check your Infura API key is correct. Run `npx hardhat vars set INFURA_API_KEY` to update it.

</details>

## Gas Considerations

FHEVM operations use more gas than regular Solidity operations. Ensure your wallet has sufficient Sepolia ETH for:

- Contract deployment
- Function calls with FHE operations
- Multiple test transactions

---

**Next:** [Reference](../reference/README.md)
