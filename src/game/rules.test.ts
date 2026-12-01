import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAvatarRadius,
  calculateAvatarAlpha,
  getAvatarExpression,
  isGameOverScore,
  getMarginToGameOver,
  checkProximityCollision,
  generateRandomStake,
  resolveRpsRound,
  settleRpsBattle,
  determineLeaderId,
  checkMatchEnd,
  validateNickname,
  validateRoomCode,
  findSafeSpawnPosition,
  VALID_STAKES,
} from './rules';

test('calculateAvatarRadius follows PRD positive & negative score formulas', () => {
  assert.equal(calculateAvatarRadius(100), 24);
  assert.equal(calculateAvatarRadius(0), 16);
  assert.equal(calculateAvatarRadius(200), 32);
  assert.equal(calculateAvatarRadius(550), 60);
  assert.equal(calculateAvatarRadius(1200), 60); // max cap 60px
  assert.equal(calculateAvatarRadius(-1), 16); // fixed 16px in negative range
  assert.equal(calculateAvatarRadius(-99), 16);
});

test('calculateAvatarAlpha keeps 1.0 for S >= 0 and fades smoothly toward 0.15 for S < 0', () => {
  assert.equal(calculateAvatarAlpha(150), 1.0);
  assert.equal(calculateAvatarAlpha(0), 1.0);
  const alphaMinus40 = calculateAvatarAlpha(-40);
  assert.ok(Math.abs(alphaMinus40 - (1 - 40 / 115)) < 1e-6);
  assert.equal(calculateAvatarAlpha(-99), 0.15);
  assert.equal(calculateAvatarAlpha(-100), 0.15);
});

test('getAvatarExpression maps score bands accurately', () => {
  assert.equal(getAvatarExpression(200), 'confident');
  assert.equal(getAvatarExpression(150), 'confident');
  assert.equal(getAvatarExpression(149), 'calm');
  assert.equal(getAvatarExpression(0), 'calm');
  assert.equal(getAvatarExpression(-1), 'worried');
  assert.equal(getAvatarExpression(-99), 'worried');
});

test('isGameOverScore and margin calculations trigger at -100', () => {
  assert.equal(isGameOverScore(-99), false);
  assert.equal(isGameOverScore(-100), true);
  assert.equal(isGameOverScore(-125), true);
  assert.equal(getMarginToGameOver(100), 200);
  assert.equal(getMarginToGameOver(0), 100);
  assert.equal(getMarginToGameOver(-80), 20);
  assert.equal(getMarginToGameOver(-100), 0);
});

test('checkProximityCollision uses d <= r1 + r2 + 12 and enforces NORMAL status', () => {
  const a = { x: 100, y: 100, radius: 24, status: 'NORMAL' as const };
  const bExact = { x: 160, y: 100, radius: 24, status: 'NORMAL' as const }; // dist=60, r1+r2+12=60
  const bJustOut = { x: 160.1, y: 100, radius: 24, status: 'NORMAL' as const };
  const bShield = { x: 110, y: 100, radius: 24, status: 'SHIELD' as const };
  const bDead = { x: 105, y: 100, radius: 16, status: 'GAME_OVER' as const };

  assert.equal(checkProximityCollision(a, bExact), true);
  assert.equal(checkProximityCollision(a, bJustOut), false);
  assert.equal(checkProximityCollision(a, bShield), false);
  assert.equal(checkProximityCollision(a, bDead), false);
});

test('generateRandomStake always yields a valid 5-point step between 5 and 30', () => {
  for (let i = 0; i < 100; i++) {
    const stake = generateRandomStake();
    assert.ok((VALID_STAKES as readonly number[]).includes(stake));
  }
});

