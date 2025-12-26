// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";

/// @custom:chapter blind-auction
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo blind-auction
/// @custom:order 50
/// @title ConfidentialBlindAuction
/// @author Zama
/// @notice Blind auction where bids are encrypted on-chain.
/// @dev Uses ERC7984's transfer-and-call to receive encrypted bids.
///
/// Key idea: We cannot homomorphically select an `address`, so the contract selects an encrypted `winnerId` instead.
/// After the auction is closed, the encrypted winnerId is made publicly decryptable so anyone can reveal the winner.
contract ConfidentialBlindAuction is ZamaEthereumConfig, IERC7984Receiver {
    error InvalidAuctionConfig();
    error NotSeller();
    error NotToken();
    error AuctionNotOpen();
    error AuctionNotClosed();
    error AuctionAlreadyClosed();
    error NotRegistered();
    error AlreadyRegistered();
    error AlreadyBid();
    error NoBid();
    error NoBids();
    error WinnerAlreadyRecorded();
    error ProceedsAlreadyClaimed();
    error RefundAlreadyClaimed();

    struct BidderState {
        euint64 bid;
        address bidder;
        bool hasBid;
        bool refundClaimed;
    }

    IERC7984 private _token;
    address private _seller;
    uint64 private _start;
    uint64 private _end;

    uint32 private _nextBidderId;
    uint32 private _bidCount;

    mapping(address bidder => uint32 bidderId) private _bidderIdOf;
    mapping(uint32 bidderId => BidderState bidder) private _bidderOfId;

    euint64 private _highestBid;
    euint32 private _winnerIdEnc;

    address private _winner;
    uint8 private _flags;

    /// @notice Emitted when a bidder registers.
    /// @param bidder Bidder address.
    /// @param bidderId Clear bidder id.
    event Registered(address indexed bidder, uint32 indexed bidderId);

    /// @notice Emitted when a bid is received.
    /// @param bidder Bidder address.
    /// @param bidderId Clear bidder id.
    /// @param bid Encrypted amount actually transferred to the auction (can be 0).
    event BidPlaced(address indexed bidder, uint32 indexed bidderId, euint64 indexed bid);

    /// @notice Emitted when the auction is closed.
    /// @param winnerIdEnc Encrypted winner id (publicly decryptable after close).
    /// @param highestBid Encrypted highest bid.
    event Closed(euint32 indexed winnerIdEnc, euint64 indexed highestBid);

    /// @notice Emitted when the winner is publicly revealed and recorded on-chain.
    /// @param winner Winner address.
    /// @param winnerId Clear winner id.
    event WinnerRecorded(address indexed winner, uint32 indexed winnerId);

    /// @notice Emitted when the seller claims proceeds.
    /// @param amount Encrypted amount transferred to the seller.
    event ProceedsClaimed(euint64 indexed amount);

    /// @notice Emitted when a bidder claims a refund.
    /// @param bidder Bidder address.
    /// @param amount Encrypted refund amount (0 for the winner).
    event RefundClaimed(address indexed bidder, euint64 indexed amount);

    /// @notice Creates a blind auction.
    /// @param token_ Bid token (ERC7984-style).
    /// @param seller_ Seller address.
    /// @param start_ Start timestamp.
    /// @param end_ End timestamp.
    constructor(IERC7984 token_, address seller_, uint64 start_, uint64 end_) {
        if (address(token_) == address(0) || seller_ == address(0) || end_ < start_ || end_ == start_) {
            revert InvalidAuctionConfig();
        }
        _token = token_;
        _seller = seller_;
        _start = start_;
        _end = end_;
    }

    /// @notice Returns the bid token.
    /// @return token_ Token address.
    function token() external view returns (IERC7984 token_) {
        return _token;
    }

    /// @notice Returns the auction seller.
    /// @return seller_ Seller address.
    function seller() external view returns (address seller_) {
        return _seller;
    }

    /// @notice Returns the start timestamp.
    /// @return start_ Start timestamp.
    function start() external view returns (uint64 start_) {
        return _start;
    }

    /// @notice Returns the end timestamp.
    /// @return end_ End timestamp.
    function end() external view returns (uint64 end_) {
        return _end;
    }

    /// @notice Returns whether the auction is closed.
    /// @return closed_ True if closed.
    function isClosed() external view returns (bool closed_) {
        return (_flags & 1) != 0;
    }

    /// @notice Returns the encrypted winner id.
    /// @dev The handle becomes publicly decryptable after `close()`.
    /// @return winnerIdEnc Encrypted winner id handle.
    function encryptedWinnerId() external view returns (euint32 winnerIdEnc) {
        return _winnerIdEnc;
    }

    /// @notice Returns the encrypted highest bid.
    /// @return highestBid Encrypted highest bid handle.
    function encryptedHighestBid() external view returns (euint64 highestBid) {
        return _highestBid;
    }

    /// @notice Returns the recorded winner address (after `recordAndVerifyWinner`).
    /// @return winner_ Winner address (zero until recorded).
    function winner() external view returns (address winner_) {
        return _winner;
    }

    /// @notice Registers the caller as a bidder and assigns a bidderId.
    /// @return bidderId Assigned bidder id.
    function register() external returns (uint32 bidderId) {
        if (_bidderIdOf[msg.sender] != 0) revert AlreadyRegistered();

        bidderId = ++_nextBidderId; // bidderId > 0
        _bidderIdOf[msg.sender] = bidderId;
        _bidderOfId[bidderId].bidder = msg.sender;

        emit Registered(msg.sender, bidderId);
    }

    /// @notice ERC7984 transfer-and-call hook used for bidding.
    /// @param operator The caller of the token transfer.
    /// @param from Token sender.
    /// @param encryptedAmount Encrypted amount received.
    /// @param data Extra calldata (unused).
    /// @return Selector on success.
    function onConfidentialTransferReceived(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (ebool) {
        operator;
        data;

        if (msg.sender != address(_token)) revert NotToken();
        if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
        if (block.timestamp < _start || block.timestamp + 1 > _end) revert AuctionNotOpen();

        uint32 bidderId = _bidderIdOf[from];
        if (bidderId == 0) revert NotRegistered();
        if (_bidderOfId[bidderId].hasBid) revert AlreadyBid();

        _bidderOfId[bidderId].bid = encryptedAmount;
        _bidderOfId[bidderId].hasBid = true;
        ++_bidCount;

        if (_bidCount == 1) {
            // Clear branching is safe here (it does not depend on secrets).
            _highestBid = encryptedAmount;
            _winnerIdEnc = FHE.asEuint32(bidderId);
        } else {
            ebool isGreater = FHE.gt(encryptedAmount, _highestBid);
            _highestBid = FHE.select(isGreater, encryptedAmount, _highestBid);
            _winnerIdEnc = FHE.select(isGreater, FHE.asEuint32(bidderId), _winnerIdEnc);
        }
        FHE.allowThis(_highestBid);
        FHE.allowThis(_winnerIdEnc);

        emit BidPlaced(from, bidderId, encryptedAmount);
        ebool accepted = FHE.asEbool(true);
        FHE.allow(accepted, msg.sender); // allow token contract to use the callback result
        return accepted;
    }

    /// @notice Closes the auction and makes the winnerId publicly decryptable.
    function close() external {
        if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
        if (block.timestamp < _end) revert AuctionNotClosed();
        if (_bidCount == 0) revert NoBids();

        _flags |= 1;
        FHE.makePubliclyDecryptable(_winnerIdEnc);
        emit Closed(_winnerIdEnc, _highestBid);
    }

    /// @notice Verifies a public decryption proof for the encrypted winnerId and records the winner address.
    /// @param abiEncodedClearWinnerId ABI-encoded clear winner id (uint32).
    /// @param decryptionProof KMS proof.
    function recordAndVerifyWinner(bytes calldata abiEncodedClearWinnerId, bytes calldata decryptionProof) external {
        if ((_flags & 1) == 0) revert AuctionNotClosed();
        if ((_flags & 2) != 0) revert WinnerAlreadyRecorded();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint32.unwrap(_winnerIdEnc);
        FHE.checkSignatures(handles, abiEncodedClearWinnerId, decryptionProof);

        uint32 clearWinnerId = abi.decode(abiEncodedClearWinnerId, (uint32));
        address winnerAddr = _bidderOfId[clearWinnerId].bidder;

        _winner = winnerAddr;
        _flags |= 2;

        emit WinnerRecorded(winnerAddr, clearWinnerId);
    }

    /// @notice Seller claims the encrypted highest bid as proceeds.
    /// @return paid Encrypted amount transferred.
    function claimProceeds() external returns (euint64 paid) {
        if (msg.sender != _seller) revert NotSeller();
        if ((_flags & 1) == 0) revert AuctionNotClosed();
        if ((_flags & 4) != 0) revert ProceedsAlreadyClaimed();

        _flags |= 4;

        // Allow the token contract to consume this handle created in this contract context.
        FHE.allow(_highestBid, address(_token));
        paid = _token.confidentialTransfer(_seller, _highestBid);
        emit ProceedsClaimed(paid);
    }

    /// @notice Bidder claims their refund (losers get their bid back; winner gets 0).
    /// @return refunded Encrypted refund amount.
    function claimRefund() external returns (euint64 refunded) {
        if ((_flags & 1) == 0) revert AuctionNotClosed();

        uint32 bidderId = _bidderIdOf[msg.sender];
        if (bidderId == 0) revert NotRegistered();
        if (!_bidderOfId[bidderId].hasBid) revert NoBid();
        if (_bidderOfId[bidderId].refundClaimed) revert RefundAlreadyClaimed();

        _bidderOfId[bidderId].refundClaimed = true;

        euint64 bid = _bidderOfId[bidderId].bid;
        ebool isWinner = FHE.eq(FHE.asEuint32(bidderId), _winnerIdEnc);
        refunded = FHE.select(isWinner, FHE.asEuint64(0), bid);
        FHE.allowThis(refunded);

        // Allow token to consume refund handle.
        FHE.allow(refunded, address(_token));
        _token.confidentialTransfer(msg.sender, refunded);

        emit RefundClaimed(msg.sender, refunded);
    }
}
