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
 *   - npx hardhat --network localhost swap-7984:address
 */
task("swap-7984:address", "Prints the SwapERC7984ToERC7984 and token addresses")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the tokenIn address")
  .addOptionalParam("tokenOut", "Optionally specify the tokenOut address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);

    console.log("SwapERC7984ToERC7984 address is " + swapAddress);

    const { ethers } = hre;
    const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);
    const tokenInAddr = await swap.tokenIn();
    const tokenOutAddr = await swap.tokenOut();

    console.log("TokenIn (ERC7984) address is " + tokenInAddr);
    console.log("TokenOut (ERC7984) address is " + tokenOutAddr);
  });

/**
 * Mint tokenIn (ERC7984) to an account.
 *
 * Example:
 *   - npx hardhat --network localhost swap-7984:mint-in --amount 100
 *   - npx hardhat --network localhost swap-7984:mint-in --to 0x... --amount 100
 */
task("swap-7984:mint-in", "Mints ERC7984 tokenIn to an account")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the tokenIn address")
  .addOptionalParam("to", "Recipient address (defaults to caller)")
  .addParam("amount", "Amount to mint (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);
    const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);

    const tokenInAddress = taskArguments.tokenIn || (await swap.tokenIn());
    const [caller] = await ethers.getSigners();
    const to = taskArguments.to || caller.address;

    console.log(`TokenIn (ERC7984): ${tokenInAddress}`);
    console.log(`Minting ${amount} tokenIn to ${to}...`);

    const tokenIn = await ethers.getContractAt("ExampleERC7984Token", tokenInAddress);
    const encryptedInput = await fhevm.createEncryptedInput(tokenInAddress, caller.address).add64(amount).encrypt();

    const tx = await tokenIn.connect(caller).mint(to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Mint tokenOut (ERC7984).
 *
 * Example:
 *   - npx hardhat --network localhost swap-7984:mint-out --amount 100
 *   - npx hardhat --network localhost swap-7984:mint-out --to 0x... --amount 100
 */
task("swap-7984:mint-out", "Mints ERC7984 tokenOut (defaults to funding the swap contract)")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenOut", "Optionally specify the tokenOut address")
  .addOptionalParam("to", "Recipient address (defaults to swap contract)")
  .addParam("amount", "Amount to mint (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);
    const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);

    const tokenOutAddress = taskArguments.tokenOut || (await swap.tokenOut());
    const [caller] = await ethers.getSigners();
    const to = taskArguments.to || swapAddress;

    console.log(`TokenOut (ERC7984): ${tokenOutAddress}`);
    console.log(`Minting ${amount} tokenOut to ${to}...`);

    const tokenOut = await ethers.getContractAt("ExampleERC7984Token", tokenOutAddress);
    const encryptedInput = await fhevm.createEncryptedInput(tokenOutAddress, caller.address).add64(amount).encrypt();

    const tx = await tokenOut.connect(caller).mint(to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Execute a swap: transfer tokenIn to the swap contract, which atomically sends tokenOut.
 * This is an atomic 1:1 swap (no decryption needed).
 *
 * Example:
 *   - npx hardhat --network localhost swap-7984:swap --amount 100
 */
task("swap-7984:swap", "Swaps ERC7984 tokenIn for ERC7984 tokenOut (1:1, atomic)")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the tokenIn address")
  .addParam("amount", "Amount to swap (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);

    // Get tokenIn address from swap contract
    const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);
    const tokenInAddress = taskArguments.tokenIn || (await swap.tokenIn());

    const [caller] = await ethers.getSigners();

    console.log(`TokenIn (ERC7984): ${tokenInAddress}`);
    console.log(`SwapERC7984ToERC7984: ${swapAddress}`);
    console.log(`Swapping ${amount} tokenIn for tokenOut (1:1, atomic)...`);

    const tokenIn = await ethers.getContractAt("ExampleERC7984Token", tokenInAddress);

    const encryptedInput = await fhevm.createEncryptedInput(tokenInAddress, caller.address).add64(amount).encrypt();

    const tx = await tokenIn
      .connect(caller)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](swapAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x");
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
    console.log("Swap completed atomically!");
  });

/**
 * Query ERC7984 tokenIn balance and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost swap-7984:balance-in --account 0x...
 */
task("swap-7984:balance-in", "Queries and decrypts the tokenIn (ERC7984) balance")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the tokenIn address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    let tokenInAddress = taskArguments.tokenIn;
    if (!tokenInAddress) {
      const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);
      const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);
      tokenInAddress = await swap.tokenIn();
    }

    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`TokenIn (ERC7984): ${tokenInAddress}`);
    console.log(`Querying balance for: ${account}`);

    const tokenIn = await ethers.getContractAt("ExampleERC7984Token", tokenInAddress);
    const encryptedBalance = await tokenIn.confidentialBalanceOf(account);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (no balance)");
      return;
    }

    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenInAddress, caller);

    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${clearBalance}`);
  });

/**
 * Query ERC7984 tokenOut balance and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost swap-7984:balance-out --account 0x...
 */
task("swap-7984:balance-out", "Queries and decrypts the tokenOut (ERC7984) balance")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenOut", "Optionally specify the tokenOut address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    let tokenOutAddress = taskArguments.tokenOut;
    if (!tokenOutAddress) {
      const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC7984", taskArguments.swap);
      const swap = await ethers.getContractAt("SwapERC7984ToERC7984", swapAddress);
      tokenOutAddress = await swap.tokenOut();
    }

    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`TokenOut (ERC7984): ${tokenOutAddress}`);
    console.log(`Querying balance for: ${account}`);

    const tokenOut = await ethers.getContractAt("ExampleERC7984Token", tokenOutAddress);
    const encryptedBalance = await tokenOut.confidentialBalanceOf(account);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Clear balance    : 0 (no balance)");
      return;
    }

    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenOutAddress, caller);

    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${clearBalance}`);
  });
