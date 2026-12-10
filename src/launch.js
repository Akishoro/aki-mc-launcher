const { Client, Authenticator } = require('minecraft-launcher-core');

function buildOptions({ version, username, root, javaPath, memory }) {
    return {
        authorization: Authenticator.getAuth(username),
        root,
        javaPath,
        memory: { min: memory.min, max: memory.max },
        version: {
            number: version,
            type: 'release'
        }
    };
}

function withTimeout(promise, ms, fallback) {
    if (!ms || ms <= 0) return promise;
    return Promise.race([
        promise,
        new Promise((resolve) => {
            // Deliberately not unref'd: this timer keeps the process alive long
            // enough to report a failed launch instead of exiting silently.
            setTimeout(() => resolve(fallback), ms);
        })
    ]);
}

/**
 * Starts Minecraft and resolves once the game process exits.
 *
 * minecraft-launcher-core swallows internal errors inside `launch()`: it
 * returns `null` instead of throwing. Without the fallback below the launcher
 * would wait forever after a failed start (bad version, no network, broken
 * Java), so a `null` result is treated as a failed launch.
 */
async function startGame({
    version,
    username,
    root,
    javaPath,
    memory,
    log,
    onProgress,
    onData,
    ClientClass = Client,
    closeGraceMs = 1500
}) {
    const launcher = new ClientClass();

    let closeCode = null;
    let closeFired = false;
    let lastDebugFailure = null;
    let resolveClosed;
    const closed = new Promise((resolve) => {
        resolveClosed = resolve;
    });

    launcher.once('close', (code) => {
        closeFired = true;
        closeCode = Number.isFinite(code) ? code : 1;
        resolveClosed(closeCode);
    });
    launcher.on('progress', (event) => {
        if (onProgress) onProgress(event);
    });
    launcher.on('debug', (event) => {
        log.write('DEBUG', event);
        if (typeof event === 'string' && /Failed to start due to|Couldn't start Minecraft/.test(event)) {
            lastDebugFailure = event;
        }
    });
    launcher.on('data', (event) => {
        log.write('GAME', event);
        if (onData) onData(event);
    });

    let child = null;
    try {
        child = await launcher.launch(buildOptions({ version, username, root, javaPath, memory }));
    } catch (error) {
        log.write('ERROR', `launcher.launch() threw: ${error && error.stack ? error.stack : error}`);
        return { started: false, code: 1, reason: error && error.message ? error.message : String(error) };
    }

    if (!child) {
        // Failed start: either close() was already emitted (Java check failed)
        // or MCLC silently swallowed the error and no event will ever come.
        const code = closeFired ? closeCode : await withTimeout(closed, closeGraceMs, null);
        const failedCode = code === null ? 1 : code;
        const reason = closeFired
            ? 'Minecraft failed to start, see the log for details'
            : (lastDebugFailure || 'Minecraft did not start and the launcher library reported no close event');
        log.write('ERROR', reason);
        return { started: false, code: failedCode, reason };
    }

    const code = await closed;
    return { started: true, code: Number.isFinite(code) ? code : 0 };
}

module.exports = { startGame, buildOptions };
