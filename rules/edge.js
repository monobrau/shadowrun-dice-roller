/** SR6 Edge Boost definitions */
export const EDGE_BOOSTS = {
    rerollOneDie: {
        id: 'rerollOneDie',
        cost: 1,
        timing: 'post',
        label: 'Reroll One Die',
        needsDieSelection: true
    },
    addInitiative: {
        id: 'addInitiative',
        cost: 1,
        timing: 'any',
        label: '+3 Initiative Score',
        initiativeOnly: true
    },
    addOneToDie: {
        id: 'addOneToDie',
        cost: 2,
        timing: 'post',
        label: '+1 to One Die',
        needsDieSelection: true
    },
    giveAllyEdge: {
        id: 'giveAllyEdge',
        cost: 2,
        timing: 'any',
        label: 'Give Ally 1 Edge',
        needsAllyTarget: true
    },
    negateFoeEdge: {
        id: 'negateFoeEdge',
        cost: 2,
        timing: 'pre',
        label: 'Negate 1 Foe Edge',
        opposedOnly: true
    },
    buyAutomaticHit: {
        id: 'buyAutomaticHit',
        cost: 3,
        timing: 'any',
        label: 'Buy Automatic Hit'
    },
    healStun: {
        id: 'healStun',
        cost: 3,
        timing: 'any',
        label: 'Heal 1 Stun',
        conditionMonitor: true
    },
    addEdgeToPool: {
        id: 'addEdgeToPool',
        cost: 4,
        timing: 'pre',
        label: 'Add Edge to Pool + Explode 6s'
    },
    rerollFailures: {
        id: 'rerollFailures',
        cost: 4,
        timing: 'post',
        label: 'Reroll All Failed Dice',
        blockedByGlitch: true
    },
    healPhysical: {
        id: 'healPhysical',
        cost: 4,
        timing: 'any',
        label: 'Heal 1 Physical',
        conditionMonitor: true
    },
    twosAsGlitches: {
        id: 'twosAsGlitches',
        cost: 5,
        timing: 'pre',
        label: '2s Count as Glitches (Target)',
        opposedOnly: true
    },
    specialEffect: {
        id: 'specialEffect',
        cost: 5,
        timing: 'any',
        label: 'Create Special Effect',
        narrativeOnly: true
    }
};

export function getBoostsByTiming(timing) {
    return Object.values(EDGE_BOOSTS).filter(b => b.timing === timing || (timing === 'roll' && b.timing !== 'any'));
}

export function canUseBoost(boost, context) {
    const { edgePoints, edgeBoostUsed, hasRoll, isGlitch, timing, isOpposed } = context;

    if (edgeBoostUsed) return false;
    if (edgePoints < boost.cost) return false;
    if (boost.timing === 'pre' && hasRoll) return false;
    if (boost.timing === 'post' && !hasRoll) return false;
    if (boost.blockedByGlitch && isGlitch) return false;
    if (boost.opposedOnly && !isOpposed) return false;
    if (boost.initiativeOnly) return false;
    if (timing && boost.timing !== 'any' && boost.timing !== timing) return false;

    return true;
}
