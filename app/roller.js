import {
    MAX_EDGE, MAX_DICE_POOL, MIN_DICE_POOL, MAX_ATTRIBUTE, MIN_ATTRIBUTE,
    MAX_SKILL, MIN_SKILL, MAX_MODIFIER, MIN_MODIFIER, MAX_HISTORY,
    MAX_INITIATIVE_DICE, MIN_INITIATIVE_DICE, CHARACTER_EXPORT_VERSION
} from '../rules/constants.js';
import { EDGE_BOOSTS, canUseBoost } from '../rules/edge.js';
import {
    rollDie, performRoll, recalculateRoll, rerollDie, boostDie,
    rerollAllFailures, getOpposedOutcome, formatRollForClipboard, countHits
} from '../rules/dice.js';
import { buyHitsWithoutRolling, calculateDicePool, SR6_SKILLS, ATTRIBUTE_LABELS } from '../rules/skills.js';
import { rollInitiativeScore, sortInitiative } from '../rules/initiative.js';
import { STORAGE_KEYS, loadJson, saveJson, loadArray, saveArray, removeKey } from './storage.js';
import { playShadowrunRollSound, resumeAudioContext } from './sounds.js';

const DEFAULT_ATTRIBUTES = {
    body: 3, agility: 3, reaction: 3, strength: 3,
    willpower: 3, logic: 3, intuition: 3, charisma: 3
};

class ShadowrunDiceRoller {
    constructor() {
        this.rollHistory = [];
        this.currentRoll = null;
        this.previousGlitchType = null;
        this.audioContext = null;
        this.pendingEdgeAction = null;
        this.preEdgeBoost = null;
        this.opposedPreBoost = null;
        this.opposedTwosAsGlitches = false;

        this.settings = {
            houseRuleExplodeSixes: false,
            glitchDetection: true,
            enableSounds: false,
            defaultEdge: 0,
            opposedCombatMode: true
        };

        this.characterStats = {
            attributes: { ...DEFAULT_ATTRIBUTES },
            skillRatings: {},
            customSkills: {},
            baseEdge: 2,
            currentEdge: 2,
            stunDamage: 0,
            physicalDamage: 0,
            poolConfig: {
                skillKey: 'firearms',
                skillRating: 3,
                customSkillName: '',
                modifier: 0,
                specialization: false,
                expertise: false
            }
        };

        this.rollPresets = {};
        this.opposedRolls = { attacker: null, defender: null };
        this.initiatives = [];
        this.statistics = {
            totalRolls: 0, totalHits: 0, successfulRolls: 0,
            glitches: 0, criticalGlitches: 0, bestRoll: 0, thresholdRolls: 0
        };

        this.initializeElements();
        this.loadAll();
        this.buildSkillSelects();
        this.applyPoolConfigToUI();
        this.buildSkillRatingsGrid();
        this.buildEdgeButtons();
        this.attachEventListeners();
        this.updateCalculatedPool();
        this.updateConditionMonitors();
        this.updateStatisticsDisplay();
        this.updatePreEdgeButtons();
        this.updateBuyHitsModeUI();
    }

    initializeElements() {
        const $ = id => document.getElementById(id);
        this.settingsToggle = $('settingsToggle');
        this.settingsModal = $('settingsModal');
        this.closeSettings = $('closeSettings');
        this.houseRuleExplodeSixesCheckbox = $('houseRuleExplodeSixes');
        this.glitchDetectionCheckbox = $('glitchDetection');
        this.enableSoundsCheckbox = $('enableSounds');
        this.opposedCombatModeCheckbox = $('opposedCombatMode');
        this.defaultEdgeInput = $('defaultEdge');
        this.clearHistoryBtn = $('clearHistory');

        this.tabBtns = document.querySelectorAll('.tab-btn');
        this.tabContents = document.querySelectorAll('.tab-content');

        this.rollLabelInput = $('rollLabel');
        this.dicePoolInput = $('dicePool');
        this.edgePointsInput = $('edgePoints');
        this.rollButton = $('rollButton');
        this.buyHitsMode = $('buyHitsMode');
        this.buyHitsBanner = $('buyHitsBanner');
        this.buyHitsPreview = $('buyHitsPreview');
        this.rollStage = document.querySelector('.roll-stage');
        this.preEdgeSection = $('preEdgeSection');
        this.copyRollBtn = $('copyRollBtn');

        this.resultsSection = $('resultsSection');
        this.hitCount = $('hitCount');
        this.glitchWarning = $('glitchWarning');
        this.glitchCleared = $('glitchCleared');
        this.diceDisplay = $('diceDisplay');
        this.edgeActions = $('edgeActions');
        this.preEdgeButtons = $('preEdgeButtons');
        this.postEdgeButtons = $('postEdgeButtons');
        this.rollSummary = $('rollSummary');
        this.historyList = $('historyList');
        this.dieSelectionArea = $('dieSelectionArea');
        this.selectableDice = $('selectableDice');
        this.dieSelectionPrompt = $('dieSelectionPrompt');
        this.cancelDieSelectionBtn = $('cancelDieSelection');

        this.statsToggle = $('statsToggle');
        this.statsContent = $('statsContent');
        this.baseEdgeInput = $('baseEdge');
        this.currentEdgeInput = $('currentEdge');
        this.syncEdgeToRollBtn = $('syncEdgeToRoll');
        this.stunBoxes = $('stunBoxes');
        this.physicalBoxes = $('physicalBoxes');

        this.attrInputs = {
            body: $('attrBody'), agility: $('attrAgility'), reaction: $('attrReaction'),
            strength: $('attrStrength'), willpower: $('attrWillpower'), logic: $('attrLogic'),
            intuition: $('attrIntuition'), charisma: $('attrCharisma')
        };

        this.poolSkillKey = $('poolSkillKey');
        this.poolSkillRating = $('poolSkillRating');
        this.poolSpecialization = $('poolSpecialization');
        this.poolExpertise = $('poolExpertise');
        this.poolCustomSkill = $('poolCustomSkill');
        this.poolCustomSkillName = $('poolCustomSkillName');
        this.poolModifier = $('poolModifier');
        this.poolBreakdown = $('poolBreakdown');
        this.calculatedPool = $('calculatedPool');
        this.useCalculatedPool = $('useCalculatedPool');
        this.skillRatingsGrid = $('skillRatingsGrid');
        this.customSkillsList = $('customSkillsList');
        this.addSkillBtn = $('addSkillBtn');
        this.exportCharacterBtn = $('exportCharacterBtn');
        this.importCharacterBtn = $('importCharacterBtn');
        this.importCharacterFile = $('importCharacterFile');

        this.quickPresetSelect = $('quickPresetSelect');
        this.managePresetsBtn = $('managePresetsBtn');
        this.presetsModal = $('presetsModal');
        this.closePresetsModal = $('closePresetsModal');
        this.savePresetBtn = $('savePresetBtn');
        this.presetsList = $('presetsList');

        this.enableThreshold = $('enableThreshold');
        this.thresholdValue = $('thresholdValue');

        this.attackerPool = $('attackerPool');
        this.defenderPool = $('defenderPool');
        this.attackerEdge = $('attackerEdge');
        this.defenderEdge = $('defenderEdge');
        this.useCharPoolAttacker = $('useCharPoolAttacker');
        this.rollAttackerBtn = $('rollAttacker');
        this.rollDefenderBtn = $('rollDefender');
        this.rollBothOpposedBtn = $('rollBothOpposed');
        this.attackerResult = $('attackerResult');
        this.defenderResult = $('defenderResult');
        this.opposedOutcome = $('opposedOutcome');
        this.resetOpposedBtn = $('resetOpposed');
        this.opposedPreEdgeButtons = $('opposedPreEdgeButtons');

        this.combatantName = $('combatantName');
        this.combatantReaction = $('combatantReaction');
        this.combatantIntuition = $('combatantIntuition');
        this.combatantInitDice = $('combatantInitDice');
        this.useCharInitStatsBtn = $('useCharInitStats');
        this.rollInitiativeBtn = $('rollInitiative');
        this.clearInitiativeBtn = $('clearInitiative');
        this.initiativeList = $('initiativeList');
        this.resetStatisticsBtn = $('resetStatistics');
    }

