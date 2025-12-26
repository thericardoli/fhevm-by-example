// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @custom:chapter confidential-voting
/// @custom:category Applications
/// @custom:repo confidential-voting
/// @custom:order 60
/// @title ConfidentialVoting
/// @author Zama
/// @notice One-address-one-vote encrypted yes/no voting, with verifiable public reveal of the final tally.
/// @dev Votes are encrypted inputs imported via FHE.fromExternal with input proofs. Tally revelation uses public
///      decryption proofs verified on-chain via FHE.checkSignatures.
contract ConfidentialVoting is ZamaEthereumConfig {
    error InvalidVotingConfig();
    error VotingNotOpen();
    error VotingNotClosed();
    error ProposalNotFound();
    error ProposalAlreadyClosed();
    error ResultAlreadyRecorded();
    error NotRegistered();
    error AlreadyRegistered();
    error AlreadyVoted();
    error NoVotes();

    struct Proposal {
        euint32 yesCountEnc;
        euint32 noCountEnc;
        uint32 yesCount;
        uint32 noCount;
        uint8 flags;
    }

    uint64 private _start;
    uint64 private _end;

    uint32 private _registeredCount;
    mapping(address voter => bool registered) private _registered;

    mapping(uint32 proposalId => Proposal proposal) private _proposalOfId;
    mapping(uint32 proposalId => mapping(address voter => bool voted)) private _hasVoted;

    /// @notice Emitted when an address is registered as a voter.
    /// @param voter Voter address.
    event Registered(address indexed voter);

    /// @notice Emitted when a vote is cast.
    /// @param voter Voter address.
    /// @param proposalId Proposal id.
    /// @param voteEnc Encrypted vote value (true=yes, false=no).
    event Voted(address indexed voter, uint32 indexed proposalId, ebool indexed voteEnc);

    /// @notice Emitted when a proposal is closed and tallies become publicly decryptable.
    /// @param proposalId Proposal id.
    /// @param yesCountEnc Encrypted yes count (publicly decryptable after close).
    /// @param noCountEnc Encrypted no count (publicly decryptable after close).
    event Closed(uint32 indexed proposalId, euint32 indexed yesCountEnc, euint32 indexed noCountEnc);

    /// @notice Emitted when clear results are recorded on-chain after proof verification.
    /// @param proposalId Proposal id.
    /// @param yesCount Clear yes count.
    /// @param noCount Clear no count.
    event ResultRecorded(uint32 indexed proposalId, uint32 indexed yesCount, uint32 indexed noCount);

    /// @notice Creates a voting contract with a global voting window.
    /// @param start_ Voting start timestamp.
    /// @param end_ Voting end timestamp.
    constructor(uint64 start_, uint64 end_) {
        if (end_ < start_ || end_ == start_) revert InvalidVotingConfig();
        _start = start_;
        _end = end_;
    }

    /// @notice Returns the voting start time.
    /// @return start_ Voting start timestamp.
    function start() external view returns (uint64 start_) {
        return _start;
    }

    /// @notice Returns the voting end time.
    /// @return end_ Voting end timestamp.
    function end() external view returns (uint64 end_) {
        return _end;
    }

    /// @notice Returns the number of registered voters.
    /// @return registeredCount_ Number of registered voters.
    function registeredCount() external view returns (uint32 registeredCount_) {
        return _registeredCount;
    }

    /// @notice Returns whether an address is registered as a voter.
    /// @param voter Voter address.
    /// @return registered_ True if registered.
    function isRegistered(address voter) external view returns (bool registered_) {
        return _registered[voter];
    }

    /// @notice Returns whether the proposal exists.
    /// @param proposalId Proposal id.
    /// @return exists_ True if it has at least one vote.
    function proposalExists(uint32 proposalId) external view returns (bool exists_) {
        return (_proposalOfId[proposalId].flags & 1) != 0;
    }

    /// @notice Returns whether a proposal is closed.
    /// @param proposalId Proposal id.
    /// @return closed_ True if closed.
    function isClosed(uint32 proposalId) external view returns (bool closed_) {
        return (_proposalOfId[proposalId].flags & 2) != 0;
    }

    /// @notice Returns the encrypted yes/no tallies for a proposal.
    /// @param proposalId Proposal id.
    /// @return yesCountEnc Encrypted yes count.
    /// @return noCountEnc Encrypted no count.
    function encryptedTallies(uint32 proposalId) external view returns (euint32 yesCountEnc, euint32 noCountEnc) {
        Proposal storage p = _proposalOfId[proposalId];
        if ((p.flags & 1) == 0) revert ProposalNotFound();
        return (p.yesCountEnc, p.noCountEnc);
    }

    /// @notice Returns the recorded clear result for a proposal (after `recordAndVerifyResult`).
    /// @param proposalId Proposal id.
    /// @return yesCount Clear yes count.
    /// @return noCount Clear no count.
    /// @return recorded True if recorded.
    function result(uint32 proposalId) external view returns (uint32 yesCount, uint32 noCount, bool recorded) {
        Proposal storage p = _proposalOfId[proposalId];
        if ((p.flags & 1) == 0) revert ProposalNotFound();
        return (p.yesCount, p.noCount, (p.flags & 4) != 0);
    }

    /// @notice Registers the caller as a voter.
    function register() external {
        if (_registered[msg.sender]) revert AlreadyRegistered();
        _registered[msg.sender] = true;
        ++_registeredCount;
        emit Registered(msg.sender);
    }

    /// @notice Casts an encrypted yes/no vote on a proposal.
    /// @param proposalId Proposal id.
    /// @param voteExternal External encrypted boolean (true=yes, false=no), bound to (address(this), msg.sender).
    /// @param inputProof Input proof for `vote`.
    function vote(uint32 proposalId, externalEbool voteExternal, bytes calldata inputProof) external {
        if (!_registered[msg.sender]) revert NotRegistered();

        if (block.timestamp < _start || block.timestamp + 1 > _end) revert VotingNotOpen();

        Proposal storage p = _proposalOfId[proposalId];
        if ((p.flags & 2) != 0) revert ProposalAlreadyClosed();
        if (_hasVoted[proposalId][msg.sender]) revert AlreadyVoted();
        _hasVoted[proposalId][msg.sender] = true;

        ebool v = FHE.fromExternal(voteExternal, inputProof);

        if ((p.flags & 1) == 0) {
            p.flags |= 1;
            p.yesCountEnc = FHE.asEuint32(0);
            p.noCountEnc = FHE.asEuint32(0);
            FHE.allowThis(p.yesCountEnc);
            FHE.allowThis(p.noCountEnc);
        }

        euint32 one = FHE.asEuint32(1);
        euint32 zero = FHE.asEuint32(0);

        p.yesCountEnc = FHE.add(p.yesCountEnc, FHE.select(v, one, zero));
        p.noCountEnc = FHE.add(p.noCountEnc, FHE.select(v, zero, one));

        FHE.allowThis(p.yesCountEnc);
        FHE.allowThis(p.noCountEnc);

        emit Voted(msg.sender, proposalId, v);
    }

    /// @notice Closes a proposal and makes the encrypted tallies publicly decryptable.
    /// @param proposalId Proposal id.
    function close(uint32 proposalId) external {
        if (block.timestamp < _end) revert VotingNotClosed();

        Proposal storage p = _proposalOfId[proposalId];
        if ((p.flags & 1) == 0) revert ProposalNotFound();
        if ((p.flags & 2) != 0) revert ProposalAlreadyClosed();

        if (euint32.unwrap(p.yesCountEnc) == bytes32(0) && euint32.unwrap(p.noCountEnc) == bytes32(0)) {
            revert NoVotes();
        }

        p.flags |= 2;
        FHE.makePubliclyDecryptable(p.yesCountEnc);
        FHE.makePubliclyDecryptable(p.noCountEnc);

        emit Closed(proposalId, p.yesCountEnc, p.noCountEnc);
    }

    /// @notice Verifies a public decryption proof for (yesCountEnc, noCountEnc) and records the clear tallies.
    /// @param proposalId Proposal id.
    /// @param abiEncodedClearTallies ABI-encoded clear values (uint32 yesCount, uint32 noCount).
    /// @param decryptionProof KMS decryption proof for the proposal tally handles.
    function recordAndVerifyResult(
        uint32 proposalId,
        bytes calldata abiEncodedClearTallies,
        bytes calldata decryptionProof
    ) external {
        Proposal storage p = _proposalOfId[proposalId];
        if ((p.flags & 1) == 0) revert ProposalNotFound();
        if ((p.flags & 2) == 0) revert VotingNotClosed();
        if ((p.flags & 4) != 0) revert ResultAlreadyRecorded();

        bytes32[] memory handles = new bytes32[](2);
        handles[0] = euint32.unwrap(p.yesCountEnc);
        handles[1] = euint32.unwrap(p.noCountEnc);
        FHE.checkSignatures(handles, abiEncodedClearTallies, decryptionProof);

        (uint32 yesCount, uint32 noCount) = abi.decode(abiEncodedClearTallies, (uint32, uint32));
        p.yesCount = yesCount;
        p.noCount = noCount;
        p.flags |= 4;

        emit ResultRecorded(proposalId, yesCount, noCount);
    }
}
