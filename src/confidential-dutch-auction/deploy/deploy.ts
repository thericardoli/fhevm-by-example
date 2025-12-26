import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const DEFAULT_LOCAL_DURATION_SECONDS = 10 * 60;
const DEFAULT_SEPOLIA_DURATION_SECONDS = 30 * 60;

const DEFAULT_LOCAL_START_PRICE = 10;
const DEFAULT_LOCAL_END_PRICE = 2;

const DEFAULT_LOCAL_INVENTORY_OUT = 1_000;
const DEFAULT_SEPOLIA_INVENTORY_OUT = 10_000;

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;
  const { ethers, fhevm } = hre;

  const tokenIn = await deploy("ExampleERC7984TokenIn", {
    from: deployer,
    log: true,
    contract: "ExampleERC7984Token",
    args: ["Confidential Payment Token", "cIN"],
  });

  const tokenOut = await deploy("ExampleERC7984TokenOut", {
    from: deployer,
    log: true,
    contract: "ExampleERC7984Token",
    args: ["Confidential Sold Token", "cOUT"],
  });

  const net = await ethers.provider.getNetwork();
  const durationSeconds =
    process.env.AUCTION_DURATION_SECONDS !== undefined
      ? Number.parseInt(process.env.AUCTION_DURATION_SECONDS, 10)
      : net.chainId === 11155111n
        ? DEFAULT_SEPOLIA_DURATION_SECONDS
        : DEFAULT_LOCAL_DURATION_SECONDS;

  const startPrice =
    process.env.AUCTION_START_PRICE !== undefined
      ? Number.parseInt(process.env.AUCTION_START_PRICE, 10)
      : DEFAULT_LOCAL_START_PRICE;

  const endPrice =
    process.env.AUCTION_END_PRICE !== undefined
      ? Number.parseInt(process.env.AUCTION_END_PRICE, 10)
      : DEFAULT_LOCAL_END_PRICE;

  const inventoryOut =
    process.env.AUCTION_INVENTORY_OUT !== undefined
      ? Number.parseInt(process.env.AUCTION_INVENTORY_OUT, 10)
      : net.chainId === 11155111n
        ? DEFAULT_SEPOLIA_INVENTORY_OUT
        : DEFAULT_LOCAL_INVENTORY_OUT;

  if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) {
    throw new Error("AUCTION_DURATION_SECONDS must be a positive integer if set");
  }
  if (!Number.isInteger(startPrice) || startPrice <= 0) {
    throw new Error("AUCTION_START_PRICE must be a positive integer if set");
  }
  if (!Number.isInteger(endPrice) || endPrice <= 0) {
    throw new Error("AUCTION_END_PRICE must be a positive integer if set");
  }
  if (startPrice < endPrice) {
    throw new Error("Invalid price curve: AUCTION_START_PRICE must be >= AUCTION_END_PRICE");
  }
  if (!Number.isInteger(inventoryOut) || inventoryOut < 0) {
    throw new Error("AUCTION_INVENTORY_OUT must be a non-negative integer if set");
  }

  const latestBlock = await ethers.provider.getBlock("latest");
  const start = BigInt(latestBlock?.timestamp ?? Math.floor(Date.now() / 1000));
  const end = start + BigInt(durationSeconds);

  const auction = await deploy("ConfidentialDutchAuction", {
    from: deployer,
    log: true,
    args: [tokenIn.address, tokenOut.address, deployer, start.toString(), end.toString(), startPrice, endPrice],
  });

  if (auction.newlyDeployed && inventoryOut > 0) {
    await fhevm.initializeCLIApi();
    const [signer0] = await ethers.getSigners();
    const tokenOutCtr = await ethers.getContractAt("ExampleERC7984Token", tokenOut.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(tokenOut.address, signer0.address)
      .add64(inventoryOut)
      .encrypt();

    const tx = await tokenOutCtr.mint(auction.address, encryptedInput.handles[0], encryptedInput.inputProof);
    await tx.wait();
  }

  console.log("ExampleERC7984TokenIn      :", tokenIn.address);
  console.log("ExampleERC7984TokenOut     :", tokenOut.address);
  console.log("ConfidentialDutchAuction   :", auction.address);
  console.log(
    `Auction window             : start=${start.toString()} end=${end.toString()} (duration=${durationSeconds}s)`,
  );
  console.log(`Price curve (tokenIn/tokenOut): start=${startPrice} end=${endPrice}`);
  console.log(`Seed inventoryOut           : ${inventoryOut}`);
};

export default func;
func.id = "deploy_confidential_dutch_auction";
func.tags = ["ConfidentialDutchAuction"];
