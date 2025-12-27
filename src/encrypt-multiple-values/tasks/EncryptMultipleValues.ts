import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "string") throw new Error(`Argument --${label} must be a string`);
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Argument --${label} must be true|false`);
}

async function resolveAddress(hre: HardhatRuntimeEnvironment, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get("EncryptMultipleValues");
  return deployment.address;
}

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the EncryptMultipleValues address")
  .addOptionalParam("address", "Optionally specify the EncryptMultipleValues address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveAddress(hre, taskArguments.address);
    console.log("EncryptMultipleValues address is " + address);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
 *   - npx hardhat --network sepolia task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
 */
task("task:initialize", "Encrypts (bool,uint32,address) and calls EncryptMultipleValues.initialize")
  .addOptionalParam("address", "Optionally specify the EncryptMultipleValues address")
  .addParam("a", "true|false (bool)")
  .addParam("b", "uint32")
  .addParam("c", "address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const a = parseBoolean(taskArguments.a, "a");
    const b = Number.parseInt(taskArguments.b, 10);
    const c = taskArguments.c as string;
    if (!Number.isInteger(b) || b < 0) throw new Error("Argument --b must be a non-negative integer");
    if (!ethers.isAddress(c)) throw new Error("Argument --c must be an address");

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("EncryptMultipleValues", address);

    const input = fhevm.createEncryptedInput(address, caller.address);
    input.addBool(a);
    input.add32(b);
    input.addAddress(c);
    const enc = await input.encrypt();

    const tx = await contract
      .connect(caller)
      .initialize(enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:decrypt
 *   - npx hardhat --network sepolia task:decrypt
 */
task("task:decrypt", "Reads (encryptedBool, encryptedUint32, encryptedAddress) and user-decrypts them")
  .addOptionalParam("address", "Optionally specify the EncryptMultipleValues address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveAddress(hre, taskArguments.address);
    const [caller] = await ethers.getSigners();

    const contract = await ethers.getContractAt("EncryptMultipleValues", address);

    const encryptedBool = await contract.encryptedBool();
    const encryptedUint32 = await contract.encryptedUint32();
    const encryptedAddress = await contract.encryptedAddress();

    if (
      encryptedBool === ethers.ZeroHash &&
      encryptedUint32 === ethers.ZeroHash &&
      encryptedAddress === ethers.ZeroHash
    ) {
      console.log(`EncryptMultipleValues: ${address}`);
      console.log("All handles are 0x00..00 (uninitialized)");
      return;
    }

    const clearBool = await fhevm.userDecryptEbool(encryptedBool, address, caller);
    const clearUint32 = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, address, caller);
    const clearAddr = await fhevm.userDecryptEaddress(encryptedAddress, address, caller);

    console.log(`EncryptMultipleValues: ${address}`);
    console.log(`Clear bool   : ${clearBool}`);
    console.log(`Clear uint32 : ${clearUint32}`);
    console.log(`Clear address: ${clearAddr}`);
  });
