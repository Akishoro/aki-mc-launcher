const fs = require('fs');
const path = require('path');
const { CONFIG } = require('./config');

const SETTINGS_PATH = path.join(CONFIG.paths.root, 'settings.json');

const DEFAULT_SETTINGS = {
    memory: { ...CONFIG.memory }
};

function loadSettings() {
    try {
        if (fs.existsSync(SETTINGS_PATH)) {
            const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
            return {
                ...DEFAULT_SETTINGS,
                ...raw,
                memory: { ...DEFAULT_SETTINGS.memory, ...(raw.memory || {}) }
            };
        }
    } catch {
       
    }
    return { ...DEFAULT_SETTINGS, memory: { ...DEFAULT_SETTINGS.memory } };
}

function saveSettings(settings) {
    try {
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Failed to save settings:', error.message);
        return false;
    }
}

module.exports = { loadSettings, saveSettings, DEFAULT_SETTINGS, SETTINGS_PATH };