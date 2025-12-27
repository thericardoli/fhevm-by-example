import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const token = await deploy("ExampleERC20Token", {
    from: deployer,
    log: true,
    args: ["Example ERC20", "TKN", 18],
  });

  const wrapper = await deploy("ERC20ToERC7984Wrapper", {
    from: deployer,
    log: true,
    args: [token.address, "Confidential Wrapped TKN", "cwTKN"],
  });

  const erc20 = await hre.ethers.getContractAt("ExampleERC20Token", token.address);
  await (await erc20.mint(deployer, hre.ethers.parseUnits("1000", 18))).wait();

  console.log("ExampleERC20Token     :", token.address);
  console.log("ERC20ToERC7984Wrapper :", wrapper.address);
};

export default func;
func.id = "deploy_erc7984_wrapper";
func.tags = ["ERC7984Wrapper"];
