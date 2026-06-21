export const STORAGE_KEYS = {
    settings: 'shadowrunDiceSettings',
    history: 'shadowrunDiceHistory',
    character: 'shadowrunCharacterStats',
    presets: 'shadowrunRollPresets',
    statistics: 'shadowrunStatistics'
};

export function loadJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return { ...fallback, ...JSON.parse(raw) };
    } catch {
        return fallback;
    }
}

export function saveJson(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

export function loadArray(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

export function saveArray(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

export function removeKey(key) {
    localStorage.removeItem(key);
}
