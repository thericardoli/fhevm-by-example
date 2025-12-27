# Deploy to Localhost

Local deployment for development and testing.

## Prerequisites

- Node.js LTS (v20, v22, or v24)
- Project dependencies installed (`npm install`)
- Contracts compiled (`npm run compile`)

## Step 1: Start Local Node

Open a terminal and start the local FHEVM-ready node:

```bash
npm run chain
```

This starts a Hardhat node with FHEVM precompiles mocked.

{% hint style="info" %}
Keep this terminal open while developing. The node must be running for deployments and
interactions.
{% endhint %}

## Step 2: Deploy Contracts

In a new terminal:

```bash
npx hardhat --network localhost deploy
```

Or use the npm script:

```bash
npm run deploy:localhost
```

## Step 3: Interact with Contracts

Use Hardhat tasks:

```bash
# Check deployed address
npx hardhat --network localhost task:address

# Interact with contract
npx hardhat --network localhost task:increment --value 5
npx hardhat --network localhost task:decrypt-count
```

## Deploy Script Example

{% code title="deploy/deploy.ts" %}

```typescript
import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployed = await deploy("FHECounter", {
    from: deployer,
    log: true,
  });

  console.log(`FHECounter deployed to: ${deployed.address}`);
};

export default func;
func.id = "deploy_fheCounter";
func.tags = ["FHECounter"];
```

{% endcode %}

## Running Tests

```bash
npm test
```

Tests use the local FHEVM mock for encryption/decryption operations.

---

**Next:** [Deploy to Sepolia](sepolia.md)
