
const { ethers } = require("hardhat");

async function main() {
    console.log("Deploying FreelanceEscrow to Sepolia...");

    const [deployer] = await ethers.getSigners();

    console.log("Deploying wallet:", deployer.address);

    const balance = await ethers.provider.getBalance(deployer.address);

    console.log(
        "Wallet balance:",
        ethers.formatEther(balance),
        "SepoliaETH"
    );

    const FreelanceEscrow = await ethers.getContractFactory(
        "FreelanceEscrow"
    );

    const escrow = await FreelanceEscrow.deploy();

    await escrow.waitForDeployment();

    const contractAddress = await escrow.getAddress();

    console.log("FreelanceEscrow deployed successfully!");
    console.log("Contract address:", contractAddress);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
