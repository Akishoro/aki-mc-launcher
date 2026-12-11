const path = require('path');

const { CONFIG } = require('./src/config');
const { createLogger } = require('./src/logger');
const { loadLocale, listLocales } = require('./src/locales');
const { getRequiredJavaVersion, getInstalledVersions } = require('./src/versions');
const { ensureJava, findJavaExecutable } = require('./src/java');
const { startGame } = require('./src/launch');
const { parseArgs, HELP } = require('./src/args');
const { term, renderHeader, renderProgressBar, selectMenu, askInput } = require('./src/tui');

const { loadSettings } = require('./src/settings');
const { runSettingsMenu } = require('./src/settings_menu');
const { runModrinthMenu } = require('./src/modrinth_menu');
const { runAuthMenu } = require('./src/auth_menu');
const { runLoaderMenu } = require('./src/loader_menu'); 

function validateLang(langCode) {
    const available = listLocales(CONFIG.paths.locales);
    if (!available.includes(langCode)) {
        throw new Error(`Unknown language "${langCode}". Available: ${available.join(', ')}`);
    }
}

async function runInteractive() {
    const state = {
        step: 1,
        langCode: CONFIG.defaultLang,
        t: loadLocale(CONFIG.paths.locales, CONFIG.defaultLang),
        username: CONFIG.defaultUsername,
        version: CONFIG.defaultVersion,
        auth: null 
    };

    for (;;) {
        if (state.step === 1) {
          
            renderHeader();
            term.bold('Select language / Выберите язык:\n');
            const choice = await selectMenu(['Русский (RU)', 'English (EN)']);
            if (!choice) return null;
            state.langCode = choice.selectedIndex === 1 ? 'en' : 'ru';
            state.t = loadLocale(CONFIG.paths.locales, state.langCode);
            state.step = 2;
        } else if (state.step === 2) {
           
            renderHeader();
            const input = await askInput(state.t('askUsername'));
            if (input === null) {
                state.step = 1;
                continue;
            }
            state.username = input.trim() || CONFIG.defaultUsername;
            state.step = 3;
        } else if (state.step === 3) {
           
            renderHeader();
            term.bold(`${state.t('mainMenu') || 'Main Menu'}\n\n`);

            const authLabel = state.auth 
                ? `[${state.auth.name}]` 
                : `[${state.t('notLoggedIn') || 'Guest'}]`;

           
            const menuItems = [
                state.t('menuLaunch') || 'Launch Game',             
                state.t('menuSettings') || 'Launcher Settings',    
                'Modrinth',                                         
                state.t('menuInstallLoader') || 'Установить модлоадер', 
                `${state.t('menuAccount') || 'Account'} ${authLabel} (alpha)`, 
                state.t('menuExit') || 'Exit'                     
            ];

            const choice = await selectMenu(menuItems);
            if (!choice) {
                state.step = 2; 
                continue;
            }
            
           
            if (choice.selectedIndex === 0) {
                state.step = 4; 
            } else if (choice.selectedIndex === 1) {
                await runSettingsMenu(state.t); 
            } else if (choice.selectedIndex === 2) {
                await runModrinthMenu(state.t, state.version, null); 
            } else if (choice.selectedIndex === 3) {
                await runLoaderMenu(state.t); 
            } else if (choice.selectedIndex === 4) {
              
                const newAuth = await runAuthMenu(state.t, state.auth);
                if (newAuth !== state.auth) {
                    state.auth = newAuth;
                    if (newAuth) state.username = newAuth.name;
                }
            } else if (choice.selectedIndex === 5) {
                return null;
            }
        } else if (state.step === 4) {
           
            renderHeader();
            const installed = getInstalledVersions(CONFIG.paths.versions);
            term.bold(`${state.t('selectVersion')}\n`);

            const items = [
                ...installed,
                state.t('customVersionOption'),
                state.t('back')
            ];
            const choice = await selectMenu(items);
            if (!choice) {
                state.step = 3;
                continue;
            }
            if (choice.selectedIndex === items.length - 1) {
                state.step = 3;
                continue;
            }
            if (choice.selectedIndex === items.length - 2) {
                state.step = 5;
                continue;
            }
            state.version = installed[choice.selectedIndex] || choice.selectedText;
            return state;
        } else if (state.step === 5) {
           
            renderHeader();
            const input = await askInput(state.t('askVersion'));
            if (input === null) {
                state.step = 4;
                continue;
            }
            state.version = input.trim() || CONFIG.defaultVersion;
            return state;
        }
    }
}

