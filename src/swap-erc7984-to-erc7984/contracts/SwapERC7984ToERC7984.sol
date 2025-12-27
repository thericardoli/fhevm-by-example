// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";

/// @title SwapERC7984ToERC7984
/// @author thericardoli
/// @notice 1:1 swap between two confidential ERC7984-style tokens.
/// @dev No public decryption is needed: the same encrypted amount can be used to transfer the output token.
///      IMPORTANT: In this learning-focused ERC7984 implementation, transfers may "silently fail" by transferring 0
///      if the sender has insufficient balance. This means the swap contract must be funded with enough tokenOut,
///      otherwise users could receive a 0-value transfer.
contract SwapERC7984ToERC7984 is ZamaEthereumConfig, IERC7984Receiver {
    IERC7984 private _tokenIn;
    IERC7984 private _tokenOut;

    /// @notice Emitted when a swap is executed.
    /// @param user Swap requester.
    /// @param encryptedAmount Encrypted amount paid.
    event Swapped(address indexed user, euint64 indexed encryptedAmount);

    error InvalidToken(address caller);

    /// @notice Creates a swap contract.
    /// @param tokenIn_ Confidential input token.
    /// @param tokenOut_ Confidential output token.
    constructor(IERC7984 tokenIn_, IERC7984 tokenOut_) {
        _tokenIn = tokenIn_;
        _tokenOut = tokenOut_;
    }

    /// @notice Returns the confidential input token.
    /// @return tokenIn_ Confidential token.
    function tokenIn() external view returns (IERC7984) {
        return _tokenIn;
    }

    /// @notice Returns the confidential output token.
    /// @return tokenOut_ Confidential token.
    function tokenOut() external view returns (IERC7984) {
        return _tokenOut;
    }

    /// @notice ERC7984 transfer-and-call hook.
    /// @param operator The caller of the token transfer.
    /// @param from Token sender.
    /// @param encryptedAmount Encrypted amount received.
    /// @param data Extra calldata.
    /// @return Selector on success.
    function onConfidentialTransferReceived(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (ebool) {
        operator;
        data;

        if (msg.sender != address(_tokenIn)) revert InvalidToken(msg.sender);

        // `encryptedAmount` was created in tokenIn; allow tokenOut to use it.
        FHE.allow(encryptedAmount, address(_tokenOut));
        euint64 paid = _tokenOut.confidentialTransfer(from, encryptedAmount);
        emit Swapped(from, paid);
        ebool accepted = FHE.asEbool(true);
        FHE.allow(accepted, msg.sender); // allow tokenIn contract to use the callback result
        return accepted;
    }
}
