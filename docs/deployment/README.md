# Deployment

This section covers deploying FHEVM contracts to different networks.

## Supported Networks

| Network             | Type    | Use Case               |
| ------------------- | ------- | ---------------------- |
| Hardhat (localhost) | Local   | Development & testing  |
| Sepolia             | Testnet | Pre-production testing |

## Sections

| Page                                | Description             |
| ----------------------------------- | ----------------------- |
| [Deploy to Localhost](localhost.md) | Local development setup |
| [Deploy to Sepolia](sepolia.md)     | Testnet deployment      |

## Quick Commands

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: Start local node
npm run chain

# Terminal 2: Deploy
npx hardhat --network localhost deploy
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# Setup (one-time)
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy
```

{% endtab %} {% endtabs %}

---

**Start with:** [Deploy to Localhost](localhost.md)
