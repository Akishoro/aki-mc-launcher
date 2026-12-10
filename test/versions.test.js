const test = require('node:test');
const assert = require('node:assert');

const { parseMcVersion, getRequiredJavaVersion, getInstalledVersions } = require('../src/versions');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('parseMcVersion understands release and pre-release strings', () => {
    assert.deepStrictEqual(parseMcVersion('1.20.4'), { major: 1, minor: 20, patch: 4 });
    assert.deepStrictEqual(parseMcVersion('1.21'), { major: 1, minor: 21, patch: 0 });
    assert.deepStrictEqual(parseMcVersion('1.20.5-pre1'), { major: 1, minor: 20, patch: 5 });
    assert.deepStrictEqual(parseMcVersion(' 1.19.4 '), { major: 1, minor: 19, patch: 4 });
    assert.strictEqual(parseMcVersion('snapshot'), null);
    assert.strictEqual(parseMcVersion(''), null);
});

test('getRequiredJavaVersion maps Minecraft versions to Java majors', () => {
    const cases = [
        ['1.7.10', 8],
        ['1.12.2', 8],
        ['1.16.5', 8],
        ['1.17', 17],
        ['1.17.1', 17],
        ['1.18.2', 17],
        ['1.19.4', 17],
        ['1.20', 17],
        ['1.20.4', 17],
        ['1.20.5', 21],
        ['1.20.5-pre1', 21],
        ['1.20.6', 21],
        ['1.21', 21],
        ['1.21.4', 21],
        ['1.21.5', 21],
        ['26.1', 21]
    ];

    for (const [version, expected] of cases) {
        assert.strictEqual(getRequiredJavaVersion(version), expected, `Minecraft ${version}`);
    }
});

test('getRequiredJavaVersion guesses snapshots from their year', () => {
    assert.strictEqual(getRequiredJavaVersion('24w14a'), 21);
    assert.strictEqual(getRequiredJavaVersion('23w31a'), 17);
    assert.strictEqual(getRequiredJavaVersion('13w41b'), 17);
});

test('getRequiredJavaVersion falls back to a modern runtime for unknown strings', () => {
    assert.strictEqual(getRequiredJavaVersion('unknown-build'), 17);
    assert.strictEqual(getRequiredJavaVersion(''), 17);
});

test('getInstalledVersions lists only directories, sorted numerically', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-versions-'));
    try {
        fs.mkdirSync(path.join(dir, '1.20.4'));
        fs.mkdirSync(path.join(dir, '1.9'));
        fs.mkdirSync(path.join(dir, '1.21'));
        fs.writeFileSync(path.join(dir, 'notes.txt'), '');

        assert.deepStrictEqual(getInstalledVersions(dir), ['1.9', '1.20.4', '1.21']);
        assert.deepStrictEqual(getInstalledVersions(path.join(dir, 'missing')), []);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
