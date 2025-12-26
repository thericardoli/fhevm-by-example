# Examples

Practical examples organized by complexity and topic. Each example demonstrates specific FHEVM concepts with working code.

## Categories

### [Basic](basic/fhe-counter.md)

Foundational examples for getting started:

| Example | Description |
|---------|-------------|
| [FHE Counter](basic/fhe-counter.md) | Encrypted counter with increment/decrement |
| [FHE Add](basic/fhe-add.md) | Basic arithmetic operations |
| [FHE Select](basic/fhe-select.md) | Conditional operations on encrypted values |

### [Encryption](encryption/encrypt-single-value.md)

How to handle encrypted inputs:

| Example | Description |
|---------|-------------|
| [Encrypt Single Value](encryption/encrypt-single-value.md) | Basic input handling |
| [Encrypt Multiple Values](encryption/encrypt-multiple-values.md) | Multiple values in one transaction |

### [Decryption](decryption/user-decrypt-single.md)

How to reveal encrypted values:

| Example | Description |
|---------|-------------|
| [User Decrypt (Single)](decryption/user-decrypt-single.md) | Private decryption for one value |
| [User Decrypt (Multiple)](decryption/user-decrypt-multiple.md) | Private decryption for multiple values |
| [Public Decrypt (Single)](decryption/public-decrypt-single.md) | On-chain public reveal |
| [Public Decrypt (Multiple)](decryption/public-decrypt-multiple.md) | Multiple public reveals |

### [Access Control](access-control/README.md)

Permission management patterns:

| Example | Description |
|---------|-------------|
| [Capability Vault](access-control/capability-vault.md) | Cross-contract permission patterns |

### [OpenZeppelin Confidential Contracts](openzeppelin/README.md)

Integration with OpenZeppelin's confidential contracts library:

| Example | Description |
|---------|-------------|
| [ERC7984 Basic](openzeppelin/erc7984-basic.md) | Confidential token standard |
| [ERC7984 Wrapper](openzeppelin/erc7984-wrapper.md) | Wrap ERC20 to confidential |
| [Swap ERC7984 to ERC20](openzeppelin/swap-erc7984-to-erc20.md) | Confidential to public swap |
| [Swap ERC7984 to ERC7984](openzeppelin/swap-erc7984-to-erc7984.md) | Confidential to confidential swap |
| [Confidential Vesting](openzeppelin/confidential-vesting.md) | Private vesting schedules |

### [Advanced](advanced/README.md)

Real-world applications:

| Example | Description |
|---------|-------------|
| [Blind Auction](advanced/blind-auction.md) | Sealed-bid auction with private bids |
| [Dutch Auction](advanced/dutch-auction.md) | Descending price auction |
| [Confidential Voting](advanced/confidential-voting.md) | Private voting system |

## Learning Path

```
Basic → Encryption → Decryption → Access Control → OpenZeppelin → Advanced
```

Start with [FHE Counter](basic/fhe-counter.md) if you're new to FHEVM.
