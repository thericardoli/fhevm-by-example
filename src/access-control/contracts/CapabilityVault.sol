// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {CapabilityOperator} from "./CapabilityOperator.sol";

/**
 * @title CapabilityVault
 * @notice Design-B access-control demo: treat ciphertext handles as capabilities.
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

    address public owner;

    mapping(address => euint32) private _secretOf;
    mapping(address => bool) private _hasSecret;

    mapping(address => euint32) private _lastResultOf;

    mapping(address => bool) public isOperator;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function registerOperator(address operator, bool allowed) external onlyOwner {
        isOperator[operator] = allowed;
    }

    function getMySecret() external view returns (euint32) {
        return _secretOf[msg.sender];
    }

    function getMyLastResult() external view returns (euint32) {
        return _lastResultOf[msg.sender];
    }

    function setMySecret(externalEuint32 input, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(input, inputProof);

        // Persist contract permission and grant user permission.
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);

        _secretOf[msg.sender] = secret;
        _hasSecret[msg.sender] = true;
    }

    function computeMySecretPlusOneViaOperator(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Transiently authorize the operator for this transaction.
        FHE.allowTransient(secret, operator);

        // Operator computes `out` in its own contract context and transiently authorizes this vault.
        out = CapabilityOperator(operator).addOne(secret);

        // Persist output permissions in this contract context, then grant user access.
        FHE.allowThis(out);
        FHE.allow(out, msg.sender);

        _lastResultOf[msg.sender] = out;
    }

    function computeMySecretViaOperatorWithoutTransient(address operator) external returns (euint32 out) {
        if (!isOperator[operator]) revert OperatorNotWhitelisted();

        if (!_hasSecret[msg.sender]) revert SecretNotSet();
        euint32 secret = _secretOf[msg.sender];

        // Intentionally missing: FHE.allowTransient(secret, operator)
        out = CapabilityOperator(operator).addOne(secret);
    }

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

    function bad_missingAllowThisOnOutput(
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
