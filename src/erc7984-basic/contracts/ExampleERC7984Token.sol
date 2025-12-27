// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title ExampleERC7984Token
/// @author thericardoli
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984, ZamaEthereumConfig {
    error NotOwner();
    address private _owner;

    /// @notice Creates a mintable ERC7984 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param contractURI_ Optional contract-level URI.
    constructor(
        string memory name_,
        string memory symbol_,
        string memory contractURI_
    ) ERC7984(name_, symbol_, contractURI_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints confidential tokens to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted amount.
    /// @param inputProof Proof for the encrypted input.
    /// @return mintedAmount Encrypted amount actually minted.
    function mint(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 mintedAmount) {
        if (msg.sender != _owner) revert NotOwner();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        return _mint(to, amount);
    }
}
