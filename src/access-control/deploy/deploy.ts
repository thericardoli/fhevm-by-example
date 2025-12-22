import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;
  const { ethers } = hre;

  const operatorDeployment = await deploy("CapabilityOperator", {
    from: deployer,
    log: true,
  });

  const vaultDeployment = await deploy("CapabilityVault", {
    from: deployer,
    log: true,
  });

  console.log("CapabilityOperator contract:", operatorDeployment.address);
  console.log("CapabilityVault contract:", vaultDeployment.address);

  // Whitelist operator by default so the example is immediately usable.
  const vault = await ethers.getContractAt("CapabilityVault", vaultDeployment.address);
  const tx = await vault.connect(await ethers.getSigner(deployer)).registerOperator(operatorDeployment.address, true);
  console.log(`Whitelisting operator... tx:${tx.hash}`);
  await tx.wait();
};

export default func;
func.id = "deploy_access_control";
func.tags = ["AccessControl"];
