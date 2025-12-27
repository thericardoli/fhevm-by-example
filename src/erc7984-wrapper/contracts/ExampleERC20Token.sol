// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ExampleERC20} from "./ExampleERC20.sol";

/// @title ExampleERC20Token
/// @author thericardoli
/// @notice Mintable ERC20 used as an underlying asset for the wrapper example.
contract ExampleERC20Token is ExampleERC20 {
    error NotOwner();

    address private _owner;

    /// @notice Creates a mintable ERC20 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param decimals_ Token decimals.
    constructor(string memory name_, string memory symbol_, uint8 decimals_) ExampleERC20(name_, symbol_, decimals_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints tokens to `to`.
    /// @dev For demo/testing only.
    /// @param to Recipient.
    /// @param value Amount in underlying base units.
    function mint(address to, uint256 value) external {
        if (msg.sender != _owner) revert NotOwner();
        _mint(to, value);
    }
}