    loadAll() {
        const savedSettings = loadJson(STORAGE_KEYS.settings, {});
        if (savedSettings.ruleOfSix !== undefined && savedSettings.houseRuleExplodeSixes === undefined) {
            savedSettings.houseRuleExplodeSixes = savedSettings.ruleOfSix;
            delete savedSettings.ruleOfSix;
        }
        this.settings = { ...this.settings, ...savedSettings };

        this.houseRuleExplodeSixesCheckbox.checked = this.settings.houseRuleExplodeSixes;
        this.glitchDetectionCheckbox.checked = this.settings.glitchDetection;
        this.enableSoundsCheckbox.checked = this.settings.enableSounds;
        this.opposedCombatModeCheckbox.checked = this.settings.opposedCombatMode;
        this.defaultEdgeInput.value = this.settings.defaultEdge;
        this.edgePointsInput.value = this.settings.defaultEdge;

        this.rollHistory = loadArray(STORAGE_KEYS.history);
        this.updateHistoryDisplay();

        const savedChar = loadJson(STORAGE_KEYS.character, {});
        this.characterStats = {
            ...this.characterStats,
            ...savedChar,
            attributes: { ...DEFAULT_ATTRIBUTES, ...(savedChar.attributes || {}) },
            skillRatings: { ...(savedChar.skillRatings || {}) },
            customSkills: { ...(savedChar.customSkills || {}) },
            poolConfig: { ...this.characterStats.poolConfig, ...(savedChar.poolConfig || {}) }
        };
        this.migrateLegacyPoolConfig();
        this.applyCharacterToUI();

        const savedPresets = loadJson(STORAGE_KEYS.presets, {});
        this.rollPresets = typeof savedPresets === 'object' && !Array.isArray(savedPresets) ? savedPresets : {};
        this.updatePresetsDisplay();

        this.statistics = { ...this.statistics, ...loadJson(STORAGE_KEYS.statistics, {}) };
    }

    migrateLegacyPoolConfig() {
        const pc = this.characterStats.poolConfig;
        if (pc.attribute1 && !pc.skillKey) {
            pc.customSkillName = pc.skillName || '';
            if (pc.skillValue) pc.skillRating = pc.skillValue;
        }
        if (!pc.skillKey && !pc.customSkillName) {
            pc.skillKey = 'firearms';
            pc.skillRating = pc.skillRating || 3;
        }
    }

    applyCharacterToUI() {
        Object.keys(this.characterStats.attributes).forEach(attr => {
            if (this.attrInputs[attr]) this.attrInputs[attr].value = this.characterStats.attributes[attr];
        });
        this.baseEdgeInput.value = this.characterStats.baseEdge ?? 2;
        this.currentEdgeInput.value = this.characterStats.currentEdge ?? 2;

        const pc = this.characterStats.poolConfig;
        this.applyPoolConfigToUI();

        this.updateCustomSkillsDisplay();
        this.updateSkillRatingsGrid();
    }

    applyPoolConfigToUI() {
        const pc = this.characterStats.poolConfig;
        if (this.poolSkillKey) this.poolSkillKey.value = pc.skillKey || '';
        if (this.poolSkillRating) this.poolSkillRating.value = pc.skillRating ?? 0;
        if (this.poolSpecialization) this.poolSpecialization.checked = !!pc.specialization;
        if (this.poolExpertise) this.poolExpertise.checked = !!pc.expertise;
        if (this.poolCustomSkillName) this.poolCustomSkillName.value = pc.customSkillName || '';
        if (this.poolModifier) this.poolModifier.value = pc.modifier ?? 0;
    }

    saveSettings() { saveJson(STORAGE_KEYS.settings, this.settings); }
    saveCharacterStats() { saveJson(STORAGE_KEYS.character, this.characterStats); }
    savePresets() { saveJson(STORAGE_KEYS.presets, this.rollPresets); }
    saveStatistics() { saveJson(STORAGE_KEYS.statistics, this.statistics); }

    buildSkillSelects() {
        Object.entries(SR6_SKILLS).forEach(([key, skill]) => {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = `${skill.name} (${ATTRIBUTE_LABELS[skill.linkedAttribute]})`;
            this.poolSkillKey.appendChild(opt);
        });
    }

    buildSkillRatingsGrid() {
        this.skillRatingsGrid.innerHTML = '';
        Object.entries(SR6_SKILLS).forEach(([key, skill]) => {
            const val = this.characterStats.skillRatings[key] ?? 0;
            const row = document.createElement('div');
            row.className = 'skill-rating-item';
            row.innerHTML = `<label>${skill.name}</label>`;
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            input.max = '12';
            input.value = val;
            input.dataset.skillKey = key;
            input.addEventListener('input', () => {
                this.characterStats.skillRatings[key] = parseInt(input.value) || 0;
                if (this.poolSkillKey.value === key) {
                    this.poolSkillRating.value = input.value;
                    this.characterStats.poolConfig.skillRating = parseInt(input.value) || 0;
                }
                this.saveCharacterStats();
                this.updateCalculatedPool();
            });
            row.appendChild(input);
            this.skillRatingsGrid.appendChild(row);
        });
    }

    updateSkillRatingsGrid() {
        this.skillRatingsGrid.querySelectorAll('input[data-skill-key]').forEach(input => {
            const key = input.dataset.skillKey;
            input.value = this.characterStats.skillRatings[key] ?? 0;
        });
    }

    buildEdgeButtons() {
        const preBoosts = ['addEdgeToPool', 'negateFoeEdge', 'twosAsGlitches'];
        const postBoosts = ['rerollOneDie', 'addOneToDie', 'rerollFailures', 'buyAutomaticHit'];
        const anyBoosts = ['healStun', 'healPhysical', 'specialEffect', 'giveAllyEdge'];

        this.renderEdgeButtonGroup(this.preEdgeButtons, preBoosts, 'pre');
        this.renderEdgeButtonGroup(this.postEdgeButtons, [...postBoosts, ...anyBoosts], 'post');
        this.renderEdgeButtonGroup(this.opposedPreEdgeButtons, ['negateFoeEdge', 'twosAsGlitches'], 'pre', true);
    }

