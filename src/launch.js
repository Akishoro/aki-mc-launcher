const { Client } = require('minecraft-launcher-core');
const path = require('path');
const fs = require('fs');

async function startGame(options) {
    const launcher = new Client();
    const { version, username, root, javaPath, memory, authorization, log, onProgress, onData } = options;

    const customArgs = [];
    const authlibPath = path.join(root, 'authlib-injector.jar');

    if (authorization && authorization.user_type === 'mojang' && authorization.access_token && fs.existsSync(authlibPath)) {
        customArgs.push(`-javaagent:${authlibPath}=ely.by`);
        if (log) log.write('INFO', `Injected authlib-injector: ${authlibPath}`);
    }

    const opts = {
        clientPackage: null,
        authorization: authorization || undefined, 
        root,
        version: {
            number: version,
            type: 'release'
        },
        memory,
        customArgs: customArgs.length > 0 ? customArgs : undefined,
        javaPath: javaPath || undefined,
    };

    return new Promise((resolve) => {
        let started = false;
        let closed = false;

        launcher.on('debug', (e) => {
            if (log) log.write('DEBUG', e);
        });

        launcher.on('data', (e) => {
            if (onData) onData(e);
        });

        launcher.on('progress', (e) => {
            if (onProgress) onProgress({ type: e.type, task: e.task, total: e.total });
        });

        launcher.on('close', (code) => {
            closed = true;
            resolve({ started, code });
        });

        launcher.launch(opts).then(() => {
            started = true;
        }).catch((error) => {
            if (log) log.write('ERROR', `Launch failed: ${error.message}`);
            if (!closed) resolve({ started: false, code: 1 });
        });
    });
}

module.exports = { startGame };