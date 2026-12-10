const fs = require('fs');
const path = require('path');

/**
 * Builds a translate function from a locale dictionary. Missing keys fall back
 * to the key itself, and every occurrence of a `{placeholder}` is replaced.
 */
function createTranslator(dict) {
    return (key, vars = {}) => {
        let text = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key;
        for (const [name, value] of Object.entries(vars)) {
            text = text.split(`{${name}}`).join(String(value));
        }
        return text;
    };
}

function loadLocale(localesDir, langCode) {
    const filePath = path.join(localesDir, `${langCode}.json`);
    const dict = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return createTranslator(dict);
}

function listLocales(localesDir) {
    if (!fs.existsSync(localesDir)) return [];
    return fs.readdirSync(localesDir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => name.slice(0, -'.json'.length));
}

module.exports = { createTranslator, loadLocale, listLocales };