    renderEdgeButtonGroup(container, boostIds, timing, opposedOnly = false) {
        container.innerHTML = '';
        boostIds.forEach(id => {
            const boost = EDGE_BOOSTS[id];
            if (!boost) return;
            if (boost.opposedOnly && !opposedOnly && timing === 'pre' && id !== 'addEdgeToPool') return;
            const btn = document.createElement('button');
            btn.className = 'btn-edge';
            btn.dataset.boostId = id;
            btn.textContent = `${boost.label} (${boost.cost} Edge)`;
            btn.addEventListener('click', () => this.handleEdgeBoost(id, timing, opposedOnly));
            container.appendChild(btn);
        });
    }

    getRollOptions(extra = {}) {
        const explode = this.settings.houseRuleExplodeSixes ||
            this.preEdgeBoost === 'addEdgeToPool' ||
            extra.explodeSixes;
        const edgeExplodeMode = this.preEdgeBoost === 'addEdgeToPool';
        const baseEdgeRating = parseInt(this.baseEdgeInput.value) || 0;

        return {
            explodeSixes: explode,
            edgeExplodeMode,
            edgePoolBonus: this.preEdgeBoost === 'addEdgeToPool' ? baseEdgeRating : 0,
            glitchDetection: this.settings.glitchDetection,
            countTwosAsGlitch: this.opposedTwosAsGlitches || extra.countTwosAsGlitch,
            ...extra
        };
    }

    handleEdgeBoost(boostId, timing, opposedContext = false) {
        const boost = EDGE_BOOSTS[boostId];
        const edgePoints = opposedContext
            ? parseInt(this.attackerEdge.value) || 0
            : parseInt(this.edgePointsInput.value) || 0;

        const hasRoll = !!this.currentRoll;
        const isGlitch = this.currentRoll?.glitchType != null;

        if (!canUseBoost(boost, {
            edgePoints,
            edgeBoostUsed: opposedContext ? false : (this.currentRoll?.edgeBoostUsed || !!this.preEdgeBoost),
            hasRoll,
            isGlitch,
            timing,
            isOpposed: opposedContext
        })) {
            if (this.currentRoll?.edgeBoostUsed) alert('Only one Edge boost per action.');
            else if (isGlitch && boost.blockedByGlitch) alert('Cannot reroll failures when a glitch is rolled.');
            else alert(`Not enough Edge or invalid timing for ${boost.label}.`);
            return;
        }

        if (timing === 'pre' && !hasRoll) {
            if (opposedContext) {
                if (boostId === 'negateFoeEdge') {
                    const foe = parseInt(this.defenderEdge.value) || 0;
                    if (foe < 1) { alert('Defender has no Edge to negate.'); return; }
                    this.defenderEdge.value = foe - 1;
                    this.attackerEdge.value = edgePoints - 2;
                    alert('Negated 1 foe Edge (2 Edge spent).');
                } else if (boostId === 'twosAsGlitches') {
                    this.opposedTwosAsGlitches = true;
                    this.attackerEdge.value = edgePoints - 5;
                    alert('Defender 2s will count as glitches this roll.');
                }
                return;
            }
            if (boostId === 'addEdgeToPool') {
                this.preEdgeBoost = 'addEdgeToPool';
                this.edgePointsInput.value = edgePoints - boost.cost;
                alert(`Pre-boost active: +${parseInt(this.baseEdgeInput.value) || 0} dice, exploding 6s. Roll now.`);
                this.updatePreEdgeButtons();
            }
            return;
        }

        if (!this.currentRoll) return;

        if (boost.needsDieSelection) {
            this.pendingEdgeAction = { boostId, cost: boost.cost };
            this.showDieSelection(boostId === 'rerollOneDie' ? 'Select a die to reroll:' : 'Select a die to boost (+1):');
            return;
        }

        this.applyEdgeBoost(boostId);
    }

    applyEdgeBoost(boostId) {
        const boost = EDGE_BOOSTS[boostId];
        const currentEdge = parseInt(this.edgePointsInput.value) || 0;
        if (currentEdge < boost.cost || this.currentRoll.edgeBoostUsed) return;

        const prevGlitch = this.currentRoll.glitchType;

        switch (boostId) {
            case 'buyAutomaticHit':
                this.currentRoll.boughtHit = true;
                break;
            case 'rerollFailures':
                rerollAllFailures(this.currentRoll, () => rollDie());
                break;
            case 'healStun':
                this.characterStats.stunDamage = Math.max(0, (this.characterStats.stunDamage || 0) - 1);
                this.updateConditionMonitors();
                this.saveCharacterStats();
                break;
            case 'healPhysical':
                this.characterStats.physicalDamage = Math.max(0, (this.characterStats.physicalDamage || 0) - 1);
                this.updateConditionMonitors();
                this.saveCharacterStats();
                break;
            case 'specialEffect':
                prompt('Describe the special effect (GM discretion):');
                break;
            case 'giveAllyEdge':
                alert('Transfer 1 Edge to an ally (you spend 2 Edge).');
                break;
            default:
                return;
        }

        this.currentRoll.edgeBoostUsed = true;
        this.currentRoll.edgeBoostId = boostId;
        this.currentRoll.edgePoints = currentEdge - boost.cost;
        this.edgePointsInput.value = this.currentRoll.edgePoints;
        this.syncCurrentEdgeFromRoll();

        recalculateRoll(this.currentRoll, { glitchDetection: this.settings.glitchDetection });
        this.showGlitchCleared(prevGlitch);
        this.displayResults(this.currentRoll);
        this.updateEdgeActions();
    }

    showDieSelection(promptText) {
        this.dieSelectionPrompt.textContent = promptText;
        this.selectableDice.innerHTML = '';
        this.currentRoll.dice.forEach((die, index) => {
            const el = document.createElement('div');
            el.className = `die selectable-die dice-${die.value === 1 ? '1' : die.value >= 5 ? die.value : '2-4'} ${die.exploded ? 'exploded' : ''}`;
            el.textContent = die.value;
            el.addEventListener('click', () => this.applyDieEdgeAction(index));
            this.selectableDice.appendChild(el);
        });
        this.dieSelectionArea.style.display = 'block';
    }

    applyDieEdgeAction(dieIndex) {
        if (!this.pendingEdgeAction || !this.currentRoll) return;
        const { boostId, cost } = this.pendingEdgeAction;
        const currentEdge = parseInt(this.edgePointsInput.value) || 0;
        if (currentEdge < cost || this.currentRoll.edgeBoostUsed) return;

        const prevGlitch = this.currentRoll.glitchType;
        const die = this.currentRoll.dice[dieIndex];
        const opts = this.getRollOptions();

        if (boostId === 'rerollOneDie') {
            rerollDie(die, () => rollDie(), opts.explodeSixes, opts.edgeExplodeMode, this.currentRoll.dice);
        } else if (boostId === 'addOneToDie') {
            if (!boostDie(die)) {
                alert('Die is already at maximum (6).');
                this.cancelDieSelection();
                return;
            }
        }

        this.currentRoll.edgeBoostUsed = true;
        this.currentRoll.edgeBoostId = boostId;
        this.currentRoll.edgePoints = currentEdge - cost;
        this.edgePointsInput.value = this.currentRoll.edgePoints;
        this.syncCurrentEdgeFromRoll();

        recalculateRoll(this.currentRoll, { glitchDetection: this.settings.glitchDetection });
        this.cancelDieSelection();
        this.showGlitchCleared(prevGlitch);
        this.displayResults(this.currentRoll);
        this.updateEdgeActions();
    }

