import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedSingle = await deploy("EncryptSingleValue", {
    from: deployer,
    log: true,
  });

  const deployedMultiple = await deploy("EncryptMultipleValues", {
    from: deployer,
    log: true,
  });

  console.log("EncryptSingleValue contract:", deployedSingle.address);
  console.log("EncryptMultipleValues contract:", deployedMultiple.address);
};

export default func;
func.id = "deploy_encrypt";
func.tags = ["Encrypt"];
