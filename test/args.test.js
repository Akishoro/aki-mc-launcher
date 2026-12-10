const test = require('node:test');
const assert = require('node:assert');

const { parseArgs } = require('../src/args');

test('parseArgs defaults to the interactive mode', () => {
    assert.deepStrictEqual(parseArgs([]), { help: false, dryRun: false });
});

test('parseArgs understands every supported flag', () => {
    assert.deepStrictEqual(
        parseArgs(['--version', '1.20.4', '--username', 'Steve', '--lang', 'en', '--dry-run']),
        { help: false, dryRun: true, version: '1.20.4', username: 'Steve', lang: 'en' }
    );

    assert.deepStrictEqual(parseArgs(['-v', '1.21', '-u', 'Alex']), {
        help: false,
        dryRun: false,
        version: '1.21',
        username: 'Alex'
    });
});

test('parseArgs accepts help flags', () => {
    assert.strictEqual(parseArgs(['--help']).help, true);
    assert.strictEqual(parseArgs(['-h']).help, true);
});

test('parseArgs rejects unknown options and missing values', () => {
    assert.throws(() => parseArgs(['--bogus']), /Unknown option/);
    assert.throws(() => parseArgs(['--version']), /requires a value/);
    assert.throws(() => parseArgs(['--username', '--lang', 'en']), /requires a value/);
    assert.throws(() => parseArgs(['--lang']), /requires a value/);
});
