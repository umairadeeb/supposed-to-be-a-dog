import { describe, expect, it } from 'vitest';
import { Room, normalizeAnswer, normalizeText } from '../engine';
import { cmp, sortedEntries } from '../engine-util';
import {
  continueAfterShow,
  customSettings,
  deltasMap,
  expectEngineError,
  fakeOptionIdFor,
  nonArtistIds,
  playGuessesThenVoteTruth,
  reachGuessing,
  reachVoting,
  roomWithPlayers,
  submitAllDrawings,
  truthOptionId
} from './helpers';

function prior(room: Room): Map<string, number> {
  return new Map(sortedEntries(room.players).map(([id, p]) => [id, p.score]));
}

describe('scoring', () => {
  it('advances_through_guess_vote_and_scores', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const prompts = new Map(room.round.prompts);
    submitAllDrawings(room, 200);
    expect(room.phase).toBe('guessing');

    const artist = room.round.currentArtistId!;
    const voters = nonArtistIds(room);
    playGuessesThenVoteTruth(room, 300);

    const result = room.round.result!;
    expect(result.correctAnswer).toBe(prompts.get(artist));
    const deltas = deltasMap(room);
    expect(deltas.get(artist)).toBe(250);
    expect(deltas.get(voters[0])).toBe(200);
    expect(deltas.get(voters[1])).toBe(200);
    expect(result.perfectTruth).toBe(true);
    expect(result.nobodyFoundIt).toBe(false);
    expect(room.players.get(artist)!.score).toBe(250);
    const events = result.scoreEvents!;
    expect(events.filter((e) => e.kind === 'foundTruth').length).toBe(2);
    expect(events.filter((e) => e.kind === 'artistClarity').length).toBe(2);
    expect(events.filter((e) => e.kind === 'perfectTruth').length).toBe(2);
    expect(events.every((e) => e.relatedPlayerId != null && e.relatedPlayerName != null)).toBe(true);
    for (const delta of result.scoreDeltas) {
      const eventTotal = events
        .filter((e) => e.playerId === delta.playerId)
        .reduce((sum, e) => sum + e.points, 0);
      expect(eventTotal).toBe(delta.delta);
      expect(delta.scoreAfter).toBe(room.players.get(delta.playerId)!.score);
    }
    expect(room.deadlineMs).not.toBeNull();
  });

  it('nobody_found_it_awards_artist_bonus', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    const artist = room.round.currentArtistId!;
    const token = room.turnToken;
    room.submitVote(voters[0], token, fakeOptionIdFor(room, voters[1]), 400);
    room.submitVote(voters[1], token, fakeOptionIdFor(room, voters[0]), 401);

    const result = room.round.result!;
    expect(result.nobodyFoundIt).toBe(true);
    expect(result.perfectTruth).toBe(false);
    const deltas = deltasMap(room);
    expect(deltas.get(artist)).toBe(50);
    expect(deltas.get(voters[0])).toBe(50);
    expect(deltas.get(voters[1])).toBe(50);
    const nobodyEvent = result.scoreEvents!.find((e) => e.kind === 'nobodyFoundIt')!;
    expect(nobodyEvent.playerId).toBe(artist);
    expect(nobodyEvent.points).toBe(50);
    expect(nobodyEvent.relatedPlayerId ?? null).toBeNull();
    expect(nobodyEvent.relatedPlayerName ?? null).toBeNull();
  });

  it('mixed_votes_score_correct_and_fake_author_exactly', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    const artist = room.round.currentArtistId!;
    const token = room.turnToken;
    room.submitVote(voters[0], token, fakeOptionIdFor(room, voters[1]), 400);
    room.submitVote(voters[1], token, truthOptionId(room), 401);

    const result = room.round.result!;
    expect(result.perfectTruth).toBe(false);
    expect(result.nobodyFoundIt).toBe(false);
    const deltas = deltasMap(room);
    expect(deltas.get(voters[1])).toBe(250);
    expect(deltas.get(artist)).toBe(100);
    expect(deltas.get(voters[0])).toBe(0);
  });

  it('disconnected_non_voter_is_excluded_from_perfect_truth_cohort', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    const token = room.turnToken;
    room.submitGuess(voters[0], token, 'fake one', 300);
    room.submitGuess(voters[1], token, 'fake two', 301);
    room.markDisconnected(voters[1], 350);
    room.submitVote(voters[0], room.turnToken, truthOptionId(room), 400);

    expect(room.phase).toBe('results');
    expect(room.round.result!.perfectTruth).toBe(true);
    expect(deltasMap(room).get(voters[0])).toBe(200);
    const artist = room.round.currentArtistId!;
    expect(deltasMap(room).get(artist)).toBe(125);
  });

  it('voter_who_disconnects_after_voting_remains_in_perfect_truth_cohort', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    const artist = room.round.currentArtistId!;
    const token = room.turnToken;
    const truth = truthOptionId(room);

    room.submitVote(voters[1], token, truth, 400);
    room.markDisconnected(voters[1], 401);
    room.submitVote(voters[0], token, truth, 402);

    const result = room.round.result!;
    expect(result.perfectTruth).toBe(true);
    expect(deltasMap(room).get(artist)).toBe(250);
    expect(deltasMap(room).get(voters[0])).toBe(200);
    expect(deltasMap(room).get(voters[1])).toBe(200);
  });

  it('vote_timeout_with_zero_votes_awards_no_nobody_found_bonus', () => {
    const room = roomWithPlayers();
    reachVoting(room, 100);
    const artist = room.round.currentArtistId!;
    const deadline = room.deadlineMs!;
    room.advanceIfExpired(deadline);
    expect(room.phase).toBe('results');
    const result = room.round.result!;
    expect(result.nobodyFoundIt).toBe(false);
    expect(result.perfectTruth).toBe(false);
    expect(deltasMap(room).get(artist)).toBe(0);
    expect(result.scoreEvents!.length).toBe(0);
  });

  it('guess_matching_truth_is_accepted_and_locks_a_scored_correct_vote', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const artist = room.round.currentArtistId!;
    const truth = room.round.prompts.get(artist)!;
    const voters = nonArtistIds(room);
    const token = room.turnToken;
    room.submitGuess(voters[0], token, `  ${truth.toUpperCase()}  `, 300);
    room.submitGuess(voters[1], token, 'plausible fake', 301);

    expect(room.phase).toBe('voting');
    const truthId = truthOptionId(room);
    expect(room.round.votes.get(voters[0]), 'the truth-matching guess should become a locked correct vote').toBe(truthId);
    expect(room.round.votingOptions.length).toBe(2);
    expect(
      room.round.votingOptions.filter((o) => normalizeText(o.text) === normalizeText(truth)).length,
      'the truth-matching guess must not become a fake option'
    ).toBe(1);

    room.submitVote(voters[1], room.turnToken, truthId, 400);

    expect(room.phase).toBe('results');
    const result = room.round.result!;
    expect(deltasMap(room).get(voters[0])).toBe(200);
    expect(result.correctVoterNames).toContain(room.players.get(voters[0])!.name);
  });

  it('sole_truth_option_auto_finishes_without_scoring_an_unsubmitted_guesser', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const artist = room.round.currentArtistId!;
    const truth = room.round.prompts.get(artist)!;
    const voters = nonArtistIds(room);

    room.submitGuess(voters[0], room.turnToken, truth, 300);
    const deadline = room.deadlineMs;
    expect(deadline, 'guessing deadline').not.toBeNull();
    room.advanceIfExpired(deadline!);

    expect(room.phase).toBe('results');
    const truthOption = truthOptionId(room);
    expect(room.round.votes.get(voters[0])).toBe(truthOption);
    expect(room.round.votes.get(voters[1])).toBeUndefined();
    expect(deltasMap(room).get(voters[0])).toBe(200);
    expect(deltasMap(room).get(voters[1])).toBe(0);
    const result = room.round.result!;
    expect(result.correctVoterNames.length).toBe(1);
    expect(result.perfectTruth).toBe(false);
    expect(deltasMap(room).get(artist)).toBe(100);
  });

  it('duplicate_fakes_merge_block_all_coauthors_and_split_each_fooled_award', () => {
    const room = roomWithPlayers();
    room.upsertPlayer('p4', 'Margaret', 2);
    room.upsertPlayer('p5', 'Katherine', 3);
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    const coauthors = voters.slice(0, 3);
    const fooledVoter = voters[3];
    const token = room.turnToken;
    expect(room.submitGuess(coauthors[0], token, '  Same Fake  ', 300)).toBe('snapshot');
    expect(room.submitGuess(coauthors[1], token, 'same   fake', 301)).toBe('snapshot');
    room.submitGuess(coauthors[2], token, 'SAME FAKE', 302);
    room.submitGuess(fooledVoter, token, 'other fake', 303);

    expect(room.phase).toBe('voting');
    const mergedOption = room.round.votingOptions.find((o) => normalizeText(o.text) === 'same fake');
    expect(mergedOption, 'one merged duplicate option').toBeDefined();
    expect(room.round.votingOptions.filter((o) => normalizeText(o.text) === 'same fake').length).toBe(1);
    const voteToken = room.turnToken;
    for (const coauthor of coauthors) {
      expectEngineError(() => room.submitVote(coauthor, voteToken, mergedOption!.id, 400), 'own_guess');
    }

    const truth = truthOptionId(room);
    coauthors.forEach((coauthor, index) => {
      room.submitVote(coauthor, voteToken, truth, 410 + index);
    });
    room.submitVote(fooledVoter, voteToken, mergedOption!.id, 420);

    expect(room.phase).toBe('results');
    const result = room.round.result!;
    const mergedBreakdown = result.breakdown.find((o) => normalizeText(o.optionText) === 'same fake')!;
    const authorNames = mergedBreakdown.authorName ?? '';
    for (const coauthor of coauthors) {
      expect(authorNames).toContain(room.players.get(coauthor)!.name);
    }

    const splitEvents = new Map<string, number>();
    for (const e of result.scoreEvents!) {
      if (e.kind === 'fooledPlayer' && e.relatedPlayerId === fooledVoter) {
        splitEvents.set(e.playerId, e.points);
      }
    }
    expect([...splitEvents.values()].reduce((a, b) => a + b, 0)).toBe(50);
    expect(splitEvents.size).toBe(3);
    const sortedCoauthors = [...coauthors].sort(cmp);
    expect(splitEvents.get(sortedCoauthors[0])).toBe(17);
    expect(splitEvents.get(sortedCoauthors[1])).toBe(17);
    expect(splitEvents.get(sortedCoauthors[2])).toBe(16);
  });

  it('canonically_equivalent_unicode_truth_guess_is_auto_voted', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const artist = room.round.currentArtistId!;
    room.round.prompts.set(artist, 'piñata hosting a reunion');
    const voters = nonArtistIds(room);
    const token = room.turnToken;

    room.submitGuess(voters[0], token, 'pin\u{0303}ata hosting a reunion', 300);
    room.submitGuess(voters[1], token, 'family party', 301);

    expect(room.phase).toBe('voting');
    expect(room.round.votes.get(voters[0])).toBe(truthOptionId(room));
  });

  it('straight_and_smart_apostrophe_truth_matches_lock_the_correct_vote', () => {
    const variants = ["a pirate's parrot", 'a pirate’s parrot', 'a pirate‘s parrot'];
    for (const truth of variants) {
      for (const guess of variants) {
        const room = roomWithPlayers();
        reachGuessing(room, 100);
        const artist = room.round.currentArtistId!;
        room.round.prompts.set(artist, truth);
        const voters = nonArtistIds(room);
        const token = room.turnToken;
        room.submitGuess(voters[0], token, guess, 300);
        expect(room.playerNailedIt(voters[0])).toBe(false);
        room.submitGuess(voters[1], token, 'a fake', 301);
        expect(room.phase).toBe('voting');
        expect(room.playerNailedIt(voters[0])).toBe(true);
        expect(room.round.votingOptions.length).toBe(2);
        const truthOption = truthOptionId(room);
        expect(room.round.votes.get(voters[0])).toBe(truthOption);
        room.submitVote(voters[1], room.turnToken, truthOption, 400);
        expect(deltasMap(room).get(voters[0])).toBe(200);
        expect(room.round.result!.correctAnswer).toBe(truth);
      }
    }
  });

  it('apostrophe_duplicate_fakes_share_authorship_and_split_fooled_points', () => {
    const room = roomWithPlayers();
    room.upsertPlayer('p4', 'Margaret', 2);
    room.upsertPlayer('p5', 'Katherine', 3);
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    let token = room.turnToken;
    const guesses = ["  Pirate's   parrot  ", 'PIRATE’S PARROT', 'pirate‘s parrot', 'a fake'];
    voters.forEach((voter, i) => room.submitGuess(voter, token, guesses[i], 300));
    expect(room.phase).toBe('voting');
    expect(room.round.votingOptions.length).toBe(3);
    const fakeId = fakeOptionIdFor(room, voters[0]);
    for (const voter of voters.slice(0, 3)) {
      expectEngineError(() => room.submitVote(voter, room.turnToken, fakeId, 400), 'own_guess');
    }
    const truthId = truthOptionId(room);
    token = room.turnToken;
    for (const voter of voters.slice(0, 3)) {
      room.submitVote(voter, token, truthId, 401);
    }
    room.submitVote(voters[3], token, fakeId, 402);
    const result = room.round.result!;
    const points = result.scoreEvents!.filter((e) => e.kind === 'fooledPlayer').map((e) => e.points);
    expect(points).toEqual([17, 17, 16]);
    const authors = result.breakdown.find((o) => normalizeAnswer(o.optionText) === "pirate's parrot")!.authorName!;
    for (const voter of voters.slice(0, 3)) {
      expect(authors).toContain(room.players.get(voter)!.name);
    }
    expect(normalizeText("pirate's")).not.toBe(normalizeText('pirate’s'));
  });

  it('reaches_final_scores_then_restart_resets_scores', () => {
    const room = roomWithPlayers();
    const settings = customSettings();
    settings.rounds = 1;
    room.updateSettings(settings, 50);
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);

    for (let i = 0; i < 3; i++) {
      playGuessesThenVoteTruth(room, 300);
      continueAfterShow(room);
    }

    expect(room.phase).toBe('finalScores');
    expect([...room.players.values()].some((p) => p.score > 0)).toBe(true);
    const replayUnlockMs = room.deadlineMs;
    expect(replayUnlockMs, 'final scores unlock deadline').not.toBeNull();
    expect(replayUnlockMs).toBe(room.round.presentation!.continueAtMs + 3_000);
    const priorScores = prior(room);

    expectEngineError(() => room.handleStartOrAdvance(replayUnlockMs! - 1), 'final_scores_locked');
    expect(room.phase).toBe('finalScores');
    expect(prior(room)).toEqual(priorScores);

    room.handleStartOrAdvance(replayUnlockMs!);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    for (const [id, p] of priorScores) {
      expect(p).not.toBe(0);
      expect(room.players.get(id)!.score).toBe(0);
    }
  });
});
