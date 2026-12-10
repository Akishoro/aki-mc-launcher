const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { adoptiumUrl, findJavaExecutable, ensureJava, downloadFile, downloadWithRetries } = require('../src/java');

function tempDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'mc-java-'));
}

const log = { write() {} };
const t = (key) => key;

test('adoptiumUrl builds the expected binary URL', () => {
    assert.strictEqual(
        adoptiumUrl(21),
        'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk'
    );
});

test('findJavaExecutable finds javaw.exe recursively and prefers it over java.exe', () => {
    const dir = tempDir();
    try {
        const bin = path.join(dir, 'jdk-17', 'bin');
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, 'java.exe'), '');
        fs.writeFileSync(path.join(bin, 'javaw.exe'), '');

        assert.strictEqual(findJavaExecutable(dir), path.join(bin, 'javaw.exe'));
        assert.strictEqual(findJavaExecutable(path.join(dir, 'missing')), null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('findJavaExecutable falls back to java.exe when javaw.exe is absent', () => {
    const dir = tempDir();
    try {
        const bin = path.join(dir, 'jre', 'bin');
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, 'java.exe'), '');
        assert.strictEqual(findJavaExecutable(dir), path.join(bin, 'java.exe'));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('ensureJava reuses an already installed runtime without touching the network', async () => {
    const dir = tempDir();
    const originalFetch = global.fetch;
    global.fetch = () => {
        throw new Error('network must not be used');
    };
    try {
        const bin = path.join(dir, 'java-17', 'jdk-17', 'bin');
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, 'javaw.exe'), '');

        const javaPath = await ensureJava(17, { runtimeDir: dir, t, log });
        assert.strictEqual(javaPath, path.join(bin, 'javaw.exe'));
    } finally {
        global.fetch = originalFetch;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('downloadFile streams to disk, reports progress and checks the size', async () => {
    const dir = tempDir();
    const originalFetch = global.fetch;
    const progress = [];
    global.fetch = async () => new Response(Buffer.from('abcdef'), {
        status: 200,
        headers: { 'content-length': '6' }
    });
    try {
        const destination = path.join(dir, 'java.zip');
        const written = await downloadFile('https://example.invalid/java.zip', destination, (done, total) => {
            progress.push([done, total]);
        });

        assert.strictEqual(written, 6);
        assert.strictEqual(fs.readFileSync(destination, 'utf-8'), 'abcdef');
        assert.strictEqual(progress[progress.length - 1][0], 6);
        assert.strictEqual(progress[progress.length - 1][1], 6);
    } finally {
        global.fetch = originalFetch;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('downloadFile rejects a truncated body', async () => {
    const dir = tempDir();
    const originalFetch = global.fetch;
    global.fetch = async () => new Response(Buffer.from('abc'), {
        status: 200,
        headers: { 'content-length': '10' }
    });
    try {
        await assert.rejects(
            downloadFile('https://example.invalid/java.zip', path.join(dir, 'java.zip')),
            /Incomplete download/
        );
    } finally {
        global.fetch = originalFetch;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('downloadWithRetries removes partial files and reports the attempts', async () => {
    const dir = tempDir();
    const originalFetch = global.fetch;
    global.fetch = async () => {
        throw new Error('fetch failed');
    };
    try {
        const destination = path.join(dir, 'java.zip');
        fs.writeFileSync(destination, 'partial');

        await assert.rejects(
            downloadWithRetries(21, destination, {
                log,
                attempts: 2,
                wait: () => Promise.resolve()
            }),
            /Could not download Java 21 after 2 attempts/
        );
        assert.strictEqual(fs.existsSync(destination), false);
    } finally {
        global.fetch = originalFetch;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('ensureJava cleans up and rethrows when the download fails', async () => {
    const dir = tempDir();
    const originalFetch = global.fetch;
    global.fetch = async () => {
        throw new Error('fetch failed');
    };
    try {
        await assert.rejects(
            ensureJava(21, {
                runtimeDir: dir,
                t,
                log,
                downloadOptions: { attempts: 1 }
            }),
            /Could not download Java 21/
        );
        assert.strictEqual(fs.existsSync(path.join(dir, 'temp-java-21.zip')), false);
        assert.strictEqual(fs.existsSync(path.join(dir, 'java-21')), false);
    } finally {
        global.fetch = originalFetch;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