    cancelDieSelection() {
        this.dieSelectionArea.style.display = 'none';
        this.pendingEdgeAction = null;
        this.selectableDice.innerHTML = '';
    }

    showGlitchCleared(prevGlitch) {
        if (prevGlitch && !this.currentRoll.glitchType) {
            this.glitchCleared.style.display = 'block';
        } else {
            this.glitchCleared.style.display = 'none';
        }
    }

    syncCurrentEdgeFromRoll() {
        const val = parseInt(this.edgePointsInput.value) || 0;
        this.characterStats.currentEdge = val;
        this.currentEdgeInput.value = val;
        this.saveCharacterStats();
    }

    updatePreEdgeButtons() {
        this.preEdgeButtons.querySelectorAll('.btn-edge').forEach(btn => {
            const id = btn.dataset.boostId;
            const edge = parseInt(this.edgePointsInput.value) || 0;
            btn.disabled = !!this.preEdgeBoost || !!this.currentRoll ||
                !canUseBoost(EDGE_BOOSTS[id], { edgePoints: edge, edgeBoostUsed: !!this.preEdgeBoost, hasRoll: false, timing: 'pre', isOpposed: false });
        });
    }

    updateEdgeActions() {
        const edge = parseInt(this.edgePointsInput.value) || 0;
        const show = edge > 0 && this.currentRoll && !this.currentRoll.edgeBoostUsed;

        this.edgeActions.style.display = show ? 'block' : 'none';
        if (!show) {
            this.cancelDieSelection();
            return;
        }

        this.postEdgeButtons.querySelectorAll('.btn-edge').forEach(btn => {
            const boost = EDGE_BOOSTS[btn.dataset.boostId];
            btn.disabled = !canUseBoost(boost, {
                edgePoints: edge,
                edgeBoostUsed: this.currentRoll.edgeBoostUsed,
                hasRoll: true,
                isGlitch: !!this.currentRoll.glitchType,
                timing: 'post',
                isOpposed: false
            });
        });
    }

    updateCalculatedPool() {
        const pc = this.characterStats.poolConfig;
        pc.skillKey = this.poolSkillKey.value;
        pc.skillRating = parseInt(this.poolSkillRating.value) || 0;
        pc.customSkillName = this.poolCustomSkillName.value;
        pc.modifier = parseInt(this.poolModifier.value) || 0;
        pc.specialization = this.poolSpecialization.checked;
        pc.expertise = this.poolExpertise.checked;

        if (pc.skillKey && this.characterStats.skillRatings[pc.skillKey] !== undefined) {
            pc.skillRating = this.characterStats.skillRatings[pc.skillKey];
            this.poolSkillRating.value = pc.skillRating;
        } else if (pc.skillKey) {
            pc.skillRating = parseInt(this.poolSkillRating.value) || 0;
        }

        const pool = calculateDicePool(pc, this.characterStats.attributes, this.characterStats.customSkills);
        this.calculatedPool.textContent = pool;

        const skill = pc.skillKey ? SR6_SKILLS[pc.skillKey] : null;
        let breakdown = '';
        if (skill) {
            breakdown = `${skill.name} (${pc.skillRating}) + ${ATTRIBUTE_LABELS[skill.linkedAttribute]} (${this.characterStats.attributes[skill.linkedAttribute]})`;
            if (pc.specialization) breakdown += ' + Spec(2)';
            if (pc.expertise) breakdown += ' + Expert(3)';
            if (pc.modifier) breakdown += ` ${pc.modifier >= 0 ? '+' : ''}${pc.modifier}`;
        } else if (pc.customSkillName) {
            breakdown = `${pc.customSkillName} (custom skill)`;
            if (pc.modifier) breakdown += ` ${pc.modifier >= 0 ? '+' : ''}${pc.modifier}`;
        } else {
            breakdown = 'Select an SR6 skill or enter a custom skill name';
        }
        this.poolBreakdown.textContent = breakdown;

        if (this.useCalculatedPool.checked) {
            this.dicePoolInput.value = pool > 0 ? pool : MIN_DICE_POOL;
        }
        if (this.buyHitsMode?.checked) this.updateBuyHitsModeUI();
    }

    getEffectiveDicePool() {
        const manualPool = parseInt(this.dicePoolInput.value, 10);
        const calculated = parseInt(this.calculatedPool.textContent, 10) || 0;

        if (this.useCalculatedPool.checked) {
            return calculated > 0 ? calculated : (Number.isFinite(manualPool) ? manualPool : MIN_DICE_POOL);
        }
        return Number.isFinite(manualPool) ? manualPool : MIN_DICE_POOL;
    }

    updateBuyHitsModeUI() {
        const active = this.buyHitsMode.checked;
        const pool = this.getEffectiveDicePool();
        const hits = buyHitsWithoutRolling(Math.max(0, pool));

        this.rollStage?.classList.toggle('roll-stage--buy-hits', active);
        if (this.buyHitsBanner) this.buyHitsBanner.hidden = !active;
        if (this.preEdgeSection) this.preEdgeSection.style.display = active ? 'none' : '';

        if (active) {
            if (this.enableThreshold.checked) {
                this.enableThreshold.checked = false;
                this.thresholdValue.disabled = true;
            }
            if (this.buyHitsPreview) {
                this.buyHitsPreview.textContent = pool < 4
                    ? `Need at least 4 dice (current pool: ${pool}). No roll will be made.`
                    : `${pool} dice → ${hits} hit${hits === 1 ? '' : 's'}. No dice will be rolled.`;
            }
            if (this.rollButton) {
                this.rollButton.textContent = pool >= 4
                    ? `Buy ${hits} Hit${hits === 1 ? '' : 's'} (no roll)`
                    : 'Buy Hits (need 4+ dice)';
                this.rollButton.classList.add('btn-buy-hits');
            }
        } else if (this.rollButton) {
            this.rollButton.textContent = 'Roll Dice';
            this.rollButton.classList.remove('btn-buy-hits');
        }
    }

    updateConditionMonitors() {
        const render = (container, filled, max = 12) => {
            container.innerHTML = '';
            for (let i = 0; i < max; i++) {
                const box = document.createElement('span');
                box.className = 'condition-box' + (i < filled ? ' filled' : '');
                box.addEventListener('click', () => {
                    const key = container === this.stunBoxes ? 'stunDamage' : 'physicalDamage';
                    this.characterStats[key] = i < filled ? i : i + 1;
                    this.saveCharacterStats();
                    this.updateConditionMonitors();
                });
                container.appendChild(box);
            }
        };
        render(this.stunBoxes, this.characterStats.stunDamage || 0);
        render(this.physicalBoxes, this.characterStats.physicalDamage || 0);
    }

