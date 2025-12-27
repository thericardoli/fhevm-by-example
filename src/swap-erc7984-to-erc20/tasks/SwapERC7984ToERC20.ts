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
 *   - npx hardhat --network localhost swap-to-erc20:address
 */
task("swap-to-erc20:address", "Prints the SwapERC7984ToERC20 and token addresses")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the ERC7984 token address")
  .addOptionalParam("tokenOut", "Optionally specify the ERC20 token address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC20", taskArguments.swap);
    const tokenInAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.tokenIn);
    const tokenOutAddress = await resolveDeploymentAddress(hre, "ExamplePaymentERC20", taskArguments.tokenOut);

    console.log("SwapERC7984ToERC20 address is " + swapAddress);
    console.log("ExampleERC7984Token (tokenIn) address is " + tokenInAddress);
    console.log("ExamplePaymentERC20 (tokenOut) address is " + tokenOutAddress);
  });

/**
 * Mint ERC7984 (tokenIn) to an account.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:mint-in --amount 100
 *   - npx hardhat --network localhost swap-to-erc20:mint-in --to 0x... --amount 100
 */
task("swap-to-erc20:mint-in", "Mints the ERC7984 tokenIn to an account")
  .addOptionalParam("tokenIn", "Optionally specify the ERC7984 token address")
  .addOptionalParam("to", "Recipient address (defaults to caller)")
  .addParam("amount", "Amount to mint (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const tokenInAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.tokenIn);
    const [caller] = await ethers.getSigners();
    const to = taskArguments.to || caller.address;

    console.log(`ExampleERC7984Token: ${tokenInAddress}`);
    console.log(`Minting ${amount} tokenIn to ${to}...`);

    const tokenIn = await ethers.getContractAt("ExampleERC7984Token", tokenInAddress);
    const encryptedInput = await fhevm.createEncryptedInput(tokenInAddress, caller.address).add64(amount).encrypt();

    const tx = await tokenIn.connect(caller).mint(to, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Mint/fund ERC20 (tokenOut).
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:mint-out --amount 1000
 *   - npx hardhat --network localhost swap-to-erc20:mint-out --to 0x... --amount 1000
 */
task("swap-to-erc20:mint-out", "Mints ERC20 tokenOut (defaults to funding the swap contract)")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenOut", "Optionally specify the ERC20 token address")
  .addOptionalParam("to", "Recipient address (defaults to swap contract)")
  .addParam("amount", "Amount to mint (uint256 base units)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const tokenOutAddress = await resolveDeploymentAddress(hre, "ExamplePaymentERC20", taskArguments.tokenOut);
    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC20", taskArguments.swap);

    const amount = BigInt(taskArguments.amount);
    if (amount < 0n) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    const [caller] = await ethers.getSigners();
    const to = taskArguments.to || swapAddress;

    console.log(`ExamplePaymentERC20: ${tokenOutAddress}`);
    console.log(`Minting ${amount} tokenOut to ${to}...`);

    const tokenOut = await ethers.getContractAt("ExamplePaymentERC20", tokenOutAddress);
    const tx = await tokenOut.connect(caller).mint(to, amount);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Request a swap: transfer ERC7984 tokens to the swap contract.
 * This initiates the swap process and emits SwapRequested event.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:request --amount 100
 */
task("swap-to-erc20:request", "Transfers ERC7984 tokens to swap contract to initiate swap (step 1)")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addOptionalParam("tokenIn", "Optionally specify the ERC7984 token address")
  .addParam("amount", "Amount to swap (clear value)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(taskArguments.amount, 10);
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error("Argument --amount must be a non-negative integer");
    }

    await fhevm.initializeCLIApi();

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC20", taskArguments.swap);
    const tokenInAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.tokenIn);
    const [caller] = await ethers.getSigners();

    console.log(`ExampleERC7984Token: ${tokenInAddress}`);
    console.log(`SwapERC7984ToERC20: ${swapAddress}`);
    console.log(`Requesting swap of ${amount} ERC7984 tokens...`);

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

    // Parse SwapRequested event to get swapId
    const swap = await ethers.getContractAt("SwapERC7984ToERC20", swapAddress);
    const events = await swap.queryFilter(swap.filters.SwapRequested(), receipt?.blockNumber, receipt?.blockNumber);
    if (events.length > 0) {
      const event = events[0] as unknown as { args: { swapId: bigint } };
      const swapId = event.args?.swapId;
      console.log(`SwapRequested event emitted with swapId: ${swapId}`);
      console.log(`\nNext step: wait for decryption proof then run swap-to-erc20:finalize --swap-id ${swapId} ...`);
    }
  });

