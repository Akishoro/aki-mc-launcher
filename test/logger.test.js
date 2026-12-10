const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createLogger, fileStamp, timeStamp } = require('../src/logger');

function tempDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'mc-logger-'));
}

test('logger does not create a file until something is written', async () => {
    const dir = tempDir();
    try {
        const log = createLogger(dir, { now: () => new Date(2026, 0, 2, 3, 4, 5) });
        assert.deepStrictEqual(fs.readdirSync(dir), []);
        await log.close();
        assert.deepStrictEqual(fs.readdirSync(dir), []);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('logger uses a local timestamp for both file name and lines', async () => {
    const dir = tempDir();
    try {
        const log = createLogger(dir, { now: () => new Date(2026, 0, 2, 3, 4, 5) });
        assert.strictEqual(path.basename(log.path), 'log-2026-01-02_03-04-05.txt');

        log.write('INFO', 'hello');
        await log.close();

        const content = fs.readFileSync(log.path, 'utf-8');
        assert.strictEqual(content, '[03:04:05] [INFO] hello\n');
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('logger appends lines and ignores writes after close', async () => {
    const dir = tempDir();
    try {
        const log = createLogger(dir, { now: () => new Date(2026, 0, 2, 3, 4, 5) });
        log.write('INFO', 'first');
        log.write('DEBUG', '   second   ');
        await log.close();

        log.write('INFO', 'after close');
        await log.close(); // idempotent

        const lines = fs.readFileSync(log.path, 'utf-8').trimEnd().split('\n');
        assert.deepStrictEqual(lines, ['[03:04:05] [INFO] first', '[03:04:05] [DEBUG] second']);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('timestamp helpers format local time', () => {
    const date = new Date(2026, 10, 9, 7, 8, 9);
    assert.strictEqual(fileStamp(date), '2026-11-09_07-08-09');
    assert.strictEqual(timeStamp(date), '07:08:09');
});
