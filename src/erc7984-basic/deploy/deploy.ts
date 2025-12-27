import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployed = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Token", "cTKN", ""],
  });

  console.log("ExampleERC7984Token:", deployed.address);
};

export default func;
func.id = "deploy_erc7984_basic";
func.tags = ["ERC7984Basic"];
