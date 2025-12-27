import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployed = await deploy("HighestDieRoll", { from: deployer, log: true });
  console.log("HighestDieRoll contract:", deployed.address);
};

export default func;
func.id = "deploy_public_decrypt_multiple";
func.tags = ["HighestDieRoll"];
