// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract FreelanceEscrow is ReentrancyGuard {
    enum Status { Created, Funded, InProgress, Submitted, Released, Refunded }

    struct Project {
        address client;
        address freelancer;
        uint256 amount;
        uint256 submittedAt;
        Status status;
    }

    uint256 public constant REVIEW_PERIOD = 7 days;
    uint256 public projectCount;
    mapping(uint256 => Project) public projects;

    event ProjectCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 amount);
    event Funded(uint256 indexed id);
    event ProjectAccepted(uint256 indexed id);
    event WorkSubmitted(uint256 indexed id, string deliverable);
    event PaymentReleased(uint256 indexed id);
    event Refunded(uint256 indexed id);

    modifier onlyClient(uint256 id) {
        require(msg.sender == projects[id].client, "Not client");
        _;
    }

    modifier onlyFreelancer(uint256 id) {
        require(msg.sender == projects[id].freelancer, "Not freelancer");
        _;
    }

    modifier inStatus(uint256 id, Status s) {
        require(projects[id].status == s, "Wrong status");
        _;
    }

    function createProject(address freelancer, uint256 amount) external returns (uint256 id) {
        require(freelancer != address(0) && freelancer != msg.sender, "Invalid freelancer");
        require(amount > 0, "Amount must be > 0");

        id = ++projectCount; // ids start at 1
        projects[id] = Project(msg.sender, freelancer, amount, 0, Status.Created);
        emit ProjectCreated(id, msg.sender, freelancer, amount);
    }

    function depositFunds(uint256 id)
        external
        payable
        onlyClient(id)
        inStatus(id, Status.Created)
    {
        require(msg.value == projects[id].amount, "Incorrect amount");
        projects[id].status = Status.Funded;
        emit Funded(id);
    }

    function acceptProject(uint256 id)
        external
        onlyFreelancer(id)
        inStatus(id, Status.Funded)
    {
        projects[id].status = Status.InProgress;
        emit ProjectAccepted(id);
    }

    function submitWork(uint256 id, string calldata deliverable)
        external
        onlyFreelancer(id)
        inStatus(id, Status.InProgress)
    {
        projects[id].status = Status.Submitted;
        projects[id].submittedAt = block.timestamp;
        emit WorkSubmitted(id, deliverable);
    }

    function approveWork(uint256 id)
        external
        nonReentrant
        onlyClient(id)
        inStatus(id, Status.Submitted)
    {
        _release(id);
    }

    function claimAfterTimeout(uint256 id)
        external
        nonReentrant
        onlyFreelancer(id)
        inStatus(id, Status.Submitted)
    {
        require(
            block.timestamp >= projects[id].submittedAt + REVIEW_PERIOD,
            "Review period active"
        );
        _release(id);
    }

    function refundClient(uint256 id)
        external
        nonReentrant
        onlyClient(id)
        inStatus(id, Status.Funded)
    {
        Project storage p = projects[id];
        p.status = Status.Refunded; // state change before sending ETH
        (bool ok, ) = p.client.call{value: p.amount}("");
        require(ok, "Refund failed");
        emit Refunded(id);
    }

    function _release(uint256 id) private {
        Project storage p = projects[id];
        p.status = Status.Released; // state change before sending ETH
        (bool ok, ) = p.freelancer.call{value: p.amount}("");
        require(ok, "Payment failed");
        emit PaymentReleased(id);
    }
}