// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ExampleERC20} from "./ExampleERC20.sol";

/// @title ExamplePaymentERC20
/// @author thericardoli
/// @notice Mintable ERC20 used as the swap payout token in this example.
contract ExamplePaymentERC20 is ExampleERC20 {
    error NotOwner();
    address private _owner;

    /// @notice Creates the payment token.
    constructor() ExampleERC20("Example Payment Token", "PAY", 6) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return The owner address.
    function owner() external view returns (address) {
        return _owner;
    }

    /// @notice Mints ERC20 to `to`.
    /// @param to Recipient.
    /// @param value Amount to mint.
    function mint(address to, uint256 value) external {
        if (msg.sender != _owner) revert NotOwner();
        _mint(to, value);
    }
}
