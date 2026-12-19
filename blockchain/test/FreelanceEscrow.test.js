
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("FreelanceEscrow", function () {
    let escrow;
    let client;
    let freelancer;
    let outsider;

    const amount = ethers.parseEther("1");
    const workDuration = 3 * 24 * 60 * 60;

    const ACCEPTANCE_PERIOD = 7 * 24 * 60 * 60;
    const REVIEW_PERIOD = 7 * 24 * 60 * 60;

    const workHash = ethers.id("freelance-project-completed");

    async function createAndFundProject() {
        await escrow.connect(client).createProject(
            freelancer.address,
            amount,
            workDuration
        );

        const id = await escrow.projectCount();

        await escrow.connect(client).depositFunds(id, {
            value: amount
        });

        return id;
    }

    async function acceptAndSubmitProject() {
        const id = await createAndFundProject();

        await escrow.connect(freelancer).acceptProject(id);
        await escrow.connect(freelancer).submitWork(id, workHash);

        return id;
    }

    beforeEach(async function () {
        [client, freelancer, outsider] = await ethers.getSigners();

        const Escrow = await ethers.getContractFactory("FreelanceEscrow");

        escrow = await Escrow.deploy();
        await escrow.waitForDeployment();
    });

    // PROJECT CREATION

    describe("Project Creation", function () {
        it("should create a project successfully", async function () {
            await escrow.connect(client).createProject(
                freelancer.address,
                amount,
                workDuration
            );

            const project = await escrow.projects(1);

            expect(project.client).to.equal(client.address);
            expect(project.freelancer).to.equal(freelancer.address);
            expect(project.amount).to.equal(amount);
            expect(project.status).to.equal(0n);
        });

        it("should reject an invalid freelancer address", async function () {
            await expect(
                escrow.connect(client).createProject(
                    ethers.ZeroAddress,
                    amount,
                    workDuration
                )
            ).to.be.revertedWithCustomError(escrow, "InvalidAddress");
        });

        it("should reject zero project amount", async function () {
            await expect(
                escrow.connect(client).createProject(
                    freelancer.address,
                    0,
                    workDuration
                )
            ).to.be.revertedWithCustomError(escrow, "InvalidAmount");
        });
    });

    // FUNDING

    describe("Funding", function () {
        it("should accept the exact ETH amount", async function () {
            const id = await createAndFundProject();

            const project = await escrow.projects(id);

            expect(project.status).to.equal(1n);

            expect(
                await ethers.provider.getBalance(await escrow.getAddress())
            ).to.equal(amount);
        });

        it("should reject an incorrect ETH amount", async function () {
            await escrow.connect(client).createProject(
                freelancer.address,
                amount,
                workDuration
            );

            await expect(
                escrow.connect(client).depositFunds(1, {
                    value: ethers.parseEther("0.5")
                })
            ).to.be.revertedWithCustomError(escrow, "IncorrectPayment");
        });

        it("should prevent outsiders from depositing funds", async function () {
            await escrow.connect(client).createProject(
                freelancer.address,
                amount,
                workDuration
            );

            await expect(
                escrow.connect(outsider).depositFunds(1, {
                    value: amount
                })
            ).to.be.revertedWithCustomError(escrow, "NotClient");
        });
    });

    // PROJECT EXECUTION

    describe("Project Execution", function () {
        it("should allow freelancer to accept the project", async function () {
            const id = await createAndFundProject();

            await escrow.connect(freelancer).acceptProject(id);

            const project = await escrow.projects(id);

            expect(project.status).to.equal(2n);
            expect(project.workDeadline).to.be.greaterThan(0n);
        });

        it("should store the work hash after submission", async function () {
            const id = await createAndFundProject();

            await escrow.connect(freelancer).acceptProject(id);
            await escrow.connect(freelancer).submitWork(id, workHash);

            const project = await escrow.projects(id);

            expect(project.status).to.equal(3n);
            expect(project.workHash).to.equal(workHash);
        });

        it("should reject an empty work hash", async function () {
            const id = await createAndFundProject();

            await escrow.connect(freelancer).acceptProject(id);

            await expect(
                escrow.connect(freelancer).submitWork(id, ethers.ZeroHash)
            ).to.be.revertedWithCustomError(escrow, "InvalidWorkHash");
        });

        it("should prevent outsiders from accepting a project", async function () {
            const id = await createAndFundProject();

            await expect(
                escrow.connect(outsider).acceptProject(id)
            ).to.be.revertedWithCustomError(escrow, "NotFreelancer");
        });
    });

    // PAYMENT RELEASE

    describe("Payment Release", function () {
        it("should release payment when client approves work", async function () {
            const id = await acceptAndSubmitProject();

            const balanceBefore = await ethers.provider.getBalance(
                freelancer.address
            );

            await escrow.connect(client).approveWork(id);

            const balanceAfter = await ethers.provider.getBalance(
                freelancer.address
            );

            const project = await escrow.projects(id);

            expect(balanceAfter - balanceBefore).to.equal(amount);
            expect(project.status).to.equal(4n);
        });

        it("should release payment after the review period", async function () {
            const id = await acceptAndSubmitProject();

            const project = await escrow.projects(id);

            await time.increaseTo(
                project.submittedAt + BigInt(REVIEW_PERIOD)
            );

            await escrow.connect(freelancer).claimAfterTimeout(id);

            const updatedProject = await escrow.projects(id);

            expect(updatedProject.status).to.equal(4n);
        });

        it("should prevent payment claims before the review period ends", async function () {
            const id = await acceptAndSubmitProject();

            await expect(
                escrow.connect(freelancer).claimAfterTimeout(id)
            ).to.be.revertedWithCustomError(escrow, "ReviewPeriodActive");
        });

        it("should prevent double payment release", async function () {
            const id = await acceptAndSubmitProject();

            await escrow.connect(client).approveWork(id);

            await expect(
                escrow.connect(client).approveWork(id)
            ).to.be.revertedWithCustomError(escrow, "WrongStatus");
        });
    });

    // REFUNDS

    describe("Refunds", function () {
        it("should refund client if freelancer does not accept in time", async function () {
            const id = await createAndFundProject();

            const project = await escrow.projects(id);

            await time.increaseTo(
                project.fundedAt + BigInt(ACCEPTANCE_PERIOD)
            );

            await escrow.connect(client).refundClient(id);

            const updatedProject = await escrow.projects(id);

            expect(updatedProject.status).to.equal(5n);

            expect(
                await ethers.provider.getBalance(await escrow.getAddress())
            ).to.equal(0n);
        });

        it("should refund client if freelancer misses the work deadline", async function () {
            const id = await createAndFundProject();

            await escrow.connect(freelancer).acceptProject(id);

            const project = await escrow.projects(id);

            await time.increaseTo(project.workDeadline);

            await escrow.connect(client).refundClient(id);

            const updatedProject = await escrow.projects(id);

            expect(updatedProject.status).to.equal(5n);
        });

        it("should reject refunds before the deadline", async function () {
            const id = await createAndFundProject();

            await expect(
                escrow.connect(client).refundClient(id)
            ).to.be.revertedWithCustomError(escrow, "RefundNotAvailable");
        });

        // NEW EDGE-CASE TEST 1

        it("should reject refunds initiated by outsiders", async function () {
            const id = await createAndFundProject();

            const project = await escrow.projects(id);

            await time.increaseTo(
                project.fundedAt + BigInt(ACCEPTANCE_PERIOD)
            );

            await expect(
                escrow.connect(outsider).refundClient(id)
            ).to.be.revertedWithCustomError(escrow, "NotClient");
        });

        // NEW EDGE-CASE TEST 2

        it("should reject acceptance after the acceptance period", async function () {
            const id = await createAndFundProject();

            const project = await escrow.projects(id);

            await time.increaseTo(
                project.fundedAt + BigInt(ACCEPTANCE_PERIOD)
            );

            await expect(
                escrow.connect(freelancer).acceptProject(id)
            ).to.be.revertedWithCustomError(
                escrow,
                "AcceptancePeriodExpired"
            );
        });

        // NEW EDGE-CASE TEST 3

        it("should reject work submission after the work deadline", async function () {
            const id = await createAndFundProject();

            await escrow.connect(freelancer).acceptProject(id);

            const project = await escrow.projects(id);

            await time.increaseTo(project.workDeadline);

            await expect(
                escrow.connect(freelancer).submitWork(id, workHash)
            ).to.be.revertedWithCustomError(
                escrow,
                "WorkDeadlinePassed"
            );
        });
    });

    // PROJECT VALIDATION

    describe("Project Validation", function () {
        it("should reject operations on a nonexistent project", async function () {
            await expect(
                escrow.connect(client).depositFunds(999, {
                    value: amount
                })
            ).to.be.revertedWithCustomError(escrow, "ProjectNotFound");
        });

        it("should prevent a freelancer from approving their own work", async function () {
            const id = await acceptAndSubmitProject();

            await expect(
                escrow.connect(freelancer).approveWork(id)
            ).to.be.revertedWithCustomError(escrow, "NotClient");
        });
    });
});