/**
 * Finalize a swap: provide the decryption proof to receive ERC20 tokens.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:finalize --swap-id 1 --clear-amount 100 --proof 0x...
 */
task("swap-to-erc20:finalize", "Finalizes swap with decryption proof (step 2)")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addParam("swapId", "The swap ID from SwapRequested event")
  .addParam("clearAmount", "The decrypted clear amount (uint64)")
  .addParam("proof", "The decryption proof from KMS")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const swapId = Number.parseInt(taskArguments.swapId, 10);
    const clearAmount = BigInt(taskArguments.clearAmount);

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC20", taskArguments.swap);
    const [caller] = await ethers.getSigners();

    console.log(`SwapERC7984ToERC20: ${swapAddress}`);
    console.log(`Finalizing swap ${swapId} with clearAmount=${clearAmount}...`);

    const swap = await ethers.getContractAt("SwapERC7984ToERC20", swapAddress);

    const abiEncodedClearAmount = ethers.AbiCoder.defaultAbiCoder().encode(["uint64"], [clearAmount]);

    const tx = await swap.connect(caller).finalizeSwap(swapId, abiEncodedClearAmount, taskArguments.proof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Query pending swap status.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:pending --swap-id 1
 */
task("swap-to-erc20:pending", "Queries pending swap status")
  .addOptionalParam("swap", "Optionally specify the swap contract address")
  .addParam("swapId", "The swap ID to query")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const swapId = Number.parseInt(taskArguments.swapId, 10);

    const swapAddress = await resolveDeploymentAddress(hre, "SwapERC7984ToERC20", taskArguments.swap);

    console.log(`SwapERC7984ToERC20: ${swapAddress}`);
    console.log(`Querying pending swap ${swapId}...`);

    const swap = await ethers.getContractAt("SwapERC7984ToERC20", swapAddress);
    const [user, encryptedAmount, finalized] = await swap.pendingSwap(swapId);

    console.log(`User           : ${user}`);
    console.log(`EncryptedAmount: ${encryptedAmount}`);
    console.log(`Finalized      : ${finalized}`);
  });

/**
 * Query ERC7984 confidential balance and decrypt it.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:balance-in --account 0x...
 */
task("swap-to-erc20:balance-in", "Queries and decrypts the ERC7984 (tokenIn) balance")
  .addOptionalParam("tokenIn", "Optionally specify the ERC7984 token address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const tokenInAddress = await resolveDeploymentAddress(hre, "ExampleERC7984Token", taskArguments.tokenIn);
    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`ExampleERC7984Token: ${tokenInAddress}`);
    console.log(`Querying ERC7984 balance for: ${account}`);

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
 * Query ERC20 (tokenOut) balance.
 *
 * Example:
 *   - npx hardhat --network localhost swap-to-erc20:balance-out --account 0x...
 */
task("swap-to-erc20:balance-out", "Queries the ERC20 (tokenOut) balance")
  .addOptionalParam("tokenOut", "Optionally specify the ERC20 token address")
  .addOptionalParam("account", "Account to query (defaults to caller)")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const tokenOutAddress = await resolveDeploymentAddress(hre, "ExamplePaymentERC20", taskArguments.tokenOut);
    const [caller] = await ethers.getSigners();
    const account = taskArguments.account || caller.address;

    console.log(`ExamplePaymentERC20: ${tokenOutAddress}`);
    console.log(`Querying ERC20 balance for: ${account}`);

    const tokenOut = await ethers.getContractAt("ExamplePaymentERC20", tokenOutAddress);
    const balance = await tokenOut.balanceOf(account);

    console.log(`ERC20 balance: ${balance}`);
  });
