
const { ethers } = require("hardhat");

async function main() {
    const network = await ethers.provider.getNetwork();

    console.log("Connected to network:", network.name);
    console.log("Chain ID:", network.chainId.toString());

    const signers = await ethers.getSigners();

    const walletAddress = await signers[0].getAddress();

    console.log("Wallet address:", walletAddress);

    const balance = await ethers.provider.getBalance(walletAddress);

    console.log(
        "Wallet balance:",
        ethers.formatEther(balance),
        "SepoliaETH"
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
