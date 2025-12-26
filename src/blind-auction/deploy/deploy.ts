import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const DEFAULT_LOCAL_DURATION_SECONDS = 10 * 60;
const DEFAULT_SEPOLIA_DURATION_SECONDS = 15 * 60;

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;
  const { ethers } = hre;

  const token = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Bid Token", "cBID"],
  });

  const net = await ethers.provider.getNetwork();
  const durationSeconds =
    process.env.AUCTION_DURATION_SECONDS !== undefined
      ? Number.parseInt(process.env.AUCTION_DURATION_SECONDS, 10)
      : net.chainId === 11155111n
        ? DEFAULT_SEPOLIA_DURATION_SECONDS
        : DEFAULT_LOCAL_DURATION_SECONDS;

  if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) {
    throw new Error("AUCTION_DURATION_SECONDS must be a positive integer if set");
  }

  const latestBlock = await ethers.provider.getBlock("latest");
  const start = BigInt(latestBlock?.timestamp ?? Math.floor(Date.now() / 1000));
  const end = start + BigInt(durationSeconds);

  const auction = await deploy("ConfidentialBlindAuction", {
    from: deployer,
    log: true,
    args: [token.address, deployer, start.toString(), end.toString()],
  });

  console.log("ExampleERC7984Token      :", token.address);
  console.log("ConfidentialBlindAuction :", auction.address);
  console.log(
    `Auction window           : start=${start.toString()} end=${end.toString()} (duration=${durationSeconds}s)`,
  );
};

export default func;
func.id = "deploy_blind_auction";
func.tags = ["BlindAuction"];
