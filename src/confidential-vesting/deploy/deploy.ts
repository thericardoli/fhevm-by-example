import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;
  const { ethers } = hre;

  const token = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Token", "cTKN"],
  });

  // Example: 1 hour vesting starting at the latest block timestamp
  const latestBlock = await ethers.provider.getBlock("latest");
  const start = latestBlock?.timestamp ?? Math.floor(Date.now() / 1000);
  const duration = 3600; // 1 hour

  // Note: In production, beneficiary would be a different address
  const vesting = await deploy("ConfidentialVestingWallet", {
    from: deployer,
    log: true,
    args: [token.address, deployer, start, duration],
  });

  console.log("ExampleERC7984Token       :", token.address);
  console.log("ConfidentialVestingWallet :", vesting.address);
  console.log("Vesting start             :", new Date(start * 1000).toISOString());
  console.log("Vesting duration          :", duration, "seconds");
};

export default func;
func.id = "deploy_confidential_vesting";
func.tags = ["ConfidentialVesting"];