    rollDice() {
        const dicePool = this.getEffectiveDicePool();

        if (dicePool < MIN_DICE_POOL || dicePool > MAX_DICE_POOL) {
            if (this.useCalculatedPool.checked && (parseInt(this.calculatedPool.textContent, 10) || 0) === 0) {
                alert('Calculated pool is 0. Select an SR6 skill (Character Stats), set a skill rating, or uncheck "Use Calculated Pool" and enter a pool manually.');
            } else {
                alert(`Dice pool must be between ${MIN_DICE_POOL} and ${MAX_DICE_POOL}`);
            }
            return;
        }

        const edgePoints = parseInt(this.edgePointsInput.value) || 0;
        if (this.preEdgeBoost === 'addEdgeToPool' && edgePoints < 0) {
            alert('Not enough Edge for pool boost.');
            return;
        }

        if (this.buyHitsMode.checked) {
            const hits = buyHitsWithoutRolling(dicePool);
            if (hits === 0) { alert('Need at least 4 dice to buy hits.'); return; }
            this.currentRoll = {
                dice: [], hits, ones: 0, glitchType: null, dicePool,
                boughtHit: false, edgeBoostUsed: false, label: this.rollLabelInput.value.trim(),
                boughtHits: true, timestamp: new Date().toISOString()
            };
            this.preEdgeBoost = null;
            this.displayResults(this.currentRoll, true);
            this.addToHistory(this.currentRoll);
            this.updateEdgeActions();
            this.buyHitsMode.checked = false;
            this.updateBuyHitsModeUI();
            return;
        }

        const opts = this.getRollOptions();
        const roll = performRoll(dicePool, opts);
        roll.edgePoints = edgePoints;
        roll.label = this.rollLabelInput.value.trim();
        if (this.preEdgeBoost === 'addEdgeToPool') {
            roll.edgeBoostUsed = true;
            roll.edgeBoostId = 'addEdgeToPool';
        }

        this.currentRoll = roll;
        this.preEdgeBoost = null;
        this.previousGlitchType = null;
        this.displayResults(roll, true);
        this.addToHistory(roll);
        this.updateEdgeActions();
        this.updatePreEdgeButtons();
    }

    displayResults(roll, countStats = false) {
        this.resultsSection.style.display = 'block';

        let thresholdIndicator = '';
        const thresholdEnabled = this.enableThreshold.checked;
        const threshold = parseInt(this.thresholdValue.value) || 1;
        if (thresholdEnabled) {
            thresholdIndicator = roll.hits >= threshold
                ? '<span class="threshold-indicator threshold-success">✓ Success!</span>'
                : `<span class="threshold-indicator threshold-failure">✗ Failed (need ${threshold})</span>`;
        }

        this.hitCount.innerHTML = roll.boughtHits
            ? `${roll.hits} ${roll.hits === 1 ? 'Hit' : 'Hits'} <span class="buy-hits-tag">bought</span>${thresholdIndicator}`
            : `${roll.hits} ${roll.hits === 1 ? 'Hit' : 'Hits'}${thresholdIndicator}`;
        if (countStats && !roll.boughtHits) this.updateStatistics(roll, thresholdEnabled, threshold);

        this.diceDisplay.innerHTML = '';
        if (roll.boughtHits) {
            this.diceDisplay.innerHTML = `<p class="buy-hits-result">No roll — bought <strong>${roll.hits}</strong> hit${roll.hits === 1 ? '' : 's'} from ${roll.dicePool} dice (SR6: 1 per 4, round down).</p>`;
        } else {
            roll.dice.forEach((die, index) => {
                const el = document.createElement('div');
                let cls = `die roll-animation dice-${die.value === 1 ? '1' : die.value >= 5 ? die.value : '2-4'}`;
                if (die.exploded) cls += ' exploded';
                if (die.rerolled) cls += ' rerolled';
                if (die.boosted) cls += ' boosted';
                el.className = cls;
                el.textContent = die.value;
                el.style.animationDelay = `${index * 0.05}s`;
                this.diceDisplay.appendChild(el);
            });
        }

        if (roll.glitchType) {
            this.glitchWarning.style.display = 'block';
            this.glitchWarning.className = `glitch-warning ${roll.glitchType}`;
            this.glitchWarning.textContent = roll.glitchType === 'critical-glitch'
                ? '⚠️ CRITICAL GLITCH! (glitch + zero hits)'
                : '⚠️ GLITCH! (more than half dice are 1s)';
        } else {
            this.glitchWarning.style.display = 'none';
        }

        const exploded = roll.dice?.filter(d => d.exploded).length || 0;
        let summary = roll.boughtHits
            ? `Bought ${roll.hits} ${roll.hits === 1 ? 'hit' : 'hits'} from ${roll.dicePool} dice (no roll).`
            : `Rolled ${roll.basePool ?? roll.dicePool} dice${roll.edgePoolBonus ? ` (+${roll.edgePoolBonus} Edge)` : ''}${exploded ? ` (${exploded} exploded)` : ''}. ${roll.hits} hits.`;
        if (roll.boughtHit) summary += ' (1 bought with Edge)';
        if (roll.edgeBoostId) summary += ` [Edge: ${EDGE_BOOSTS[roll.edgeBoostId]?.label || roll.edgeBoostId}]`;
        this.rollSummary.textContent = summary;

        if (this.settings.enableSounds && !roll.boughtHits) {
            this.playRollSound(roll.dice?.length || roll.dicePool || roll.basePool, false, roll.glitchType);
        }
    }

