/**
 * SR6 Initiative: rank + sum of Initiative Dice (not hit-counting).
 * Tie-break: higher Reaction, then Intuition, then reroll.
 */
export function rollInitiativeScore(reaction, intuition, initiativeDiceCount, rollDieFn, edgeBonus = 0) {
    const dice = [];
    let sum = 0;
    for (let i = 0; i < initiativeDiceCount; i++) {
        const value = rollDieFn();
        dice.push(value);
        sum += value;
    }
    const rank = reaction + intuition;
    const score = rank + sum + edgeBonus;
    return { rank, dice, sum, score, reaction, intuition, edgeBonus };
}

export function compareInitiative(a, b, rollDieFn) {
    if (a.score !== b.score) return b.score - a.score;
    if (a.reaction !== b.reaction) return b.reaction - a.reaction;
    if (a.intuition !== b.intuition) return b.intuition - a.intuition;
    // Final tie-break: reroll initiative dice sum
    const rerollA = rollDieFn() + rollDieFn();
    const rerollB = rollDieFn() + rollDieFn();
    a.tieBreakRoll = rerollA;
    b.tieBreakRoll = rerollB;
    return rerollB - rerollA;
}

export function sortInitiative(combatants, rollDieFn) {
    return [...combatants].sort((a, b) => compareInitiative(a, b, rollDieFn));
}