async function runSession({ version, username, langCode, t, log, dryRun, settings, auth }) {
    const memory = (settings && settings.memory) ? settings.memory : CONFIG.memory;
    const javaVer = getRequiredJavaVersion(version);

    console.log(t('preparing', { ver: version, user: username }));
    console.log(t('logsPath', { path: log.path }));

    if (dryRun) {
        const installedJava = findJavaExecutable(path.join(CONFIG.paths.runtime, `java-${javaVer}`));
        console.log(t('dryRun', {
            java: installedJava || t('javaPending', { ver: javaVer }),
            ver: version,
            dir: CONFIG.paths.root,
            min: memory.min,
            max: memory.max
        }));
        log.write('INFO', `Dry run: version=${version} java=${javaVer} javaPath=${installedJava || 'not installed'} mem=${memory.min}/${memory.max}`);
        return 0;
    }

    log.write('INFO', `Language: ${langCode.toUpperCase()} | Version: ${version} | Java: ${javaVer} | Player: ${username} | Memory: ${memory.min}/${memory.max}`);

    let javaPath;
    try {
        javaPath = await ensureJava(javaVer, {
            runtimeDir: CONFIG.paths.runtime,
            t,
            log,
            onProgress: (downloaded, total) => {
                if (total > 0) {
                    renderProgressBar(`Java ${javaVer}`, downloaded, total);
                } else {
                    process.stdout.write(`\rJava ${javaVer}: ${(downloaded / (1024 * 1024)).toFixed(1)} MB   `);
                }
            }
        });
    } catch (error) {
        process.stdout.write('\n');
        console.error(`\n[ERROR] ${error.message}`);
        log.write('ERROR', error.message);
        return 1;
    }
    process.stdout.write('\n');

    const result = await startGame({
        version,
        username,
        root: CONFIG.paths.root,
        javaPath,
        memory: memory,
        authorization: auth ? auth.mclcAuth : undefined,
        log,
        onProgress: (event) => renderProgressBar(`${t('downloading')} [${event.type}]`, event.task, event.total),
        onData: (chunk) => process.stdout.write(`\n[GAME] ${chunk}`)
    });

    if (!result.started) {
        process.stdout.write('\n');
        console.error(`\n[ERROR] ${t('launchFailed', { path: log.path })}`);
        return result.code;
    }

    process.stdout.write('\n');
    console.log(t('closed', { code: result.code }));
    log.write('INFO', `Game closed with exit code ${result.code}`);
    return result.code;
}

async function main() {
    let args;
    try {
        args = parseArgs(process.argv.slice(2));
    } catch (error) {
        console.error(`[ERROR] ${error.message}\n`);
        console.log(HELP);
        return 1;
    }

    if (args.help) {
        console.log(HELP);
        return 0;
    }

    const log = createLogger(CONFIG.paths.logs);
    const settings = loadSettings();
    let shuttingDown = false;

    async function shutdown(code) {
        if (shuttingDown) return;
        shuttingDown = true;
        try { term.grabInput(false); } catch {}
        try { term('\n'); } catch {}
        await log.close();
        process.exit(Number.isFinite(code) ? code : 0);
    }

    term.on('key', (name) => {
        if (name === 'CTRL_C') {
            log.write('INFO', 'Interrupted by user (Ctrl+C)');
            shutdown(130);
        }
    });
    process.on('SIGINT', () => shutdown(130));
    process.on('uncaughtException', (error) => {
        log.write('FATAL', error && error.stack ? error.stack : String(error));
        console.error(`\n[FATAL] ${error && error.message ? error.message : error}`);
        shutdown(1);
    });
    process.on('unhandledRejection', (reason) => {
        log.write('FATAL', `Unhandled rejection: ${reason && reason.stack ? reason.stack : String(reason)}`);
        console.error(`\n[FATAL] ${reason && reason.message ? reason.message : reason}`);
        shutdown(1);
    });

    try {
        const langCode = args.lang || CONFIG.defaultLang;
        validateLang(langCode);

        const session = args.version
            ? { 
                version: args.version, 
                username: args.username || CONFIG.defaultUsername, 
                langCode, 
                t: loadLocale(CONFIG.paths.locales, langCode),
                auth: null 
              }
            : await runInteractive();

        if (!session) return await shutdown(0);

        try { term.grabInput(false); } catch {}

        const code = await runSession({ ...session, log, dryRun: args.dryRun, settings, auth: session.auth });
        return await shutdown(code);
    } catch (error) {
        log.write('FATAL', error && error.stack ? error.stack : String(error));
        console.error(`\n[FATAL] ${error && error.message ? error.message : error}`);
        return await shutdown(1);
    }
}

main().then((code) => {
    if (Number.isFinite(code)) process.exitCode = code;
}).catch((error) => {
    console.error(`[FATAL] ${error && error.message ? error.message : error}`);
    process.exitCode = 1;
});