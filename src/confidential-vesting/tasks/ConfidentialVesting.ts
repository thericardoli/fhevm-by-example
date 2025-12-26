import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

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
 * Print deployed contract addresses.
 *
 * Example:
 *   - npx hardhat --network localhost vesting:address
 */
task("vesting:address", "Prints the ConfidentialVestingWallet and token addresses")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);

    console.log("ConfidentialVestingWallet address is " + vestingAddress);

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const tokenAddr = await vesting.token();
    const beneficiaryAddr = await vesting.beneficiary();
    const startTime = await vesting.start();
    const durationTime = await vesting.duration();

    console.log("Token address is " + tokenAddr);
    console.log("Beneficiary address is " + beneficiaryAddr);
    console.log("Vesting start: " + startTime);
    console.log("Vesting duration: " + durationTime + " seconds");
  });

/**
 * Initialize the vesting allocation (owner only).
 *
 * Example:
 *   - npx hardhat --network localhost vesting:initialize --amount 1000000
 */
task("vesting:initialize", "Initializes the vesting allocation (owner only)")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .addParam("amount", "Total allocation amount (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);
    console.log(`Initializing allocation with ${amount} tokens...`);

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const tokenAddr = await vesting.token();
    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddr);

    console.log(`Funding vesting wallet with ${amount} tokens...`);
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, caller.address).add64(amount).encrypt();
    const mintTx = await token.connect(caller).mint(vestingAddress, mintInput.handles[0], mintInput.inputProof);
    console.log(`Wait for tx:${mintTx.hash}...`);
    const mintReceipt = await mintTx.wait();
    console.log(`tx:${mintTx.hash} status=${mintReceipt?.status}`);

    const encryptedInput = await fhevm.createEncryptedInput(vestingAddress, caller.address).add64(amount).encrypt();

    const tx = await vesting.connect(caller).initializeAllocation(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Release vested tokens to the beneficiary.
 *
 * Example:
 *   - npx hardhat --network localhost vesting:release
 */
task("vesting:release", "Releases currently vested tokens to beneficiary")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);
    console.log("Releasing vested tokens...");

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);

    const tx = await vesting.connect(caller).release();
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Query the total allocation (encrypted) and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost vesting:allocation
 */
task("vesting:allocation", "Queries and decrypts the total allocation")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const encryptedAllocation = await vesting.totalAllocation();

    if (encryptedAllocation === ethers.ZeroHash) {
      console.log(`Encrypted allocation: ${encryptedAllocation}`);
      console.log("Clear allocation    : 0 (not initialized)");
      return;
    }

    const clearAllocation = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedAllocation,
      vestingAddress,
      caller,
    );

    console.log(`Encrypted allocation: ${encryptedAllocation}`);
    console.log(`Clear allocation    : ${clearAllocation}`);
  });

/**
 * Query the released amount (encrypted) and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost vesting:released
 */
task("vesting:released", "Queries and decrypts the released amount")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const encryptedReleased = await vesting.released();

    if (encryptedReleased === ethers.ZeroHash) {
      console.log(`Encrypted released: ${encryptedReleased}`);
      console.log("Clear released    : 0 (not initialized)");
      return;
    }

    const clearReleased = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedReleased, vestingAddress, caller);

    console.log(`Encrypted released: ${encryptedReleased}`);
    console.log(`Clear released    : ${clearReleased}`);
  });

/**
 * Query the beneficiary's token balance (confidential) and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost vesting:beneficiary-balance
 */
task("vesting:beneficiary-balance", "Queries and decrypts the beneficiary's token balance")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const tokenAddress = await vesting.token();
    const beneficiary = await vesting.beneficiary();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);
    console.log(`Token: ${tokenAddress}`);
    console.log(`Beneficiary: ${beneficiary}`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);
    const encryptedBalance = await token.confidentialBalanceOf(beneficiary);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (no balance)");
      return;
    }

    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenAddress, caller);

    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${clearBalance}`);
  });

/**
 * Query the vesting wallet's token balance (for funding).
 *
 * Example:
 *   - npx hardhat --network localhost vesting:wallet-balance
 */
task("vesting:wallet-balance", "Queries and decrypts the vesting wallet's token balance")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);
    const [caller] = await ethers.getSigners();

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const tokenAddress = await vesting.token();

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);
    console.log(`Token: ${tokenAddress}`);

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddress);
    const encryptedBalance = await token.confidentialBalanceOf(vestingAddress);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (not funded)");
      return;
    }

    console.log(`Encrypted balance: ${encryptedBalance}`);

    try {
      const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenAddress, caller);
      console.log(`Clear balance    : ${clearBalance}`);
    } catch (err) {
      console.log("Clear balance    : (not user-decryptable; contract-owned balance ciphertext)");
      console.log(`Decrypt error    : ${(err as Error)?.message ?? String(err)}`);
    }
  });

/**
 * Query vesting status (current time vs start/duration).
 *
 * Example:
 *   - npx hardhat --network localhost vesting:status
 */
task("vesting:status", "Shows current vesting status")
  .addOptionalParam("vesting", "Optionally specify the vesting wallet address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const vestingAddress = await resolveDeploymentAddress(hre, "ConfidentialVestingWallet", taskArguments.vesting);

    const vesting = await ethers.getContractAt("ConfidentialVestingWallet", vestingAddress);
    const startTime = await vesting.start();
    const durationTime = await vesting.duration();
    const beneficiary = await vesting.beneficiary();
    const owner = await vesting.owner();

    const block = await ethers.provider.getBlock("latest");
    const currentTime = BigInt(block?.timestamp || 0);
    const endTime = startTime + durationTime;

    console.log(`ConfidentialVestingWallet: ${vestingAddress}`);
    console.log(`Owner: ${owner}`);
    console.log(`Beneficiary: ${beneficiary}`);
    console.log(`\nVesting Schedule:`);
    console.log(`  Start time: ${startTime} (${new Date(Number(startTime) * 1000).toISOString()})`);
    console.log(`  End time  : ${endTime} (${new Date(Number(endTime) * 1000).toISOString()})`);
    console.log(`  Duration  : ${durationTime} seconds`);
    console.log(`\nCurrent Status:`);
    console.log(`  Current time: ${currentTime}`);

    if (currentTime < startTime) {
      console.log(`  Status: NOT STARTED (starts in ${startTime - currentTime} seconds)`);
    } else if (currentTime >= endTime) {
      console.log(`  Status: FULLY VESTED`);
    } else {
      const elapsed = currentTime - startTime;
      const remaining = endTime - currentTime;
      const percentVested = (elapsed * 100n) / durationTime;
      console.log(`  Status: IN PROGRESS`);
      console.log(`  Elapsed: ${elapsed} seconds (${percentVested}% vested)`);
      console.log(`  Remaining: ${remaining} seconds`);
    }
  });
