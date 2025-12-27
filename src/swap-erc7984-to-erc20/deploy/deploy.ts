import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const token = await deploy("ExampleERC7984Token", {
    from: deployer,
    log: true,
    args: ["Confidential Token", "cTKN"],
  });

  const paymentToken = await deploy("ExamplePaymentERC20", {
    from: deployer,
    log: true,
  });

  const swap = await deploy("SwapERC7984ToERC20", {
    from: deployer,
    log: true,
    args: [token.address, paymentToken.address],
  });

  console.log("ExampleERC7984Token :", token.address);
  console.log("ExamplePaymentERC20 :", paymentToken.address);
  console.log("SwapERC7984ToERC20  :", swap.address);
};

export default func;
func.id = "deploy_swap_erc7984_to_erc20";
func.tags = ["SwapERC7984ToERC20"];
