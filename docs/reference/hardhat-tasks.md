# Hardhat Tasks

Common patterns for Hardhat tasks in FHEVM projects.

## Task Structure

{% code title="tasks/MyContract.ts" %}
```typescript
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("mycontract:action", "Description of what this does")
  .addParam("value", "The value to use")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    
    // Get signer
    const [signer] = await ethers.getSigners();
    
    // Get deployed contract
    const deployment = await hre.deployments.get("MyContract");
    const contract = await ethers.getContractAt("MyContract", deployment.address);
    
    // Execute action
    // ...
  });
```
{% endcode %}

## Common Task Patterns

### Get Contract Address

```typescript
task("task:address", "Print contract address")
  .setAction(async function (_, hre) {
    const deployment = await hre.deployments.get("FHECounter");
    console.log(`Contract address: ${deployment.address}`);
  });
```

### Send Encrypted Input

```typescript
task("task:increment", "Increment counter")
  .addParam("value", "Amount to increment")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    const [signer] = await ethers.getSigners();
    
    const deployment = await hre.deployments.get("FHECounter");
    const contract = await ethers.getContractAt("FHECounter", deployment.address);
    
    // Encrypt the value
    const encrypted = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .add32(Number(args.value))
      .encrypt();
    
    // Send transaction
    const tx = await contract.increment(
      encrypted.handles[0], 
      encrypted.inputProof
    );
    await tx.wait();
    
    console.log(`Incremented by ${args.value}`);
  });
```

### User Decrypt

```typescript
import { FhevmType } from "@fhevm/hardhat-plugin";

task("task:decrypt", "Decrypt and show value")
  .setAction(async function (_, hre) {
    const { ethers, fhevm } = hre;
    const [signer] = await ethers.getSigners();
    
    const deployment = await hre.deployments.get("FHECounter");
    const contract = await ethers.getContractAt("FHECounter", deployment.address);
    
    // Get encrypted handle
    const encryptedValue = await contract.getCount();
    
    // Decrypt
    const decrypted = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedValue,
      deployment.address,
      signer
    );
    
    console.log(`Decrypted value: ${decrypted}`);
  });
```

## Registering Tasks

Import tasks in `hardhat.config.ts`:

```typescript
import "./tasks/FHECounter";
import "./tasks/MyOtherContract";
```

---

**Next:** [Troubleshooting](troubleshooting.md)
