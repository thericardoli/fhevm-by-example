// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/* solhint-disable gas-indexed-events */
/// @title MockERC20Behavior
/// @author thericardoli
/// @notice Minimal ERC20-like contract to test wrapper edge cases where `transfer`/`transferFrom` return false.
contract MockERC20Behavior {
    uint8 private _decimals;
    bool private _transferFromReturns;
    bool private _transferReturns;

    /// @notice Creates a mock token.
    /// @param decimals_ ERC20 decimals.
    /// @param transferFromReturns_ Return value for `transferFrom`.
    /// @param transferReturns_ Return value for `transfer`.
    constructor(uint8 decimals_, bool transferFromReturns_, bool transferReturns_) {
        _decimals = decimals_;
        _transferFromReturns = transferFromReturns_;
        _transferReturns = transferReturns_;
    }

    /// @notice Returns token decimals.
    function decimals() external view returns (uint8) {
        return _decimals;
    }

    /// @notice Returns account balance (dummy implementation).
    function balanceOf(address) external pure returns (uint256) {
        return 0;
    }

    /// @notice ERC20 transfer stub.
    function transfer(address, uint256) external view returns (bool) {
        return _transferReturns;
    }

    /// @notice ERC20 transferFrom stub.
    function transferFrom(address, address, uint256) external view returns (bool) {
        return _transferFromReturns;
    }
}
