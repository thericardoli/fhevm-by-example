// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/* solhint-disable gas-indexed-events */

/// @title ExampleERC20
/// @author thericardoli
/// @notice Minimal ERC20 used by the confidential-contract example.
contract ExampleERC20 {
    error ERC20ZeroAddress();
    error ERC20InsufficientBalance(address from);
    error ERC20InsufficientAllowance(address spender);

    /// @notice Emitted when tokens are moved from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param value Amount transferred.
    event Transfer(address indexed from, address indexed to, uint256 value);

    /// @notice Emitted when `owner` sets an allowance for `spender`.
    /// @param owner Token owner.
    /// @param spender Approved spender.
    /// @param value Allowance amount.
    event Approval(address indexed owner, address indexed spender, uint256 value);

    string private _name;
    string private _symbol;
    uint8 private _decimals;

    uint256 private _totalSupply;
    mapping(address account => uint256 balance) private _balances;
    mapping(address owner => mapping(address spender => uint256 allowance)) private _allowances;

    /// @notice Creates an ERC20 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    /// @param decimals_ Token decimals.
    constructor(string memory name_, string memory symbol_, uint8 decimals_) {
        _name = name_;
        _symbol = symbol_;
        _decimals = decimals_;
    }

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory) {
        return _name;
    }

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory) {
        return _symbol;
    }

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external view returns (uint8) {
        return _decimals;
    }

    /// @notice Returns the total supply.
    /// @return The total supply.
    function totalSupply() external view returns (uint256) {
        return _totalSupply;
    }

    /// @notice Returns the balance of `account`.
    /// @param account Account address.
    /// @return The account balance.
    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    /// @notice Returns the allowance from `owner` to `spender`.
    /// @param owner Token owner.
    /// @param spender Approved spender.
    /// @return The allowance amount.
    function allowance(address owner, address spender) external view returns (uint256) {
        return _allowances[owner][spender];
    }

    /// @notice Transfers `value` tokens to `to`.
    /// @param to Recipient address.
    /// @param value Amount to transfer.
    /// @return True on success.
    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    /// @notice Approves `spender` to spend up to `value` tokens.
    /// @param spender Spender address.
    /// @param value Allowance amount.
    /// @return True on success.
    function approve(address spender, uint256 value) external returns (bool) {
        if (spender == address(0)) revert ERC20ZeroAddress();
        _allowances[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    /// @notice Transfers `value` tokens from `from` to `to` using the caller's allowance.
    /// @param from Sender address.
    /// @param to Recipient address.
    /// @param value Amount to transfer.
    /// @return True on success.
    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = _allowances[from][msg.sender];
        if (allowed < value) revert ERC20InsufficientAllowance(msg.sender);
        unchecked {
            _allowances[from][msg.sender] = allowed - value;
        }
        _transfer(from, to, value);
        return true;
    }

    /// @notice Burns `value` tokens from the caller.
    /// @param value Amount to burn.
    function burn(uint256 value) external {
        _burn(msg.sender, value);
    }

    /// @notice Burns `value` tokens from `from` using the caller's allowance.
    /// @param from Token holder.
    /// @param value Amount to burn.
    function burnFrom(address from, uint256 value) external {
        uint256 allowed = _allowances[from][msg.sender];
        if (allowed < value) revert ERC20InsufficientAllowance(msg.sender);
        unchecked {
            _allowances[from][msg.sender] = allowed - value;
        }
        _burn(from, value);
    }

    /// @notice Internal transfer.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param value Amount.
    function _transfer(address from, address to, uint256 value) internal {
        if (from == address(0) || to == address(0)) revert ERC20ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < value) revert ERC20InsufficientBalance(from);
        unchecked {
            _balances[from] = bal - value;
            _balances[to] += value;
        }
        emit Transfer(from, to, value);
    }

    /// @notice Internal mint.
    /// @param to Recipient.
    /// @param value Amount.
    function _mint(address to, uint256 value) internal {
        if (to == address(0)) revert ERC20ZeroAddress();
        _totalSupply += value;
        _balances[to] += value;
        emit Transfer(address(0), to, value);
    }

    /// @notice Internal burn.
    /// @param from Holder.
    /// @param value Amount.
    function _burn(address from, uint256 value) internal {
        if (from == address(0)) revert ERC20ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < value) revert ERC20InsufficientBalance(from);
        unchecked {
            _balances[from] = bal - value;
            _totalSupply -= value;
        }
        emit Transfer(from, address(0), value);
    }
}
