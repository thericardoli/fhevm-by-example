import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import { ethers as EthersT } from "ethers";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveAddress(hre: HardhatRuntimeEnvironment, name: string, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get(name);
  return deployment.address;
}

function parseSignerIndex(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== "string") throw new Error("Argument --signer must be a string");
  const idx = Number.parseInt(value, 10);
  if (!Number.isInteger(idx) || idx < 0) throw new Error("Argument --signer must be a non-negative integer");
  return idx;
}

async function resolveSigner(hre: HardhatRuntimeEnvironment, idx: number) {
  const signers = await hre.ethers.getSigners();
  if (idx >= signers.length) {
    throw new Error(`Signer index ${idx} is out of range (have ${signers.length} signers)`);
  }
  return signers[idx];
}

async function resolveAuctionAndTokens(hre: HardhatRuntimeEnvironment, auctionExplicit?: string) {
  const auctionAddr = await resolveAddress(hre, "ConfidentialDutchAuction", auctionExplicit);
  const auction = await hre.ethers.getContractAt("ConfidentialDutchAuction", auctionAddr);
  const tokenIn = await auction.tokenIn();
  const tokenOut = await auction.tokenOut();
  return { auctionAddr, auction, tokenIn, tokenOut };
}

task("confidential-dutch-auction:addresses", "Prints the ConfidentialDutchAuction + token addresses")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { auctionAddr, tokenIn, tokenOut } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);
    console.log(`ConfidentialDutchAuction : ${auctionAddr}`);
    console.log(`tokenIn (ERC7984)        : ${tokenIn}`);
    console.log(`tokenOut (ERC7984)       : ${tokenOut}`);
  });

task("confidential-dutch-auction:signers", "Prints signer addresses (by index)")
  .addOptionalParam("count", "How many signers to print (default: 5)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const countRaw = args.count ?? "5";
    if (typeof countRaw !== "string") throw new Error("Argument --count must be a string");
    const count = Number.parseInt(countRaw, 10);
    if (!Number.isInteger(count) || count <= 0) throw new Error("Argument --count must be a positive integer");

    const signers = await hre.ethers.getSigners();
    for (let i = 0; i < Math.min(count, signers.length); i++) {
      console.log(`signer[${i}]: ${signers[i].address}`);
    }
  });

