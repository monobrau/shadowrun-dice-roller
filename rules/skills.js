/** SR6 core skills and linked attributes */
export const SR6_SKILLS = {
    athletics: { name: 'Athletics', linkedAttribute: 'agility' },
    closeCombat: { name: 'Close Combat', linkedAttribute: 'agility' },
    conjuring: { name: 'Conjuring', linkedAttribute: 'willpower' },
    engineering: { name: 'Engineering', linkedAttribute: 'logic' },
    enchantment: { name: 'Enchantment', linkedAttribute: 'logic' },
    firearms: { name: 'Firearms', linkedAttribute: 'agility' },
    influence: { name: 'Influence', linkedAttribute: 'charisma' },
    outdoors: { name: 'Outdoors', linkedAttribute: 'intuition' },
    perception: { name: 'Perception', linkedAttribute: 'intuition' },
    piloting: { name: 'Piloting', linkedAttribute: 'reaction' },
    sorcery: { name: 'Sorcery', linkedAttribute: 'willpower' },
    stealth: { name: 'Stealth', linkedAttribute: 'agility' },
    tasking: { name: 'Tasking', linkedAttribute: 'logic' },
    biotech: { name: 'Biotech', linkedAttribute: 'logic' },
    cracking: { name: 'Cracking', linkedAttribute: 'logic' },
    electronics: { name: 'Electronics', linkedAttribute: 'logic' },
    exoticWeapon: { name: 'Exotic Weapon', linkedAttribute: 'agility' },
    knowledge: { name: 'Knowledge', linkedAttribute: 'logic' },
    language: { name: 'Language', linkedAttribute: 'logic' }
};

export const ATTRIBUTE_LABELS = {
    body: 'Body',
    agility: 'Agility',
    reaction: 'Reaction',
    strength: 'Strength',
    willpower: 'Willpower',
    logic: 'Logic',
    intuition: 'Intuition',
    charisma: 'Charisma'
};

/**
 * Calculate SR6 dice pool: skill + linked attribute + modifiers.
 * Untrained (skill 0): linked attribute - 1.
 */
export function calculateDicePool(config, attributes, customSkills = {}) {
    const {
        skillKey = '',
        skillRating = 0,
        customSkillName = '',
        modifier = 0,
        specialization = false,
        expertise = false,
        useUntrainedPenalty = true
    } = config;

    let skill = skillRating;
    let linkedAttribute = '';

    if (skillKey && SR6_SKILLS[skillKey]) {
        linkedAttribute = SR6_SKILLS[skillKey].linkedAttribute;
        if (skill === 0 && customSkills[skillKey] !== undefined) {
            skill = customSkills[skillKey];
        }
    } else if (customSkillName) {
        const normalized = customSkillName.trim().toLowerCase();
        if (customSkills[normalized] !== undefined) {
            skill = customSkills[normalized];
        }
        linkedAttribute = config.linkedAttribute || '';
    }

    let pool = skill;

    if (linkedAttribute && attributes[linkedAttribute] !== undefined) {
        const attrValue = attributes[linkedAttribute] || 0;
        if (skill === 0 && useUntrainedPenalty) {
            pool += Math.max(0, attrValue - 1);
        } else {
            pool += attrValue;
        }
    }

    if (specialization) pool += 2;
    if (expertise) pool += 3;

    pool += modifier;
    return Math.max(0, pool);
}

/** Buy hits without rolling: 1 hit per 4 dice, round down */
export function buyHitsWithoutRolling(dicePool) {
    if (dicePool < 4) return 0;
    return Math.floor(dicePool / 4);
}
