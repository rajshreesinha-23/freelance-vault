# FreelanceVault

### Blockchain-Based Freelance Escrow Platform

FreelanceVault is a blockchain-based freelance payment platform. A Solidity smart contract holds the client's payment in escrow and releases it to the freelancer only after the client approves the delivered work. If the work is not delivered or is rejected, the client can be refunded.

The goal is to remove dependence on traditional payment intermediaries: the contract code, not a platform, controls the money.

> **Status:** In development. The architecture and build plan are complete; implementation follows the roadmap below.

---

## Table of Contents

1. [What It Does](#what-it-does)
2. [How It Works](#how-it-works)
3. [Architecture](#architecture)
4. [Escrow Flow](#escrow-flow)
5. [Project Lifecycle](#project-lifecycle)
6. [MVP Features](#mvp-features)
7. [Smart Contract Design](#smart-contract-design)
8. [Security Considerations](#security-considerations)
9. [Technology Stack](#technology-stack)
10. [Project Structure](#project-structure)
11. [Build Workflow and Roadmap](#build-workflow-and-roadmap)
12. [Getting Started](#getting-started)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Future Enhancements](#future-enhancements)

---

## What It Does

| Problem | How FreelanceVault solves it |
| --- | --- |
| Freelancers risk doing work and not being paid | Payment is locked in the contract **before** work starts |
| Clients risk paying for work that is never delivered | Funds are released only after the client approves, with a refund path |
| Platforms take fees and can freeze funds | The smart contract enforces the rules; no middleman holds the money |

---

## How It Works

```mermaid
flowchart LR
    A[Client] --> B[Create Project]
    B --> C[Deposit Payment]
    C --> D[Blockchain Escrow]
    D --> E[Freelancer]
    E --> F[Submit Work]
    F --> G[Client Reviews Work]
    G --> H[Payment Released]
```

1. The client creates a project and deposits the payment into the escrow contract.
2. The freelancer sees the funds are secured and completes the work.
3. The freelancer submits the work (its hash is recorded on-chain as proof).
4. The client reviews and approves it.
5. The contract releases the payment to the freelancer, or refunds the client if the work is not delivered.

---

## Architecture

The project is divided into three main parts: a web frontend, a Node.js backend, and the smart contract on an EVM blockchain.

```mermaid
flowchart TB
    Client[Client] --> Frontend[Web Interface]
    Freelancer[Freelancer] --> Frontend

    Frontend --> Backend[Node.js Backend]
    Frontend --> Contract[Solidity Smart Contract]

    Contract --> Blockchain[EVM Blockchain]
    Backend --> Database[(MongoDB)]
    Blockchain -. contract events .-> Backend
```

### Main Components

**Frontend**
- Client and freelancer dashboards
- Project creation and project tracking
- Wallet connection (MetaMask)

**Backend**
- Node.js and Express
- Stores off-chain project details (title, description, category, profiles)
- Listens to contract events and syncs them into the database
- Provides APIs for the frontend

**Blockchain**
- Solidity smart contract
- Holds funds in escrow
- Controls payment release and refunds

> **Design note:** Only the essential data (parties, amount, status, work hash) is stored on-chain, because on-chain storage costs gas. Descriptive data lives in MongoDB.

---

## Escrow Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Smart Contract
    participant F as Freelancer

    C->>S: Create Project
    C->>S: Deposit Payment
    S-->>C: Payment Locked

    F->>S: Submit Work
    S-->>C: Work Submitted

    alt Client approves
        C->>S: Approve Work
        S->>F: Release Payment
    else Work not delivered or rejected
        C->>S: Request Refund
        S->>C: Refund Payment
    end
```

---

## Project Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Funded: client deposits
    Funded --> InProgress: freelancer starts
    InProgress --> Submitted: freelancer submits work
    Submitted --> Approved: client approves
    Approved --> Released: payment sent
    Released --> Completed
    Funded --> Refunded: client cancels
    InProgress --> Refunded: deadline missed
    Submitted --> Refunded: work rejected
    Completed --> [*]
    Refunded --> [*]
```

Every state change is guarded in the contract so steps cannot be skipped or repeated.

---

## MVP Features

### Client
- Create a freelance project
- Set the project payment
- Deposit payment into escrow
- View project status
- Review submitted work
- Approve completed work
- Request a refund where applicable

### Freelancer
- View available projects
- View project details
- Submit completed work
- Track project status
- Receive payment after approval

### Smart Contract
- Create project
- Lock payment
- Submit work
- Approve work
- Release payment
- Refund payment

---

## Smart Contract Design

The main contract, `FreelanceEscrow.sol`, contains the core escrow operations:

```solidity
createProject()
depositFunds()
submitWork()
approveWork()
releasePayment()
refundClient()
```

**Core data model**

```mermaid
classDiagram
    class FreelanceEscrow {
        +mapping projects
        +createProject(freelancer, deadline)
        +depositFunds(id)
        +submitWork(id, workHash)
        +approveWork(id)
        +releasePayment(id)
        +refundClient(id)
    }
    class Project {
        +uint id
        +address client
        +address freelancer
        +uint amount
        +Status status
        +bytes32 workHash
        +uint deadline
    }
    FreelanceEscrow "1" --> "*" Project : stores
```

**Events emitted** (consumed by the backend and frontend):
`ProjectCreated`, `FundsDeposited`, `WorkSubmitted`, `WorkApproved`, `PaymentReleased`, `ClientRefunded`

The first version uses **testnet assets only**, not real money.

---

## Security Considerations

- **Reentrancy protection:** OpenZeppelin `ReentrancyGuard` on `releasePayment` and `refundClient`
- **Checks-effects-interactions:** state is updated before any ETH is sent
- **Access control:** modifiers such as `onlyClient` and `onlyFreelancer` restrict who can call each function
- **State machine guards:** each function requires the project to be in the correct status
- **Dispute / timeout handling:** deadline-based refund path so funds are never locked forever
- **Testing:** unit tests cover happy paths, reverts, and a reentrancy attack simulation

> This project is for learning and portfolio purposes and has not been formally audited. Do not use it with real funds.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, JavaScript/TypeScript, Tailwind CSS |
| Backend | Node.js, Express |
| Database | MongoDB |
| Blockchain | Solidity, OpenZeppelin |
| Development | Hardhat |
| Network | EVM Testnet (Sepolia) |
| Wallet / Web3 | MetaMask, ethers.js |

The project starts with a simple frontend and backend architecture. Advanced Web3 libraries are added later only if required.

---

## Project Structure

```
freelance-vault/
│
├── frontend/
│   ├── src/
│   ├── components/
│   ├── pages/
│   └── package.json
│
├── blockchain/
│   ├── contracts/
│   │   └── FreelanceEscrow.sol
│   ├── scripts/
│   │   └── deploy.js
│   ├── test/
│   └── hardhat.config.js
│
├── backend/
│   ├── routes/
│   ├── controllers/
│   ├── models/
│   └── server.js
│
└── README.md
```

---

## Build Workflow and Roadmap

The project is built in nine phases, from foundation to advanced extras. Each phase depends on the one before it.

```mermaid
flowchart TD
    subgraph L1[Level 1: Foundation]
        P1[1. Setup<br/>Repo, Hardhat, wallet]
        P2[2. Contract core<br/>Struct, enum, 6 functions]
        P3[3. Security and events<br/>ReentrancyGuard, modifiers, events]
    end
    subgraph L2[Level 2: Integration]
        P4[4. Testing<br/>Happy path, reverts, coverage]
        P5[5. Deploy<br/>Sepolia and Etherscan verify]
        P6[6. Backend<br/>Express, MongoDB, event listener]
        P7[7. Frontend<br/>React, MetaMask, dashboards]
    end
    subgraph L3[Level 3: Advanced]
        P8[8. Polish<br/>README, CI, live demo]
        P9[9. Advanced extras<br/>Milestones, USDC, arbiter]
    end

    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9
```

### Progress Tracker

**Level 1: Foundation**
- [x] Architecture and design documented
- [ ] 1. Project setup (repo structure, Hardhat, testnet wallet)
- [ ] 2. Smart contract core (data model and six escrow functions)
- [ ] 3. Security and events (ReentrancyGuard, access modifiers, events)

**Level 2: Integration**
- [ ] 4. Testing (happy path, reverts, reentrancy test, coverage report)
- [ ] 5. Deployment (Sepolia, Etherscan verification)
- [ ] 6. Backend (Express API, MongoDB models, event listener)
- [ ] 7. Frontend (wallet connect, client and freelancer dashboards)

**Level 3: Advanced**
- [ ] 8. Polish (live demo, screenshots, CI, final README)
- [ ] 9. Advanced extras (see below)

---

## Getting Started

> Commands below describe the intended setup and will work as each phase is completed.

**Prerequisites:** Node.js (v18+), npm, MetaMask, MongoDB, and Sepolia test ETH from a faucet.

```bash
# Clone the repository
git clone https://github.com/rajshreesinha-23/freelance-vault.git
cd freelance-vault
```

**1. Smart contract**
```bash
cd blockchain
npm install
npx hardhat compile
```

**2. Backend**
```bash
cd ../backend
npm install
npm run dev
```

**3. Frontend**
```bash
cd ../frontend
npm install
npm run dev
```

**Environment variables**

Create a `.env` file in `blockchain/` (never commit it):

```
SEPOLIA_RPC_URL=your_rpc_url
PRIVATE_KEY=your_testnet_wallet_private_key
ETHERSCAN_API_KEY=your_etherscan_key
```

---

## Testing

```bash
cd blockchain
npx hardhat test
npx hardhat coverage
```

Test coverage includes:
- Full flow: create, fund, submit, approve, release
- Refund path
- Unauthorized callers and wrong-status calls reverting
- Double-release prevention
- Reentrancy attack simulation

---

## Deployment

```bash
cd blockchain
npx hardhat run scripts/deploy.js --network sepolia
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

| Item | Value |
| --- | --- |
| Network | Sepolia testnet |
| Contract address | _to be added after deployment_ |
| Live demo | _to be added_ |

---

## Future Enhancements

- Milestone-based partial payments
- ERC-20 stablecoin support (e.g., USDC)
- Third-party arbiter for dispute resolution
- On-chain reputation and ratings for freelancers and clients
- Notifications for project status changes
- Gas optimization pass

---

## License

MIT
