# Blind Auction

Sealed encrypted bids on-chain, public winner reveal, and confidential settlement.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example blind-auction output/blind-auction
```

Then inside the generated repo:

```bash
cd output/blind-auction
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Key Constraint

You cannot homomorphically select an `address`; select an encrypted winner identifier instead, then reveal it.

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="ConfidentialBlindAuction.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {IERC7984, IERC7984Receiver} from "./ERC7984.sol";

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
    function onERC7984Received(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (bytes4) {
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
        return IERC7984Receiver.onERC7984Received.selector;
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

```

{% endtab %}

{% tab title="ERC7984.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @custom:chapter blind-auction
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo blind-auction
/// @custom:order 50
/// @title IERC7984 (minimal)
/// @author Zama
/// @notice Minimal ERC7984-style interface used in this example.
interface IERC7984 {
    /// @notice Emitted when confidential tokens are moved from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount transferred.
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);

    /// @notice Emitted when `holder` authorizes `operator` until `until`.
    /// @param holder Token holder.
    /// @param operator Authorized operator.
    /// @param until Expiration timestamp (exclusive).
    event OperatorSet(address indexed holder, address indexed operator, uint48 indexed until);

    /// @notice Emitted when an encrypted amount is publicly disclosed.
    /// @param encryptedAmount Ciphertext handle.
    /// @param cleartextAmount Clear value.
    event AmountDisclosed(euint64 indexed encryptedAmount, uint64 indexed cleartextAmount);

    /// @notice Returns the token name.
    /// @return The token name.
    function name() external view returns (string memory);

    /// @notice Returns the token symbol.
    /// @return The token symbol.
    function symbol() external view returns (string memory);

    /// @notice Returns the token decimals.
    /// @return The token decimals.
    function decimals() external view returns (uint8);

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64);

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Sets `operator` authorization until `until`.
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external;

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to` if it is a contract.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Opaque calldata forwarded to the recipient.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Marks an encrypted amount as publicly decryptable.
    /// @param encryptedAmount Ciphertext handle.
    function makePubliclyDecryptable(euint64 encryptedAmount) external;

    /// @notice Verifies a public decryption proof and emits the clear amount.
    /// @param encryptedAmount Ciphertext handle.
    /// @param abiEncodedCleartext ABI-encoded clear value (uint64).
    /// @param decryptionProof KMS proof.
    function discloseEncryptedAmount(
        euint64 encryptedAmount,
        bytes calldata abiEncodedCleartext,
        bytes calldata decryptionProof
    ) external;
}

/// @title IERC7984Receiver
/// @author Zama
/// @notice Receiver interface for the transfer-and-call pattern.
interface IERC7984Receiver {
    /// @notice Called by an ERC7984 token after `confidentialTransferAndCall`.
    /// @dev Must return `IERC7984Receiver.onERC7984Received.selector` to accept.
    /// @param operator The caller of the token transfer.
    /// @param from Original token sender.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque data forwarded from the token call.
    /// @return The function selector on success.
    function onERC7984Received(
        address operator,
        address from,
        euint64 encryptedAmount,
        bytes calldata data
    ) external returns (bytes4);
}

/// @title ERC7984
/// @author Zama
/// @notice Minimal ERC7984-style confidential fungible token.
/// @dev Learning-focused implementation (not production-ready).
///
/// This token does NOT revert on insufficient balance: it transfers `0` instead.
/// This avoids branching on encrypted comparisons, but it is a UX footgun.
abstract contract ERC7984 is IERC7984, ZamaEthereumConfig {
    mapping(address holder => euint64 balance) private _balances;
    mapping(address holder => mapping(address operator => uint48)) private _operators;
    euint64 private _totalSupply;

    string private _name;
    string private _symbol;

    error ERC7984InvalidReceiver(address receiver);
    error ERC7984InvalidSender(address sender);
    error ERC7984UnauthorizedSpender(address holder, address spender);
    error ERC7984UnauthorizedUseOfEncryptedAmount(euint64 amount, address user);
    error ERC7984ReceiverRejected(address receiver);

    /// @notice Creates a confidential token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) {
        _name = name_;
        _symbol = symbol_;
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
    function decimals() external pure returns (uint8) {
        return 6;
    }

    /// @notice Returns the confidential total supply.
    /// @return The confidential total supply.
    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    /// @notice Returns the confidential balance of `account`.
    /// @param account Account address.
    /// @return The confidential balance.
    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /// @notice Returns true if `spender` is authorized to move funds for `holder`.
    /// @param holder Token holder.
    /// @param spender Spender/operator.
    /// @return True if authorized.
    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp < _operators[holder][spender];
    }

    /// @notice Sets `operator` authorization until `until` (exclusive).
    /// @param operator Operator address.
    /// @param until Expiration timestamp (exclusive).
    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Transfers an encrypted input amount to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        return _transfer(from, to, amount);
    }

    /// @notice Transfers an encrypted input amount to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        transferred = _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers `amount` to `to` and calls `onERC7984Received` on `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        transferred = _transfer(msg.sender, to, amount);
        _checkOnTransferReceived(msg.sender, msg.sender, to, transferred, data);
    }

    /// @notice Transfers an encrypted input amount from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted input.
    /// @param inputProof Proof for `encryptedAmount`.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Transfers `amount` from `from` to `to` and calls `onERC7984Received` on `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @param data Extra calldata.
    /// @return transferred Encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred) {
        if (!FHE.isAllowed(amount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        }
        if (!isOperator(from, msg.sender)) {
            revert ERC7984UnauthorizedSpender(from, msg.sender);
        }
        transferred = _transfer(from, to, amount);
        _checkOnTransferReceived(msg.sender, from, to, transferred, data);
    }

    /// @notice Marks an encrypted amount as publicly decryptable.
    /// @param encryptedAmount Ciphertext handle.
    function makePubliclyDecryptable(euint64 encryptedAmount) external {
        if (!FHE.isAllowed(encryptedAmount, msg.sender)) {
            revert ERC7984UnauthorizedUseOfEncryptedAmount(encryptedAmount, msg.sender);
        }

        FHE.makePubliclyDecryptable(encryptedAmount);
    }

    /// @notice Verifies a public decryption proof and emits the clear amount.
    /// @param encryptedAmount Ciphertext handle.
    /// @param abiEncodedCleartext ABI-encoded clear value (uint64).
    /// @param decryptionProof KMS proof.
    function discloseEncryptedAmount(
        euint64 encryptedAmount,
        bytes calldata abiEncodedCleartext,
        bytes calldata decryptionProof
    ) external {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(encryptedAmount);
        FHE.checkSignatures(handles, abiEncodedCleartext, decryptionProof);

        uint64 cleartextAmount = abi.decode(abiEncodedCleartext, (uint64));
        emit AmountDisclosed(encryptedAmount, cleartextAmount);
    }

    /// @notice Mints `amount` tokens to `to`.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually minted.
    function _mint(address to, euint64 amount) internal returns (euint64 transferred) {
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(address(0), to, amount);
    }

    /// @notice Transfers `amount` from `from` to `to`.
    /// @param from Sender.
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount actually transferred.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(address(0));
        if (to == address(0)) revert ERC7984InvalidReceiver(address(0));
        return _update(from, to, amount);
    }

    /// @notice If `to` is a contract, calls `onERC7984Received`.
    /// @param operator Caller of the transfer.
    /// @param from Token sender.
    /// @param to Token recipient.
    /// @param encryptedAmount Encrypted amount transferred.
    /// @param data Opaque calldata forwarded to the recipient.
    function _checkOnTransferReceived(
        address operator,
        address from,
        address to,
        euint64 encryptedAmount,
        bytes calldata data
    ) internal {
        if (to.code.length == 0) return;

        bytes4 retval = IERC7984Receiver(to).onERC7984Received(operator, from, encryptedAmount, data);
        if (retval != IERC7984Receiver.onERC7984Received.selector) {
            revert ERC7984ReceiverRejected(to);
        }
    }

    /// @notice Updates balances and total supply for mint/transfer.
    /// @param from Sender (zero for mint).
    /// @param to Recipient.
    /// @param amount Encrypted amount.
    /// @return transferred Encrypted amount effectively moved.
    function _update(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        // Mint
        if (from == address(0)) {
            euint64 newSupply = FHE.add(_totalSupply, amount);
            FHE.allowThis(newSupply);
            _totalSupply = newSupply;

            euint64 newToBal = FHE.add(_balances[to], amount);
            FHE.allowThis(newToBal);
            FHE.allow(newToBal, to);
            _balances[to] = newToBal;

            transferred = amount;
            FHE.allowThis(transferred);
            FHE.allow(transferred, to);
            emit ConfidentialTransfer(address(0), to, transferred);
            return transferred;
        }

        // Transfer (no reverts on insufficient balance)
        euint64 fromBal = _balances[from];
        ebool ok = FHE.le(amount, fromBal);

        euint64 newFromBal = FHE.select(ok, FHE.sub(fromBal, amount), fromBal);
        FHE.allowThis(newFromBal);
        FHE.allow(newFromBal, from);
        _balances[from] = newFromBal;

        transferred = FHE.select(ok, amount, FHE.asEuint64(0));

        euint64 newToBal2 = FHE.add(_balances[to], transferred);
        FHE.allowThis(newToBal2);
        FHE.allow(newToBal2, to);
        _balances[to] = newToBal2;

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);

        emit ConfidentialTransfer(from, to, transferred);
    }
}

