const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const { startGame, buildOptions } = require('../src/launch');

const log = { write() {} };

function fakeClient(launchImpl) {
    return class FakeClient extends EventEmitter {
        launch(options) {
            this.options = options;
            return launchImpl.call(this, options);
        }
    };
}

const baseContext = {
    version: '1.20.4',
    username: 'Steve',
    root: 'C:\\game',
    javaPath: 'C:\\java\\javaw.exe',
    memory: { min: '2G', max: '4G' },
    log
};

test('buildOptions passes the offline profile and memory settings through', () => {
    const options = buildOptions(baseContext);
    assert.strictEqual(options.root, 'C:\\game');
    assert.strictEqual(options.javaPath, 'C:\\java\\javaw.exe');
    assert.deepStrictEqual(options.memory, { min: '2G', max: '4G' });
    assert.deepStrictEqual(options.version, { number: '1.20.4', type: 'release' });
});

test('startGame resolves with the game exit code', async () => {
    const Client = fakeClient(function () {
        setTimeout(() => this.emit('close', 7), 5);
        return Promise.resolve({ pid: 1234 });
    });

    const result = await startGame({ ...baseContext, ClientClass: Client });
    assert.deepStrictEqual(result, { started: true, code: 7 });
});

test('startGame reports a failed start when launch() returns null after close()', async () => {
    const Client = fakeClient(function () {
        this.emit('close', 1);
        return Promise.resolve(null);
    });

    const result = await startGame({ ...baseContext, ClientClass: Client });
    assert.strictEqual(result.started, false);
    assert.strictEqual(result.code, 1);
});

test('startGame does not hang forever when launch() returns null silently', async () => {
    const Client = fakeClient(() => Promise.resolve(null));

    const startedAt = Date.now();
    const result = await startGame({ ...baseContext, ClientClass: Client, closeGraceMs: 30 });

    assert.strictEqual(result.started, false);
    assert.strictEqual(result.code, 1);
    assert.ok(Date.now() - startedAt >= 20, 'should wait for the close grace period');
});

test('startGame reports an exception thrown by launch()', async () => {
    const Client = fakeClient(() => {
        throw new Error('boom');
    });

    const result = await startGame({ ...baseContext, ClientClass: Client });
    assert.strictEqual(result.started, false);
    assert.strictEqual(result.code, 1);
    assert.match(result.reason, /boom/);
});

test('startGame forwards progress, debug and game output to callbacks', async () => {
    const progress = [];
    const data = [];
    const written = [];
    const Client = fakeClient(function () {
        this.emit('progress', { type: 'assets', task: 1, total: 2 });
        this.emit('debug', 'debug line');
        this.emit('data', 'game line');
        setTimeout(() => this.emit('close', 0), 5);
        return Promise.resolve({ pid: 1 });
    });

    const result = await startGame({
        ...baseContext,
        log: { write: (tag, message) => written.push([tag, message]) },
        ClientClass: Client,
        onProgress: (event) => progress.push(event),
        onData: (chunk) => data.push(chunk)
    });

    assert.deepStrictEqual(result, { started: true, code: 0 });
    assert.strictEqual(progress.length, 1);
    assert.deepStrictEqual(data, ['game line']);
    assert.ok(written.some(([tag]) => tag === 'DEBUG'));
    assert.ok(written.some(([tag]) => tag === 'GAME'));
});