    attachEventListeners() {
        this.tabBtns.forEach(btn => btn.addEventListener('click', () => this.switchTab(btn.dataset.tab)));

        this.settingsToggle.addEventListener('click', () => { this.settingsModal.style.display = 'flex'; });
        this.closeSettings.addEventListener('click', () => { this.settingsModal.style.display = 'none'; });
        this.settingsModal.addEventListener('click', e => { if (e.target === this.settingsModal) this.settingsModal.style.display = 'none'; });

        this.houseRuleExplodeSixesCheckbox.addEventListener('change', e => {
            this.settings.houseRuleExplodeSixes = e.target.checked;
            this.saveSettings();
        });
        this.glitchDetectionCheckbox.addEventListener('change', e => {
            this.settings.glitchDetection = e.target.checked;
            this.saveSettings();
        });
        this.enableSoundsCheckbox.addEventListener('change', e => {
            this.settings.enableSounds = e.target.checked;
            this.saveSettings();
        });
        this.opposedCombatModeCheckbox.addEventListener('change', e => {
            this.settings.opposedCombatMode = e.target.checked;
            this.saveSettings();
        });
        this.defaultEdgeInput.addEventListener('change', e => {
            this.settings.defaultEdge = Math.max(0, Math.min(MAX_EDGE, parseInt(e.target.value) || 0));
            this.saveSettings();
        });
        this.clearHistoryBtn.addEventListener('click', () => {
            if (confirm('Clear all roll history?')) {
                this.rollHistory = [];
                removeKey(STORAGE_KEYS.history);
                this.updateHistoryDisplay();
            }
        });

        this.rollButton.addEventListener('click', () => this.rollDice());
        this.copyRollBtn.addEventListener('click', () => this.copyRollToClipboard());
        this.cancelDieSelectionBtn.addEventListener('click', () => this.cancelDieSelection());
        this.dicePoolInput.addEventListener('keypress', e => { if (e.key === 'Enter') this.rollDice(); });
        this.edgePointsInput.addEventListener('keypress', e => { if (e.key === 'Enter') this.rollDice(); });
        this.buyHitsMode.addEventListener('change', () => this.updateBuyHitsModeUI());
        this.dicePoolInput.addEventListener('input', () => {
            if (this.buyHitsMode.checked) this.updateBuyHitsModeUI();
        });

        this.statsToggle.addEventListener('click', () => {
            const open = this.statsContent.getAttribute('aria-expanded') === 'true';
            this.statsContent.style.display = open ? 'none' : 'block';
            this.statsContent.setAttribute('aria-expanded', !open);
            this.statsToggle.setAttribute('aria-expanded', !open);
        });

        Object.keys(this.attrInputs).forEach(attr => {
            this.attrInputs[attr].addEventListener('input', e => {
                this.characterStats.attributes[attr] = parseInt(e.target.value) || MIN_ATTRIBUTE;
                this.saveCharacterStats();
                this.updateCalculatedPool();
            });
        });

        [this.poolSkillKey, this.poolSkillRating, this.poolSpecialization, this.poolExpertise,
            this.poolCustomSkillName, this.poolModifier].forEach(el => {
            el.addEventListener('change', () => { this.saveCharacterStats(); this.updateCalculatedPool(); });
            el.addEventListener('input', () => { this.saveCharacterStats(); this.updateCalculatedPool(); });
        });

        this.poolSkillKey.addEventListener('change', () => {
            const key = this.poolSkillKey.value;
            if (key && this.characterStats.skillRatings[key] !== undefined) {
                this.poolSkillRating.value = this.characterStats.skillRatings[key];
            }
            this.saveCharacterStats();
            this.updateCalculatedPool();
        });

        this.useCalculatedPool.addEventListener('change', () => { if (this.useCalculatedPool.checked) this.updateCalculatedPool(); });

        this.baseEdgeInput.addEventListener('change', () => {
            this.characterStats.baseEdge = Math.max(0, Math.min(MAX_EDGE, parseInt(this.baseEdgeInput.value) || 0));
            this.saveCharacterStats();
        });
        this.currentEdgeInput.addEventListener('change', () => {
            this.characterStats.currentEdge = Math.max(0, Math.min(MAX_EDGE, parseInt(this.currentEdgeInput.value) || 0));
            this.saveCharacterStats();
        });
        this.syncEdgeToRollBtn.addEventListener('click', () => {
            this.edgePointsInput.value = this.characterStats.currentEdge;
        });

        this.addSkillBtn.addEventListener('click', () => this.addCustomSkill());
        this.exportCharacterBtn.addEventListener('click', () => this.exportCharacter());
        this.importCharacterBtn.addEventListener('click', () => this.importCharacterFile.click());
        this.importCharacterFile.addEventListener('change', e => this.importCharacter(e));

        this.managePresetsBtn.addEventListener('click', () => { this.presetsModal.style.display = 'flex'; });
        this.closePresetsModal.addEventListener('click', () => { this.presetsModal.style.display = 'none'; });
        this.presetsModal.addEventListener('click', e => { if (e.target === this.presetsModal) this.presetsModal.style.display = 'none'; });
        this.savePresetBtn.addEventListener('click', () => this.saveCurrentAsPreset());
        this.quickPresetSelect.addEventListener('change', e => { if (e.target.value) this.loadPreset(e.target.value); });

        this.rollAttackerBtn.addEventListener('click', () => this.rollOpposedSide('attacker'));
        this.rollDefenderBtn.addEventListener('click', () => this.rollOpposedSide('defender'));
        this.rollBothOpposedBtn.addEventListener('click', () => { this.rollOpposedSide('attacker'); this.rollOpposedSide('defender'); });
        this.resetOpposedBtn.addEventListener('click', () => this.resetOpposedRoll());
        this.useCharPoolAttacker.addEventListener('click', () => {
            const pool = parseInt(this.calculatedPool.textContent) || MIN_DICE_POOL;
            this.attackerPool.value = pool;
        });

        this.enableThreshold.addEventListener('change', e => { this.thresholdValue.disabled = !e.target.checked; });

        this.useCharInitStatsBtn.addEventListener('click', () => {
            this.combatantReaction.value = this.characterStats.attributes.reaction;
            this.combatantIntuition.value = this.characterStats.attributes.intuition;
        });
        this.rollInitiativeBtn.addEventListener('click', () => this.addInitiative());
        this.clearInitiativeBtn.addEventListener('click', () => this.clearInitiatives());
        this.resetStatisticsBtn.addEventListener('click', () => this.resetStatistics());
    }