```

{% endtab %}

{% tab title="ExampleERC7984Token.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, externalEuint64, euint64} from "@fhevm/solidity/lib/FHE.sol";

import {ERC7984} from "./ERC7984.sol";

/// @custom:chapter blind-auction
/// @custom:category ERC7984 (Confidential Tokens)
/// @custom:repo blind-auction
/// @custom:order 50
/// @title ExampleERC7984Token
/// @author Zama
/// @notice Mintable ERC7984-style token for testing/demo purposes.
contract ExampleERC7984Token is ERC7984 {
    error NotOwner();

    address private _owner;

    /// @notice Creates a mintable ERC7984 token.
    /// @param name_ Token name.
    /// @param symbol_ Token symbol.
    constructor(string memory name_, string memory symbol_) ERC7984(name_, symbol_) {
        _owner = msg.sender;
    }

    /// @notice Returns the token owner.
    /// @return owner_ Owner address.
    function owner() external view returns (address owner_) {
        return _owner;
    }

    /// @notice Mints confidential tokens to `to`.
    /// @param to Recipient.
    /// @param encryptedAmount Encrypted mint amount.
    /// @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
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

```

{% endtab %}

{% tab title="BlindAuction.ts" %}

```typescript
/**
 * @title Blind Auction
 * @chapter blind-auction
 * @category ERC7984 (Confidential Tokens)
 * @repo blind-auction
 * @order 50
 * @description Sealed encrypted bids on-chain, public winner reveal, and confidential settlement.
 *
 * @doc Key Constraint
 * You cannot homomorphically select an `address`; select an encrypted winner identifier instead, then reveal it.
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import {
  ConfidentialBlindAuction,
  ConfidentialBlindAuction__factory,
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
} from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  carol: HardhatEthersSigner;
};

async function deployFixture(durationSeconds: number = 60) {
  const [deployer, alice, bob, carol] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.deploy("Confidential Bid Token", "cBID")) as ExampleERC7984Token;
  const tokenAddress = await token.getAddress();

  const latest = await ethers.provider.getBlock("latest");
  const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
  const end = start + BigInt(durationSeconds);

  const auctionFactory = (await ethers.getContractFactory(
    "ConfidentialBlindAuction",
  )) as ConfidentialBlindAuction__factory;
  const auction = (await auctionFactory.deploy(tokenAddress, deployer.address, start, end)) as ConfidentialBlindAuction;
  const auctionAddress = await auction.getAddress();

  return {
    signers: { deployer, alice, bob, carol } satisfies Signers,
    token,
    tokenAddress,
    auction,
    auctionAddress,
    start: Number(start),
    end: Number(end),
  };
}

async function mintTo(
  token: ExampleERC7984Token,
  tokenAddress: string,
  minter: HardhatEthersSigner,
  to: string,
  amount: number,
) {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
  const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, minter.address).add64(amount).encrypt();
  await (await token.connect(minter).mint(to, encryptedInput.handles[0], encryptedInput.inputProof)).wait();
}

async function bid(
  token: ExampleERC7984Token,
  tokenAddress: string,
  bidder: HardhatEthersSigner,
  auctionAddress: string,
  amount: number,
) {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
  const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, bidder.address).add64(amount).encrypt();
  await (
    await token
      .connect(bidder)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](auctionAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x")
  ).wait();
}

describe("BlindAuction", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("selects the highest encrypted bid and refunds losers", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await (await auction.connect(signers.bob).register()).wait();
    await (await auction.connect(signers.carol).register()).wait();

    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await mintTo(token, tokenAddress, signers.deployer, signers.bob.address, 100);
    await mintTo(token, tokenAddress, signers.deployer, signers.carol.address, 100);

    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);
    await bid(token, tokenAddress, signers.bob, auctionAddress, 42);
    await bid(token, tokenAddress, signers.carol, auctionAddress, 30);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    const encryptedWinnerId = await auction.encryptedWinnerId();
    const results = await hre.fhevm.publicDecrypt([encryptedWinnerId]);
    await (await auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof)).wait();

    expect(await auction.winner()).to.eq(signers.bob.address);

    await (await auction.connect(signers.deployer).claimProceeds()).wait();

    await (await auction.connect(signers.alice).claimRefund()).wait();
    await (await auction.connect(signers.carol).claimRefund()).wait();

    const aliceBalEnc = await token.confidentialBalanceOf(signers.alice.address);
    const bobBalEnc = await token.confidentialBalanceOf(signers.bob.address);
    const carolBalEnc = await token.confidentialBalanceOf(signers.carol.address);
    const sellerBalEnc = await token.confidentialBalanceOf(signers.deployer.address);

    const aliceBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceBalEnc, tokenAddress, signers.alice);
    const bobBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, bobBalEnc, tokenAddress, signers.bob);
    const carolBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, carolBalEnc, tokenAddress, signers.carol);
    const sellerBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, sellerBalEnc, tokenAddress, signers.deployer);

    expect(aliceBal).to.eq(100);
    expect(carolBal).to.eq(100);
    expect(bobBal).to.eq(100 - 42);
    expect(sellerBal).to.eq(42);
  });

  it("reverts on bidding without registration", async function () {
    const { signers, token, tokenAddress, auctionAddress } = await deployFixture(3600);

    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 10)).to.be.revertedWithCustomError(
      await ethers.getContractAt("ConfidentialBlindAuction", auctionAddress),
      "NotRegistered",
    );
  });

  it("reverts on double bid from the same bidder", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);
    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 11)).to.be.revertedWithCustomError(
      auction,
      "AlreadyBid",
    );
  });

  it("reverts on close before end time", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await expect(auction.close()).to.be.revertedWithCustomError(auction, "AuctionNotClosed");
  });

  it("reverts when recording winner with a forged proof", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    const encryptedWinnerId = await auction.encryptedWinnerId();
    const results = await hre.fhevm.publicDecrypt([encryptedWinnerId]);

    await expect(
      auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });
});

```

{% endtab %}

{% endtabs %}

</details>
