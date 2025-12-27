// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {CapabilityOperator} from "./CapabilityOperator.sol";

/**
 * @title CapabilityVault
 * @author thericardoli
 * @notice Treat ciphertext handles as capabilities.
 *
 * Each user stores their own encrypted secret in the vault.
 * To compute on it via an operator contract, the vault:
 * - transiently authorizes the operator to use the secret handle in the same tx,
 * - calls the operator, which creates an output handle and transiently authorizes the vault,
 * - then persists and grants the output handle to the user.
 */
contract CapabilityVault is ZamaEthereumConfig {
    error NotOwner();
    error OperatorNotWhitelisted();
    error SecretNotSet();
    error OutputNotAllowedToVault();

    /// @notice Vault owner (admin) who can whitelist operators.
    address public owner;

    /// @notice Per-user secret handle.
    mapping(address user => euint32 secret) private _secretOf;
    /// @notice Tracks whether a user has set a secret.
    mapping(address user => bool hasSecret) private _hasSecret;

    /// @notice Per-user last computed result handle.
    mapping(address user => euint32 lastResult) private _lastResultOf;

    /// @notice Whitelisted operator contracts.
    mapping(address operator => bool allowed) public isOperator;

    /// @notice Sets deployer as the vault owner.
    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    /// @notice Whitelists or de-whitelists an operator.
    /// @param operator Operator contract address.
    /// @param allowed Whether the operator is allowed.
    function registerOperator(address operator, bool allowed) external onlyOwner {
        isOperator[operator] = allowed;
    }

    /// @notice Returns the caller's secret handle.
    /// @return secret The encrypted handle.
    function getMySecret() external view returns (euint32) {
        return _secretOf[msg.sender];
    }

    /// @notice Returns the caller's last result handle.
    /// @return lastResult The encrypted handle.
    function getMyLastResult() external view returns (euint32) {
        return _lastResultOf[msg.sender];
    }

    /// @notice Stores the caller's encrypted secret.
    /// @param input The caller-encrypted value (handle).
    /// @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
    function setMySecret(externalEuint32 input, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(input, inputProof);

        // Persist contract permission and grant user permission.
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);

        _secretOf[msg.sender] = secret;
        _hasSecret[msg.sender] = true;
    }

    /// @notice Computes secret+1 via a trusted operator in the same transaction.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretPlusOneViaOperator(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Transiently authorize the operator for this transaction.
        FHE.allowTransient(secret, operator);

        // Operator computes `out` in its own contract context and transiently authorizes this vault.
        out = CapabilityOperator(operator).addOne(secret);

        // The operator must transiently authorize this vault on the output handle.
        if (!FHE.isAllowed(out, address(this))) revert OutputNotAllowedToVault();

        // Persist output permissions in this contract context, then grant user access.
        FHE.allowThis(out);
        FHE.allow(out, msg.sender);

        _lastResultOf[msg.sender] = out;
    }

    /// @notice Transiently authorizes an operator on the caller's secret for this transaction only.
    /// @param operator Whitelisted operator address.
    function grantMySecretTransientToOperator(address operator) external {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Transiently authorize the operator for *this* transaction only.
        FHE.allowTransient(secret, operator);
    }

    /// @notice Demonstrates failure: missing allowTransient on the input.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretViaOperatorWithoutTransient(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Intentionally missing: FHE.allowTransient(secret, operator)
        out = CapabilityOperator(operator).addOne(secret);
    }

    /// @notice Demonstrates failure: allowTransient granted to the wrong address.
    /// @param allowed Address incorrectly authorized.
    /// @param operator Whitelisted operator address.
    /// @return out Encrypted output handle.
    function computeMySecretViaOperatorWrongTransient(
        address allowed,
        address operator
    ) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Authorize the wrong address.
        FHE.allowTransient(secret, allowed);
        out = CapabilityOperator(operator).addOne(secret);
    }

    /// @notice Demonstrates failure: output missing allowThis (tx can succeed but later decrypt fails).
    /// @param input The caller-encrypted value (handle).
    /// @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
    /// @return out Encrypted output handle.
    function badMissingAllowThisOnOutput(
        externalEuint32 input,
        bytes calldata inputProof
    ) external returns (euint32 out) {
        euint32 ciphertext = FHE.fromExternal(input, inputProof);

        out = FHE.add(ciphertext, FHE.asEuint32(1));

        // Intentionally missing: FHE.allowThis(out)
        FHE.allow(out, msg.sender);

        _lastResultOf[msg.sender] = out;
    }
}
