import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const userSingle = await deploy("UserDecryptSingleValue", { from: deployer, log: true });
  const userMulti = await deploy("UserDecryptMultipleValues", { from: deployer, log: true });
  const publicSingle = await deploy("HeadsOrTails", { from: deployer, log: true });
  const publicMulti = await deploy("HighestDieRoll", { from: deployer, log: true });

  console.log("UserDecryptSingleValue contract:", userSingle.address);
  console.log("UserDecryptMultipleValues contract:", userMulti.address);
  console.log("HeadsOrTails contract:", publicSingle.address);
  console.log("HighestDieRoll contract:", publicMulti.address);
};

export default func;
func.id = "deploy_decrypt";
func.tags = ["Decrypt"];
