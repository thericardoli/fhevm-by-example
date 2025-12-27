import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployed = await deploy("UserDecryptSingleValue", { from: deployer, log: true });
  console.log("UserDecryptSingleValue contract:", deployed.address);
};

export default func;
func.id = "deploy_user_decrypt_single";
func.tags = ["UserDecryptSingleValue"];
