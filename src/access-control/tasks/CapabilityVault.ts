import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";
import type { TaskArguments } from "hardhat/types";

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "string") {
    throw new Error(`Argument --${label} must be a string`);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Argument --${label} must be true|false`);
}

async function resolveDeploymentAddress(
  hre: HardhatRuntimeEnvironment,
  name: string,
  explicit?: string,
): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get(name);
  return deployment.address;
}

/**
 * Example:
 *   - npx hardhat --network localhost access-control:address
 *   - npx hardhat --network sepolia access-control:address
 */
task("access-control:address", "Prints CapabilityVault and CapabilityOperator addresses")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .addOptionalParam("operator", "Optionally specify the CapabilityOperator address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const vault = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);
    const operator = await resolveDeploymentAddress(hre, "CapabilityOperator", taskArguments.operator);

    console.log("CapabilityVault address is " + vault);
    console.log("CapabilityOperator address is " + operator);
  });

/**
 * Whitelist or de-whitelist an operator in the vault.
 *
 * Example:
 *   - npx hardhat --network localhost access-control:register-operator --allowed true
 *   - npx hardhat --network sepolia access-control:register-operator --operator 0x... --allowed true
 */
task("access-control:register-operator", "Calls CapabilityVault.registerOperator(operator, allowed)")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .addOptionalParam("operator", "Optionally specify the CapabilityOperator address")
  .addOptionalParam("allowed", "true|false (default: true)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const vaultAddress = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);
    const operatorAddress = await resolveDeploymentAddress(hre, "CapabilityOperator", taskArguments.operator);

    const allowed = taskArguments.allowed === undefined ? true : parseBoolean(taskArguments.allowed, "allowed");

    const [caller] = await ethers.getSigners();

    console.log(`CapabilityVault: ${vaultAddress}`);
    console.log(`CapabilityOperator: ${operatorAddress}`);

    const vault = await ethers.getContractAt("CapabilityVault", vaultAddress);

    const tx = await vault.connect(caller).registerOperator(operatorAddress, allowed);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Encrypt and set the caller's secret into the vault.
 *
 * Example:
 *   - npx hardhat --network localhost access-control:set-secret --value 2025
 *   - npx hardhat --network sepolia access-control:set-secret --value 2025
 */
task("access-control:set-secret", "Encrypts a uint32 and calls CapabilityVault.setMySecret")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .addParam("value", "The clear uint32 value to encrypt")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Argument --value must be a non-negative integer");
    }

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const vaultAddress = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);

    const [caller] = await ethers.getSigners();

    console.log(`CapabilityVault: ${vaultAddress}`);

    const vault = await ethers.getContractAt("CapabilityVault", vaultAddress);

    const encryptedInput = await fhevm.createEncryptedInput(vaultAddress, caller.address).add32(value).encrypt();

    const tx = await vault.connect(caller).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Read and user-decrypt the caller's secret.
 *
 * Example:
 *   - npx hardhat --network localhost access-control:get-secret
 *   - npx hardhat --network sepolia access-control:get-secret
 */
task("access-control:get-secret", "Calls getMySecret() and user-decrypts it")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const vaultAddress = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);

    const [caller] = await ethers.getSigners();

    const vault = await ethers.getContractAt("CapabilityVault", vaultAddress);
    const encrypted = await vault.connect(caller).getMySecret();

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, vaultAddress, caller);

    console.log(`Encrypted secret: ${encrypted}`);
    console.log(`Clear secret    : ${clear}`);
  });

/**
 * Compute secret+1 via the operator path.
 * Requires: operator whitelisted and secret set.
 *
 * Example:
 *   - npx hardhat --network localhost access-control:compute-plus-one
 *   - npx hardhat --network sepolia access-control:compute-plus-one
 */
task("access-control:compute-plus-one", "Calls computeMySecretPlusOneViaOperator(operator) and decrypts lastResult")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .addOptionalParam("operator", "Optionally specify the CapabilityOperator address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const vaultAddress = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);
    const operatorAddress = await resolveDeploymentAddress(hre, "CapabilityOperator", taskArguments.operator);

    const [caller] = await ethers.getSigners();

    console.log(`CapabilityVault: ${vaultAddress}`);
    console.log(`CapabilityOperator: ${operatorAddress}`);

    const vault = await ethers.getContractAt("CapabilityVault", vaultAddress);

    const tx = await vault.connect(caller).computeMySecretPlusOneViaOperator(operatorAddress);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);

    const encryptedOut = await vault.connect(caller).getMyLastResult();
    const clearOut = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedOut, vaultAddress, caller);

    console.log(`Encrypted lastResult: ${encryptedOut}`);
    console.log(`Clear lastResult    : ${clearOut}`);
  });

/**
 * Read and decrypt the caller's last result.
 * Example:
 *   - npx hardhat --network localhost access-control:get-last-result
 *   - npx hardhat --network sepolia access-control:get-last-result
 */
task("access-control:get-last-result", "Calls getMyLastResult() and user-decrypts it")
  .addOptionalParam("vault", "Optionally specify the CapabilityVault address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    if (fhevm.isMock) {
      await fhevm.createInstance();
    } else {
      await fhevm.initializeCLIApi();
    }

    const vaultAddress = await resolveDeploymentAddress(hre, "CapabilityVault", taskArguments.vault);

    const [caller] = await ethers.getSigners();

    const vault = await ethers.getContractAt("CapabilityVault", vaultAddress);
    const encrypted = await vault.connect(caller).getMyLastResult();

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, vaultAddress, caller);

    console.log(`Encrypted lastResult: ${encrypted}`);
    console.log(`Clear lastResult    : ${clear}`);
  });
