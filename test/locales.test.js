const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { createTranslator, listLocales } = require('../src/locales');

const ROOT = path.resolve(__dirname, '..');
const LOCALES_DIR = path.join(ROOT, 'locales');

function readLocale(code) {
    return JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, `${code}.json`), 'utf-8'));
}

function collectSourceFiles() {
    const files = [path.join(ROOT, 'index.js')];
    for (const name of fs.readdirSync(path.join(ROOT, 'src'))) {
        if (name.endsWith('.js')) files.push(path.join(ROOT, 'src', name));
    }
    return files;
}

function usedKeys() {
    const keys = new Set();
    for (const file of collectSourceFiles()) {
        const source = fs.readFileSync(file, 'utf-8');
        for (const match of source.matchAll(/\bt\(\s*'([^']+)'/g)) {
            keys.add(match[1]);
        }
    }
    return keys;
}

test('all shipped locales expose exactly the same keys', () => {
    const codes = listLocales(LOCALES_DIR);
    assert.ok(codes.includes('ru'));
    assert.ok(codes.includes('en'));

    const reference = Object.keys(readLocale('ru')).sort();
    for (const code of codes) {
        assert.deepStrictEqual(Object.keys(readLocale(code)).sort(), reference, `locale ${code}`);
    }
});

test('every localized string referenced in the code exists in every locale', () => {
    const codes = listLocales(LOCALES_DIR);
    const referenced = usedKeys();
    assert.ok(referenced.size > 0);

    for (const code of codes) {
        const dict = readLocale(code);
        for (const key of referenced) {
            assert.ok(Object.prototype.hasOwnProperty.call(dict, key), `locale ${code} is missing "${key}"`);
        }
    }
});

test('locales contain no unused keys', () => {
    const referenced = usedKeys();
    for (const code of listLocales(LOCALES_DIR)) {
        const dict = readLocale(code);
        for (const key of Object.keys(dict)) {
            assert.ok(referenced.has(key), `locale ${code} has unused key "${key}"`);
        }
    }
});

test('translation replaces every placeholder occurrence and falls back to the key', () => {
    const t = createTranslator({ greeting: 'Hi {name}, bye {name}! {count}' });
    assert.strictEqual(t('greeting', { name: 'Alex', count: 3 }), 'Hi Alex, bye Alex! 3');
    assert.strictEqual(t('missing-key'), 'missing-key');
    assert.strictEqual(t('greeting'), 'Hi {name}, bye {name}! {count}');
});