task("confidential-dutch-auction:fund", "Sends ETH to a recipient to pay for gas (Sepolia helper)")
  .addOptionalParam("to", "Recipient address")
  .addOptionalParam("tosigner", "Recipient signer index (alternative to --to)")
  .addOptionalParam("fromsigner", "Sender signer index (default: 0)")
  .addOptionalParam("amount", "Amount in ETH (default: 0.02)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;

    const fromIdx = parseSignerIndex(args.fromsigner);
    const from = await resolveSigner(hre, fromIdx);

    let to = args.to as string | undefined;
    if (!to) {
      const toIdx = parseSignerIndex(args.tosigner);
      const toSigner = await resolveSigner(hre, toIdx);
      to = toSigner.address;
    }

    const amountEthRaw = (args.amount ?? "0.02") as string;
    if (typeof amountEthRaw !== "string") throw new Error("Argument --amount must be a string");
    const value = ethers.parseEther(amountEthRaw);

    const tx = await from.sendTransaction({ to, value });
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:mint-in", "Mints tokenIn to a recipient (deployer-only)")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addParam("to", "Recipient address")
  .addParam("amount", "Clear uint64 amount")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(args.amount as string, 10);
    if (!Number.isInteger(amount) || amount < 0) throw new Error("Argument --amount must be a non-negative integer");

    const { tokenIn } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);

    await fhevm.initializeCLIApi();

    const [deployer] = await ethers.getSigners();
    const tokenInCtr = await ethers.getContractAt("ExampleERC7984Token", tokenIn);

    const encryptedInput = await fhevm.createEncryptedInput(tokenIn, deployer.address).add64(amount).encrypt();
    const tx = await tokenInCtr.mint(args.to as string, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:fund-inventory", "Mints tokenOut inventory to the auction (deployer-only)")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addParam("amount", "Clear uint64 amount to mint to the auction")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amount = Number.parseInt(args.amount as string, 10);
    if (!Number.isInteger(amount) || amount < 0) throw new Error("Argument --amount must be a non-negative integer");

    const { auctionAddr, tokenOut } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);

    await fhevm.initializeCLIApi();

    const [deployer] = await ethers.getSigners();
    const tokenOutCtr = await ethers.getContractAt("ExampleERC7984Token", tokenOut);

    const encryptedInput = await fhevm.createEncryptedInput(tokenOut, deployer.address).add64(amount).encrypt();
    const tx = await tokenOutCtr.mint(auctionAddr, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:buy", "Buys via confidentialTransferAndCall(tokenIn -> auction)")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .addParam("amountin", "Clear uint64 tokenIn amount")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const amountIn = Number.parseInt(args.amountin as string, 10);
    if (!Number.isInteger(amountIn) || amountIn < 0) {
      throw new Error("Argument --amountin must be a non-negative integer");
    }

    const { auctionAddr, auction, tokenIn } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);

    await fhevm.initializeCLIApi();

    const buyer = await resolveSigner(hre, parseSignerIndex(args.signer));
    const tokenInCtr = await ethers.getContractAt("ExampleERC7984Token", tokenIn);

    const price = await auction.currentPrice();
    console.log(`Current price (tokenIn/tokenOut): ${price.toString()}`);

    const encryptedInput = await fhevm.createEncryptedInput(tokenIn, buyer.address).add64(amountIn).encrypt();
    const tx = await tokenInCtr
      .connect(buyer)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](auctionAddr, encryptedInput.handles[0], encryptedInput.inputProof, "0x");
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:close", "Closes the auction (after end time) and snapshots remaining inventory")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const { auctionAddr } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialDutchAuction", auctionAddr);

    const net = await ethers.provider.getNetwork();
    if (net.chainId === 31337n) {
      const end: bigint = await auction.end();
      const latest = await ethers.provider.getBlock("latest");
      const now = BigInt(latest?.timestamp ?? 0);
      if (now < end) {
        await ethers.provider.send("evm_setNextBlockTimestamp", [Number(end + 1n)]);
        await ethers.provider.send("evm_mine", []);
      }
    }

    const tx = await auction.connect(caller).close();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:reveal-remaining", "Public-decrypts remainingOutAtClose and prints proof payload")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;
    const { auctionAddr } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);
    const auction = await ethers.getContractAt("ConfidentialDutchAuction", auctionAddr);

    await fhevm.initializeCLIApi();

    const encRemaining: string = await auction.encryptedRemainingOutAtClose();
    const results = await fhevm.publicDecrypt([encRemaining]);
    const decoded = EthersT.AbiCoder.defaultAbiCoder().decode(["uint64"], results.abiEncodedClearValues)[0] as bigint;

    console.log(`Encrypted remainingOut handle: ${encRemaining}`);
    console.log(`Clear remainingOut          : ${decoded.toString()}`);
    console.log(`abiEncodedClearValues       : ${results.abiEncodedClearValues}`);
    console.log(`decryptionProof             : ${results.decryptionProof}`);
  });

task("confidential-dutch-auction:record-remaining", "Records remainingOut on-chain by verifying a public decrypt proof")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addParam("abi", "abiEncodedClearValues from task:reveal-remaining")
  .addParam("proof", "decryptionProof from task:reveal-remaining")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const { auctionAddr } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialDutchAuction", auctionAddr);

    const tx = await auction.connect(caller).recordAndVerifyRemainingOut(args.abi as string, args.proof as string);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:claim-proceeds", "Seller claims all tokenIn proceeds after close")
  .addOptionalParam("auction", "Optionally specify the ConfidentialDutchAuction address")
  .addOptionalParam("signer", "Signer index to use (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers } = hre;
    const { auctionAddr } = await resolveAuctionAndTokens(hre, args.auction as string | undefined);
    const caller = await resolveSigner(hre, parseSignerIndex(args.signer));
    const auction = await ethers.getContractAt("ConfidentialDutchAuction", auctionAddr);
    const tx = await auction.connect(caller).claimProceeds();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("confidential-dutch-auction:decrypt-balance", "Debug: user-decrypt an ERC7984 balance")
  .addParam("token", "Token address")
  .addOptionalParam("account", "Account to decrypt (defaults to --signer)")
  .addOptionalParam("signer", "Signer index for user decryption (default: 0)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const signer = await resolveSigner(hre, parseSignerIndex(args.signer));
    const account = (args.account as string | undefined) ?? signer.address;
    const tokenAddr = args.token as string;

    const token = await ethers.getContractAt("ExampleERC7984Token", tokenAddr);
    const encryptedBalance = await token.confidentialBalanceOf(account);

    if (encryptedBalance === ethers.ZeroHash) {
      console.log(`Encrypted balance: ${encryptedBalance}`);
      console.log("Balance is likely 0 (or an uninitialized handle).");
      return;
    }

    const bal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, tokenAddr, signer);
    console.log(`Account          : ${account}`);
    console.log(`Encrypted balance: ${encryptedBalance}`);
    console.log(`Clear balance    : ${bal.toString()}`);
  });
