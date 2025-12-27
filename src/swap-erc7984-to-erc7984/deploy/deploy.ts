import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const tokenA = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Token A", "cTKA"],
  });

  const tokenB = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Token B", "cTKB"],
  });

  const swap = await deploy("SwapERC7984ToERC7984", {
    from: deployer,
    log: true,
    args: [tokenA.address, tokenB.address],
  });

  console.log("ExampleERC7984Token(A):", tokenA.address);
  console.log("ExampleERC7984Token(B):", tokenB.address);
  console.log("SwapERC7984ToERC7984  :", swap.address);
};

export default func;
func.id = "deploy_swap_erc7984_to_erc7984";
func.tags = ["SwapERC7984ToERC7984"];
