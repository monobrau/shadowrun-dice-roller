export function rollDie(rng = Math.random) {
    return Math.floor(rng() * 6) + 1;
}

export function countHits(dice) {
    return dice.filter(d => d.value >= 5).length;
}

export function countOnesForGlitch(dice, countTwosAsGlitch = false) {
    let count = 0;
    for (const die of dice) {
        if (!die.original) continue;
        if (die.glitchExempt) continue;
        if (die.value === 1) count++;
        else if (countTwosAsGlitch && die.value === 2) count++;
    }
    return count;
}

/**
 * SR6E glitch: more than half of pool dice are 1s (or 2s if edge boost active).
 * Critical glitch: glitch AND zero hits.
 */
export function detectGlitch(dice, dicePool, hits, options = {}) {
    const { glitchDetection = true, countTwosAsGlitch = false } = options;
    if (!glitchDetection || dicePool <= 0) return null;

    const originalDice = dice.filter(d => d.original);
    const poolSize = originalDice.length || dicePool;
    const halfDice = Math.floor(poolSize / 2);
    const glitchCount = countOnesForGlitch(dice, countTwosAsGlitch);

    if (glitchCount > halfDice && glitchCount > 0) {
        if (hits === 0) return 'critical-glitch';
        return 'glitch';
    }
    return null;
}

function applyExplodingSixes(dice, rollDieFn, edgeExplodeMode) {
    let sixesToProcess = dice.filter(d => d.original && d.value === 6).length;

    while (sixesToProcess > 0) {
        const newValue = rollDieFn();
        dice.push({
            value: newValue,
            exploded: true,
            original: false,
            glitchExempt: edgeExplodeMode && newValue === 1,
            rerolled: false,
            boosted: false
        });
        if (newValue === 6) sixesToProcess++;
        sixesToProcess--;
    }
}

/** Chain explosions from a single new 6 (e.g. after reroll) */
export function explodeFromSix(dice, rollDieFn, edgeExplodeMode) {
    let sixesToProcess = 1;
    while (sixesToProcess > 0) {
        const newValue = rollDieFn();
        dice.push({
            value: newValue,
            exploded: true,
            original: false,
            glitchExempt: edgeExplodeMode && newValue === 1,
            rerolled: false,
            boosted: false
        });
        if (newValue === 6) sixesToProcess++;
        sixesToProcess--;
    }
}

/**
 * @param {number} dicePool - base pool size (before edge pool bonus)
 * @param {object} options
 */
export function performRoll(dicePool, options = {}) {
    const {
        explodeSixes = false,
        edgeExplodeMode = false,
        glitchDetection = true,
        countTwosAsGlitch = false,
        edgePoolBonus = 0,
        rng = Math.random
    } = options;

    const rollDieFn = () => rollDie(rng);
    const totalPool = dicePool + edgePoolBonus;
    const dice = [];
    let ones = 0;

    for (let i = 0; i < totalPool; i++) {
        const value = rollDieFn();
        dice.push({
            value,
            exploded: false,
            original: true,
            glitchExempt: false,
            rerolled: false,
            boosted: false
        });
        if (value === 1) ones++;
    }

    if (explodeSixes) {
        applyExplodingSixes(dice, rollDieFn, edgeExplodeMode);
        ones = dice.filter(d => d.value === 1).length;
    }

    const hits = countHits(dice);
    const glitchType = detectGlitch(dice, totalPool, hits, { glitchDetection, countTwosAsGlitch });

    return {
        dice,
        hits,
        ones,
        glitchType,
        dicePool: totalPool,
        basePool: dicePool,
        edgePoolBonus,
        explodeSixes,
        edgeExplodeMode,
        countTwosAsGlitch,
        boughtHit: false,
        edgeBoostUsed: false,
        edgeBoostId: null,
        timestamp: new Date().toISOString()
    };
}

export function recalculateRoll(roll, options = {}) {
    const { glitchDetection = true } = options;
    roll.hits = countHits(roll.dice) + (roll.boughtHit ? 1 : 0);
    roll.glitchType = detectGlitch(
        roll.dice,
        roll.dicePool,
        roll.hits,
        { glitchDetection, countTwosAsGlitch: roll.countTwosAsGlitch }
    );
    return roll;
}

export function rerollDie(die, rollDieFn, explodeSixes, edgeExplodeMode, diceArray) {
    const newValue = rollDieFn();
    die.value = newValue;
    die.rerolled = true;

    if (newValue === 6 && explodeSixes) {
        explodeFromSix(diceArray, rollDieFn, edgeExplodeMode);
    }
}

export function boostDie(die) {
    if (die.value >= 6) return false;
    die.value = Math.min(6, die.value + 1);
    die.boosted = true;
    return true;
}

export function rerollAllFailures(roll, rollDieFn) {
    for (const die of roll.dice) {
        if (die.value >= 1 && die.value <= 4) {
            die.value = rollDieFn();
            die.rerolled = true;
        }
    }
}

export function getOpposedOutcome(attackerHits, defenderHits, combatMode = true) {
    const netHits = attackerHits - defenderHits;
    if (netHits > 0) {
        return {
            netHits,
            winner: 'attacker',
            text: 'Attacker Succeeds!',
            tie: false
        };
    }
    if (netHits < 0) {
        return {
            netHits,
            winner: 'defender',
            text: 'Defender Succeeds!',
            tie: false
        };
    }
    if (combatMode) {
        return {
            netHits: 0,
            winner: 'attacker',
            text: 'Attacker wins (tie)',
            tie: true
        };
    }
    return {
        netHits: 0,
        winner: 'none',
        text: 'Tie — no success',
        tie: true
    };
}

export function formatRollForClipboard(roll, label = '') {
    const parts = [];
    if (label) parts.push(label);
    parts.push(`${roll.dicePool} dice → ${roll.hits} hit${roll.hits === 1 ? '' : 's'}`);
    if (roll.glitchType === 'critical-glitch') parts.push('CRITICAL GLITCH');
    else if (roll.glitchType === 'glitch') parts.push('GLITCH');
    if (roll.boughtHit) parts.push('(+1 bought hit)');
    return parts.join(' | ');
}