test('resolveRpsRound handles all 9 rock-paper-scissors combinations', () => {
  assert.equal(resolveRpsRound('ROCK', 'SCISSORS'), 1);
  assert.equal(resolveRpsRound('SCISSORS', 'PAPER'), 1);
  assert.equal(resolveRpsRound('PAPER', 'ROCK'), 1);
  assert.equal(resolveRpsRound('SCISSORS', 'ROCK'), -1);
  assert.equal(resolveRpsRound('PAPER', 'SCISSORS'), -1);
  assert.equal(resolveRpsRound('ROCK', 'PAPER'), -1);
  assert.equal(resolveRpsRound('ROCK', 'ROCK'), 0);
  assert.equal(resolveRpsRound('PAPER', 'PAPER'), 0);
  assert.equal(resolveRpsRound('SCISSORS', 'SCISSORS'), 0);
});

test('settleRpsBattle handles win/lose, rematch on 1st draw, end on 2nd draw, and -100 game over', () => {
  const win = settleRpsBattle({
    p1Score: 100,
    p2Score: -80,
    p1Choice: 'ROCK',
    p2Choice: 'SCISSORS',
    stake: 25,
    roundNumber: 1,
  });
  assert.equal(win.isRematch, false);
  assert.equal(win.p1Outcome, 'WIN');
  assert.equal(win.p2Outcome, 'LOSE');
  assert.equal(win.p1NewScore, 125);
  assert.equal(win.p2NewScore, -105);
  assert.equal(win.p1GameOver, false);
  assert.equal(win.p2GameOver, true);

  const draw1 = settleRpsBattle({
    p1Score: 100,
    p2Score: 100,
    p1Choice: 'PAPER',
    p2Choice: 'PAPER',
    stake: 15,
    roundNumber: 1,
  });
  assert.equal(draw1.isRematch, true);
  assert.equal(draw1.p1Outcome, 'DRAW_REMATCH');
  assert.equal(draw1.p1Delta, 0);

  const draw2 = settleRpsBattle({
    p1Score: 100,
    p2Score: 100,
    p1Choice: 'PAPER',
    p2Choice: 'PAPER',
    stake: 15,
    roundNumber: 2,
  });
  assert.equal(draw2.isRematch, false);
  assert.equal(draw2.p1Outcome, 'DRAW_FINAL');
  assert.equal(draw2.p1Delta, 0);
});

test('determineLeaderId selects highest scoring survivor and excludes GAME_OVER players', () => {
  const leader = determineLeaderId([
    { id: 'a', score: 250, status: 'GAME_OVER' },
    { id: 'b', score: 130, status: 'NORMAL' },
    { id: 'c', score: 185, status: 'SHIELD' },
  ]);
  assert.equal(leader, 'c');
});

test('checkMatchEnd detects time up and last survivor standing', () => {
  assert.equal(checkMatchEnd(0, [{ status: 'NORMAL' }, { status: 'NORMAL' }]), 'TIME_UP');
  assert.equal(
    checkMatchEnd(90, [{ status: 'NORMAL' }, { status: 'GAME_OVER' }, { status: 'GAME_OVER' }]),
    'LAST_SURVIVOR'
  );
  assert.equal(
    checkMatchEnd(90, [{ status: 'NORMAL' }, { status: 'SHIELD' }, { status: 'GAME_OVER' }]),
    null
  );
});

test('nickname and room code validators catch invalid input cleanly', () => {
  assert.equal(validateNickname('   ').valid, false);
  assert.equal(validateNickname('너무긴닉네임열글자초과').valid, false);
  assert.equal(validateNickname('민준').valid, true);

  assert.equal(validateRoomCode('123').valid, false);
  assert.equal(validateRoomCode('0456').valid, false);
  assert.equal(validateRoomCode('4821').valid, true);
});

test('findSafeSpawnPosition respects clearance from existing players', () => {
  const existing = [{ x: 800, y: 600, radius: 24, status: 'NORMAL' as const }];
  const pos = findSafeSpawnPosition(existing, 150);
  const dist = Math.hypot(pos.x - 800, pos.y - 600);
  assert.ok(dist >= 150);
});
