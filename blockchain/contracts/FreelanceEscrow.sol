
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract FreelanceEscrow is ReentrancyGuard {

    enum Status {
        Created,
        Funded,
        InProgress,
        Submitted,
        Released,
        Refunded
    }

    struct Project {
        address client;
        address freelancer;
        uint256 amount;
        uint256 workDuration;
        uint256 fundedAt;
        uint256 workDeadline;
        uint256 submittedAt;
        bytes32 workHash;
        Status status;
    }

    uint256 public constant ACCEPTANCE_PERIOD = 7 days;
    uint256 public constant REVIEW_PERIOD = 7 days;
    uint256 public constant MAX_WORK_DURATION = 90 days;

    uint256 public projectCount;

    mapping(uint256 => Project) public projects;

    event ProjectCreated(
        uint256 indexed id,
        address indexed client,
        address indexed freelancer,
        uint256 amount,
        uint256 workDuration
    );

    event FundsDeposited(uint256 indexed id, uint256 amount);

    event ProjectAccepted(uint256 indexed id, uint256 workDeadline);

    event WorkSubmitted(uint256 indexed id, bytes32 workHash);

    event PaymentReleased(uint256 indexed id, address freelancer, uint256 amount);

    event ClientRefunded(uint256 indexed id, address client, uint256 amount);

    error ProjectNotFound();
    error InvalidAddress();
    error InvalidAmount();
    error InvalidWorkDuration();
    error InvalidWorkHash();
    error NotClient();
    error NotFreelancer();
    error WrongStatus();
    error IncorrectPayment();
    error AcceptancePeriodExpired();
    error AcceptancePeriodActive();
    error WorkDeadlinePassed();
    error WorkDeadlineActive();
    error ReviewPeriodActive();
    error RefundNotAvailable();
    error TransferFailed();

    modifier projectExists(uint256 id) {
        if (id == 0 || id > projectCount) {
            revert ProjectNotFound();
        }
        _;
    }

    modifier onlyClient(uint256 id) {
        if (msg.sender != projects[id].client) {
            revert NotClient();
        }
        _;
    }

    modifier onlyFreelancer(uint256 id) {
        if (msg.sender != projects[id].freelancer) {
            revert NotFreelancer();
        }
        _;
    }

    modifier inStatus(uint256 id, Status expectedStatus) {
        if (projects[id].status != expectedStatus) {
            revert WrongStatus();
        }
        _;
    }

    function createProject(
        address freelancer,
        uint256 amount,
        uint256 workDuration
    ) external returns (uint256 id) {

        if (
            freelancer == address(0) ||
            freelancer == msg.sender
        ) {
            revert InvalidAddress();
        }

        if (amount == 0) {
            revert InvalidAmount();
        }

        if (
            workDuration == 0 ||
            workDuration > MAX_WORK_DURATION
        ) {
            revert InvalidWorkDuration();
        }

        id = ++projectCount;

        projects[id] = Project({
            client: msg.sender,
            freelancer: freelancer,
            amount: amount,
            workDuration: workDuration,
            fundedAt: 0,
            workDeadline: 0,
            submittedAt: 0,
            workHash: bytes32(0),
            status: Status.Created
        });

        emit ProjectCreated(
            id,
            msg.sender,
            freelancer,
            amount,
            workDuration
        );
    }

    function depositFunds(uint256 id)
        external
        payable
        projectExists(id)
        onlyClient(id)
        inStatus(id, Status.Created)
    {
        Project storage p = projects[id];

        if (msg.value != p.amount) {
            revert IncorrectPayment();
        }

        p.fundedAt = block.timestamp;
        p.status = Status.Funded;

        emit FundsDeposited(id, msg.value);
    }

    function acceptProject(uint256 id)
        external
        projectExists(id)
        onlyFreelancer(id)
        inStatus(id, Status.Funded)
    {
        Project storage p = projects[id];

        if (
            block.timestamp >=
            p.fundedAt + ACCEPTANCE_PERIOD
        ) {
            revert AcceptancePeriodExpired();
        }

        p.workDeadline = block.timestamp + p.workDuration;
        p.status = Status.InProgress;

        emit ProjectAccepted(id, p.workDeadline);
    }

    function submitWork(
        uint256 id,
        bytes32 workHash
    )
        external
        projectExists(id)
        onlyFreelancer(id)
        inStatus(id, Status.InProgress)
    {
        Project storage p = projects[id];

        if (workHash == bytes32(0)) {
            revert InvalidWorkHash();
        }

        if (block.timestamp >= p.workDeadline) {
            revert WorkDeadlinePassed();
        }

        p.workHash = workHash;
        p.submittedAt = block.timestamp;
        p.status = Status.Submitted;

        emit WorkSubmitted(id, workHash);
    }

    function approveWork(uint256 id)
        external
        projectExists(id)
        nonReentrant
        onlyClient(id)
        inStatus(id, Status.Submitted)
    {
        _releasePayment(id);
    }

    function claimAfterTimeout(uint256 id)
        external
        projectExists(id)
        nonReentrant
        onlyFreelancer(id)
        inStatus(id, Status.Submitted)
    {
        Project storage p = projects[id];

        if (
            block.timestamp <
            p.submittedAt + REVIEW_PERIOD
        ) {
            revert ReviewPeriodActive();
        }

        _releasePayment(id);
    }

    function refundClient(uint256 id)
        external
        projectExists(id)
        nonReentrant
        onlyClient(id)
    {
        Project storage p = projects[id];

        bool acceptanceExpired =
            p.status == Status.Funded &&
            block.timestamp >= p.fundedAt + ACCEPTANCE_PERIOD;

        bool workDeadlineExpired =
            p.status == Status.InProgress &&
            block.timestamp >= p.workDeadline;

        if (!acceptanceExpired && !workDeadlineExpired) {
            revert RefundNotAvailable();
        }

        p.status = Status.Refunded;

        (bool success, ) = p.client.call{value: p.amount}("");

        if (!success) {
            revert TransferFailed();
        }

        emit ClientRefunded(id, p.client, p.amount);
    }

    function _releasePayment(uint256 id) private {
        Project storage p = projects[id];

        p.status = Status.Released;

        (bool success, ) = p.freelancer.call{value: p.amount}("");

        if (!success) {
            revert TransferFailed();
        }

        emit PaymentReleased(id, p.freelancer, p.amount);
    }
}
