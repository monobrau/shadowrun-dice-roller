import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    rollDie, performRoll, detectGlitch, recalculateRoll,
    getOpposedOutcome, countHits, boostDie, rerollAllFailures
} from '../rules/dice.js';
import { buyHitsWithoutRolling, calculateDicePool } from '../rules/skills.js';
import { canUseBoost, EDGE_BOOSTS } from '../rules/edge.js';
import { compareInitiative } from '../rules/initiative.js';

describe('glitch detection', () => {
    it('glitch when more than half are 1s', () => {
        const dice = [
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false },
            { value: 5, original: true, glitchExempt: false }
        ];
        assert.equal(detectGlitch(dice, 4, 1), 'glitch');
    });

    it('no glitch at exactly half ones', () => {
        const dice = [
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false },
            { value: 5, original: true, glitchExempt: false },
            { value: 6, original: true, glitchExempt: false }
        ];
        assert.equal(detectGlitch(dice, 4, 2), null);
    });

    it('critical glitch is glitch with zero hits', () => {
        const dice = [
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false }
        ];
        assert.equal(detectGlitch(dice, 3, 0), 'critical-glitch');
    });

    it('all ones with a hit is regular glitch not critical', () => {
        const dice = [
            { value: 1, original: true, glitchExempt: false },
            { value: 1, original: true, glitchExempt: false },
            { value: 5, original: true, glitchExempt: false }
        ];
        assert.equal(detectGlitch(dice, 3, 1), 'glitch');
    });
});

describe('performRoll', () => {
    function seqRng(values) {
        let i = 0;
        return () => (values[i++] - 0.001) / 6;
    }

    it('counts hits on 5 and 6', () => {
        const roll = performRoll(6, { rng: seqRng([5, 6, 3, 2, 1, 4]) });
        assert.equal(roll.hits, 2);
    });

    it('does not explode 6s by default', () => {
        const roll = performRoll(3, { rng: seqRng([6, 6, 6]) });
        assert.equal(roll.dice.length, 3);
    });

    it('explodes 6s with edge explode mode', () => {
        const roll = performRoll(1, {
            explodeSixes: true,
            edgeExplodeMode: true,
            rng: seqRng([6, 4])
        });
        assert.equal(roll.dice.length, 2);
    });

    it('edge explode 1s do not count for glitches', () => {
        const dice = [
            { value: 6, original: true, glitchExempt: false },
            { value: 1, original: false, glitchExempt: true }
        ];
        assert.equal(detectGlitch(dice, 1, countHits(dice)), null);
    });
});

describe('edge boosts', () => {
    it('blocks reroll failures on glitch', () => {
        assert.equal(canUseBoost(EDGE_BOOSTS.rerollFailures, {
            edgePoints: 4, edgeBoostUsed: false, hasRoll: true,
            isGlitch: true, timing: 'post', isOpposed: false
        }), false);
    });

    it('allows one boost only', () => {
        assert.equal(canUseBoost(EDGE_BOOSTS.buyAutomaticHit, {
            edgePoints: 3, edgeBoostUsed: true, hasRoll: true,
            isGlitch: false, timing: 'post', isOpposed: false
        }), false);
    });
});

describe('opposed outcome', () => {
    it('attacker wins on tie in combat mode', () => {
        const o = getOpposedOutcome(3, 3, true);
        assert.equal(o.winner, 'attacker');
        assert.equal(o.tie, true);
    });

    it('no winner on tie in general mode', () => {
        const o = getOpposedOutcome(3, 3, false);
        assert.equal(o.winner, 'none');
    });
});

describe('buy hits', () => {
    it('1 hit per 4 dice', () => {
        assert.equal(buyHitsWithoutRolling(7), 1);
        assert.equal(buyHitsWithoutRolling(8), 2);
        assert.equal(buyHitsWithoutRolling(3), 0);
    });
});

describe('pool calculation', () => {
    it('untrained skill uses attribute minus 1', () => {
        const pool = calculateDicePool(
            { skillKey: 'firearms', skillRating: 0, modifier: 0 },
            { agility: 4 }
        );
        assert.equal(pool, 3);
    });

    it('trained skill adds attribute', () => {
        const pool = calculateDicePool(
            { skillKey: 'firearms', skillRating: 4, modifier: 0 },
            { agility: 4 }
        );
        assert.equal(pool, 8);
    });
});

describe('recalculate after edge', () => {
    it('clears glitch when +1 removes enough ones', () => {
        const roll = {
            dice: [
                { value: 1, original: true },
                { value: 1, original: true },
                { value: 2, original: true }
            ],
            dicePool: 3,
            boughtHit: false,
            countTwosAsGlitch: false
        };
        roll.dice[0].value = 2;
        roll.dice[0].boosted = true;
        recalculateRoll(roll);
        assert.equal(roll.glitchType, null);
    });
});

describe('initiative tie-break', () => {
    it('breaks ties by reaction then intuition', () => {
        const a = { score: 10, reaction: 5, intuition: 3 };
        const b = { score: 10, reaction: 4, intuition: 6 };
        assert.ok(compareInitiative(a, b, () => 3) < 0);
    });
});