    switchTab(tabName) {
        this.tabBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabName));
        this.tabContents.forEach(c => c.classList.toggle('active', c.id === `tab-${tabName}`));
    }

    copyRollToClipboard() {
        if (!this.currentRoll) return;
        const text = formatRollForClipboard(this.currentRoll, this.currentRoll.label);
        navigator.clipboard.writeText(text).then(() => alert('Copied to clipboard!')).catch(() => alert(text));
    }

    addToHistory(roll) {
        this.rollHistory.unshift(roll);
        if (this.rollHistory.length > MAX_HISTORY) this.rollHistory = this.rollHistory.slice(0, MAX_HISTORY);
        try { saveArray(STORAGE_KEYS.history, this.rollHistory); } catch { this.rollHistory = this.rollHistory.slice(0, 10); }
        this.updateHistoryDisplay();
    }

    updateHistoryDisplay() {
        this.historyList.innerHTML = this.rollHistory.length === 0
            ? '<p style="color: var(--text-secondary); text-align: center;">No rolls yet</p>'
            : '';
        this.rollHistory.forEach(roll => {
            const item = document.createElement('div');
            item.className = 'history-item';
            const info = document.createElement('div');
            info.className = 'history-item-info';
            const time = new Date(roll.timestamp).toLocaleTimeString();
            let text = roll.label ? `${roll.label} — ` : '';
            text += `${roll.dicePool} dice @ ${time}`;
            if (roll.type === 'opposed') text += ` [${roll.side}]`;
            if (roll.glitchType) text += roll.glitchType === 'critical-glitch' ? ' — CRIT GLITCH' : ' — GLITCH';
            info.textContent = text;
            const hits = document.createElement('div');
            hits.className = 'history-item-hits';
            hits.textContent = `${roll.hits} ${roll.hits === 1 ? 'Hit' : 'Hits'}`;
            item.appendChild(info);
            item.appendChild(hits);
            this.historyList.appendChild(item);
        });
    }

    rollOpposedSide(side) {
        const poolInput = side === 'attacker' ? this.attackerPool : this.defenderPool;
        const pool = parseInt(poolInput.value) || MIN_DICE_POOL;
        if (pool < MIN_DICE_POOL || pool > MAX_DICE_POOL) {
            alert(`Dice pool must be between ${MIN_DICE_POOL} and ${MAX_DICE_POOL}`);
            return;
        }

        const countTwos = side === 'defender' && this.opposedTwosAsGlitches;
        const roll = performRoll(pool, {
            explodeSixes: this.settings.houseRuleExplodeSixes,
            glitchDetection: this.settings.glitchDetection,
            countTwosAsGlitch: countTwos
        });
        roll.side = side;
        roll.type = 'opposed';
        this.opposedRolls[side] = roll;
        this.displayOpposedResult(roll, side === 'attacker' ? this.attackerResult : this.defenderResult);
        this.updateOpposedOutcome();
        this.addToHistory(roll);
        this.updateStatistics(roll, false, 0);
        if (this.settings.enableSounds) this.playRollSound(pool, false, roll.glitchType);
    }

    displayOpposedResult(roll, container) {
        container.innerHTML = '';
        const hitsDiv = document.createElement('div');
        hitsDiv.className = 'opposed-result-hits';
        hitsDiv.textContent = `${roll.hits} ${roll.hits === 1 ? 'Hit' : 'Hits'}`;
        container.appendChild(hitsDiv);
        if (roll.glitchType) {
            const g = document.createElement('div');
            g.className = `opposed-glitch ${roll.glitchType}`;
            g.textContent = roll.glitchType === 'critical-glitch' ? 'CRITICAL GLITCH' : 'GLITCH';
            container.appendChild(g);
        }
        const diceDiv = document.createElement('div');
        diceDiv.className = 'opposed-result-dice';
        roll.dice.forEach(die => {
            const el = document.createElement('div');
            el.className = `die dice-${die.value === 1 ? '1' : die.value >= 5 ? die.value : '2-4'}${die.exploded ? ' exploded' : ''}`;
            el.textContent = die.value;
            diceDiv.appendChild(el);
        });
        container.appendChild(diceDiv);
    }

    updateOpposedOutcome() {
        if (!this.opposedRolls.attacker || !this.opposedRolls.defender) {
            this.opposedOutcome.style.display = 'none';
            this.resetOpposedBtn.style.display = 'none';
            return;
        }
        const outcome = getOpposedOutcome(
            this.opposedRolls.attacker.hits,
            this.opposedRolls.defender.hits,
            this.settings.opposedCombatMode
        );
        this.opposedOutcome.style.display = 'block';
        this.resetOpposedBtn.style.display = 'block';
        this.opposedOutcome.innerHTML = `
            <h3>Outcome</h3>
            <div class="net-hits" style="color: ${outcome.winner === 'attacker' ? 'var(--success)' : outcome.winner === 'defender' ? 'var(--glitch)' : 'var(--text-secondary)'}">
                ${outcome.netHits !== 0 ? `${Math.abs(outcome.netHits)} Net ${Math.abs(outcome.netHits) === 1 ? 'Hit' : 'Hits'}` : (outcome.tie ? 'Tie' : '0 Net Hits')}
            </div>
            <div class="outcome-text">${outcome.text}</div>`;
    }

    resetOpposedRoll() {
        this.opposedRolls = { attacker: null, defender: null };
        this.opposedTwosAsGlitches = false;
        this.attackerResult.innerHTML = '';
        this.defenderResult.innerHTML = '';
        this.opposedOutcome.style.display = 'none';
        this.resetOpposedBtn.style.display = 'none';
    }

    updateStatistics(roll, thresholdEnabled = false, threshold = 1) {
        this.statistics.totalRolls++;
        this.statistics.totalHits += roll.hits;
        const success = thresholdEnabled ? roll.hits >= threshold : roll.hits > 0;
        if (success) this.statistics.successfulRolls++;
        if (thresholdEnabled) this.statistics.thresholdRolls = (this.statistics.thresholdRolls || 0) + 1;
        if (roll.glitchType === 'glitch') this.statistics.glitches++;
        if (roll.glitchType === 'critical-glitch') this.statistics.criticalGlitches++;
        if (roll.hits > this.statistics.bestRoll) this.statistics.bestRoll = roll.hits;
        this.saveStatistics();
        this.updateStatisticsDisplay();
    }

    updateStatisticsDisplay() {
        document.getElementById('statTotalRolls').textContent = this.statistics.totalRolls;
        document.getElementById('statAvgHits').textContent = this.statistics.totalRolls > 0
            ? (this.statistics.totalHits / this.statistics.totalRolls).toFixed(1) : '0.0';
        document.getElementById('statSuccessRate').textContent = this.statistics.totalRolls > 0
            ? `${Math.round((this.statistics.successfulRolls / this.statistics.totalRolls) * 100)}%` : '0%';
        document.getElementById('statSuccessSubtext').textContent = this.statistics.thresholdRolls
            ? '(threshold when enabled)' : '(1+ hits)';
        const totalG = this.statistics.glitches + this.statistics.criticalGlitches;
        document.getElementById('statGlitchRate').textContent = this.statistics.totalRolls > 0
            ? `${Math.round((totalG / this.statistics.totalRolls) * 100)}%` : '0%';
        document.getElementById('statCriticalGlitches').textContent = this.statistics.criticalGlitches;
        document.getElementById('statBestRoll').textContent = this.statistics.bestRoll;
    }

    resetStatistics() {
        if (!confirm('Reset all statistics?')) return;
        this.statistics = { totalRolls: 0, totalHits: 0, successfulRolls: 0, glitches: 0, criticalGlitches: 0, bestRoll: 0, thresholdRolls: 0 };
        this.saveStatistics();
        this.updateStatisticsDisplay();
    }

    addInitiative() {
        const name = this.combatantName.value.trim();
        if (!name) { alert('Enter a combatant name'); return; }
        const reaction = parseInt(this.combatantReaction.value) || 3;
        const intuition = parseInt(this.combatantIntuition.value) || 3;
        const initDice = Math.max(MIN_INITIATIVE_DICE, Math.min(MAX_INITIATIVE_DICE, parseInt(this.combatantInitDice.value) || 1));

        const result = rollInitiativeScore(reaction, intuition, initDice, () => rollDie());
        this.initiatives.push({
            id: Date.now(),
            name,
            reaction,
            intuition,
            initiativeDice: initDice,
            dice: result.dice,
            roll: result.sum,
            score: result.score
        });

        this.initiatives = sortInitiative(this.initiatives, () => rollDie());
        this.combatantName.value = '';
        this.updateInitiativeDisplay();
        if (this.settings.enableSounds) this.playRollSound(initDice, true);
    }

    addInitiativeEdgeBonus(combatantId) {
        const c = this.initiatives.find(x => x.id === combatantId);
        if (!c) return;
        const edge = parseInt(this.currentEdgeInput.value) || 0;
        if (edge < 1) { alert('Need 1 Edge'); return; }
        c.score += 3;
        c.edgeBonus = (c.edgeBonus || 0) + 3;
        this.characterStats.currentEdge = edge - 1;
        this.currentEdgeInput.value = edge - 1;
        this.saveCharacterStats();
        this.initiatives = sortInitiative(this.initiatives, () => rollDie());
        this.updateInitiativeDisplay();
    }

    updateInitiativeDisplay() {
        this.initiativeList.innerHTML = this.initiatives.length === 0
            ? '<p style="color: var(--text-secondary); text-align: center;">No combatants added</p>' : '';

        this.initiatives.forEach((c, index) => {
            const item = document.createElement('div');
            item.className = 'initiative-item';
            item.innerHTML = `
                <div class="initiative-rank">#${index + 1}</div>
                <div class="initiative-name">${c.name}</div>
                <div class="initiative-score">${c.score}
                    <span class="initiative-roll-details">(${c.reaction}+${c.intuition}+${c.dice?.join('+') || c.roll}${c.edgeBonus ? `+${c.edgeBonus}E` : ''})</span>
                </div>`;
            const edgeBtn = document.createElement('button');
            edgeBtn.className = 'btn-edge btn-small initiative-edge-btn';
            edgeBtn.textContent = '+3 (1E)';
            edgeBtn.addEventListener('click', () => this.addInitiativeEdgeBonus(c.id));
            const delBtn = document.createElement('button');
            delBtn.className = 'initiative-delete-btn';
            delBtn.textContent = '×';
            delBtn.addEventListener('click', () => { this.initiatives = this.initiatives.filter(x => x.id !== c.id); this.updateInitiativeDisplay(); });
            item.appendChild(edgeBtn);
            item.appendChild(delBtn);
            this.initiativeList.appendChild(item);
        });
    }

    clearInitiatives() {
        if (this.initiatives.length && confirm('Clear all combatants?')) {
            this.initiatives = [];
            this.updateInitiativeDisplay();
        }
    }

    addCustomSkill() {
        const name = prompt('Skill name:');
        if (!name?.trim()) return;
        const val = parseInt(prompt(`Rating (${MIN_SKILL}-${MAX_SKILL}):`));
        if (isNaN(val) || val < MIN_SKILL || val > MAX_SKILL) return;
        this.characterStats.customSkills[name.trim().toLowerCase()] = val;
        this.saveCharacterStats();
        this.updateCustomSkillsDisplay();
        this.updateCalculatedPool();
    }

    updateCustomSkillsDisplay() {
        this.customSkillsList.innerHTML = '';
        const skills = Object.keys(this.characterStats.customSkills);
        this.poolCustomSkill.innerHTML = '<option value="">None</option>';
        if (skills.length === 0) {
            this.customSkillsList.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9em;">No custom skills</p>';
            return;
        }
        skills.forEach(name => {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = `${name} (${this.characterStats.customSkills[name]})`;
            this.poolCustomSkill.appendChild(opt);

            const item = document.createElement('div');
            item.className = 'custom-skill-item';
            item.innerHTML = `<span>${name}: ${this.characterStats.customSkills[name]}</span>`;
            const del = document.createElement('button');
            del.textContent = '×';
            del.className = 'delete-skill-btn';
            del.addEventListener('click', () => {
                delete this.characterStats.customSkills[name];
                this.saveCharacterStats();
                this.updateCustomSkillsDisplay();
                this.updateCalculatedPool();
            });
            item.appendChild(del);
            this.customSkillsList.appendChild(item);
        });
    }

    saveCurrentAsPreset() {
        const name = prompt('Preset name:');
        if (!name?.trim()) return;
        this.rollPresets[Date.now()] = {
            name: name.trim().substring(0, 50),
            label: this.rollLabelInput.value,
            dicePool: parseInt(this.dicePoolInput.value) || MIN_DICE_POOL,
            useCalculatedPool: this.useCalculatedPool.checked,
            threshold: this.enableThreshold.checked ? parseInt(this.thresholdValue.value) : null,
            poolConfig: { ...this.characterStats.poolConfig }
        };
        this.savePresets();
        this.updatePresetsDisplay();
    }

    loadPreset(id) {
        const p = this.rollPresets[id];
        if (!p) return;
        this.rollLabelInput.value = p.label || '';
        this.dicePoolInput.value = p.dicePool;
        this.useCalculatedPool.checked = p.useCalculatedPool;
        if (p.poolConfig) {
            Object.assign(this.characterStats.poolConfig, p.poolConfig);
            this.poolSkillKey.value = p.poolConfig.skillKey || '';
            this.poolSkillRating.value = p.poolConfig.skillRating ?? 0;
            this.poolSpecialization.checked = !!p.poolConfig.specialization;
            this.poolExpertise.checked = !!p.poolConfig.expertise;
            this.poolCustomSkillName.value = p.poolConfig.customSkillName || '';
            this.poolModifier.value = p.poolConfig.modifier ?? 0;
        }
        if (p.threshold) {
            this.enableThreshold.checked = true;
            this.thresholdValue.disabled = false;
            this.thresholdValue.value = p.threshold;
        }
        this.updateCalculatedPool();
    }

    deletePreset(id) {
        if (confirm(`Delete "${this.rollPresets[id]?.name}"?`)) {
            delete this.rollPresets[id];
            this.savePresets();
            this.updatePresetsDisplay();
        }
    }

    updatePresetsDisplay() {
        this.presetsList.innerHTML = '';
        this.quickPresetSelect.innerHTML = '<option value="">-- Select Preset --</option>';
        const ids = Object.keys(this.rollPresets);
        if (!ids.length) {
            this.presetsList.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9em;">No presets saved</p>';
            return;
        }
        ids.forEach(id => {
            const p = this.rollPresets[id];
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = p.name;
            this.quickPresetSelect.appendChild(opt);

            const item = document.createElement('div');
            item.className = 'preset-item';
            item.innerHTML = `<div class="preset-info"><div class="preset-name">${p.name}</div><div class="preset-details">Pool: ${p.dicePool}${p.label ? ` — ${p.label}` : ''}</div></div>`;
            item.querySelector('.preset-info').addEventListener('click', () => { this.loadPreset(id); this.presetsModal.style.display = 'none'; });
            const del = document.createElement('button');
            del.className = 'preset-delete-btn';
            del.textContent = '×';
            del.addEventListener('click', e => { e.stopPropagation(); this.deletePreset(id); });
            item.appendChild(del);
            this.presetsList.appendChild(item);
        });
    }

    exportCharacter() {
        const data = {
            attributes: this.characterStats.attributes,
            skillRatings: this.characterStats.skillRatings,
            customSkills: this.characterStats.customSkills,
            baseEdge: this.characterStats.baseEdge,
            currentEdge: this.characterStats.currentEdge,
            stunDamage: this.characterStats.stunDamage,
            physicalDamage: this.characterStats.physicalDamage,
            poolConfig: this.characterStats.poolConfig,
            version: CHARACTER_EXPORT_VERSION,
            exportDate: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `shadowrun-character-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    importCharacter(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => {
            try {
                const data = JSON.parse(e.target.result);
                if (!confirm('Replace current character?')) return;
                if (data.attributes) this.characterStats.attributes = { ...DEFAULT_ATTRIBUTES, ...data.attributes };
                if (data.skillRatings) this.characterStats.skillRatings = data.skillRatings;
                if (data.customSkills) this.characterStats.customSkills = data.customSkills;
                if (data.poolConfig) this.characterStats.poolConfig = { ...this.characterStats.poolConfig, ...data.poolConfig };
                ['baseEdge', 'currentEdge', 'stunDamage', 'physicalDamage'].forEach(k => {
                    if (data[k] !== undefined) this.characterStats[k] = data[k];
                });
                this.applyCharacterToUI();
                this.saveCharacterStats();
                this.updateCalculatedPool();
                this.updateConditionMonitors();
                alert('Character imported.');
            } catch (err) {
                alert('Import failed: ' + err.message);
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    }

    playRollSound(diceCount = 6, short = false, glitchType = null) {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        resumeAudioContext(this.audioContext);
        playShadowrunRollSound(this.audioContext, { diceCount, short, glitchType });
    }
}

document.addEventListener('DOMContentLoaded', () => new ShadowrunDiceRoller());
