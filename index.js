const { Client, Authenticator } = require('minecraft-launcher-core');
const term = require('terminal-kit').terminal;
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');


const CONFIG = {
    defaultVersion: '1.20.4',
    defaultUsername: 'Player',
    memory: {
        min: '2G',
        max: '4G'
    },
    paths: {
        root: path.join(process.cwd(), 'minecraft'),
        versions: path.join(process.cwd(), 'minecraft', 'versions'),
        runtime: path.join(process.cwd(), 'runtime'),
        logs: path.join(process.cwd(), 'logs'),
        locales: path.join(process.cwd(), 'locales')
    }
};


if (!fs.existsSync(CONFIG.paths.logs)) {
    fs.mkdirSync(CONFIG.paths.logs, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
const logFilePath = path.join(CONFIG.paths.logs, `log-${timestamp}.txt`);
const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

function writeLog(tag, message) {
    const time = new Date().toLocaleTimeString();
    logStream.write(`[${time}] [${tag}] ${String(message).trim()}\n`);
}


function loadLocale(langCode) {
    const filePath = path.join(CONFIG.paths.locales, `${langCode}.json`);
    const dict = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    return (key, vars = {}) => {
        let text = dict[key] || key;
        for (const [k, v] of Object.entries(vars)) {
            text = text.replace(`{${k}}`, v);
        }
        return text;
    };
}

function renderHeader() {
    term.clear();
    term.cyan(`
     █████╗ ██╗  ██╗██╗
    ██╔══██╗██║ ██╔╝██║
    ███████║█████╔╝ ██║
    ██╔══██║██╔═██╗ ██║
    ██║  ██║██║  ██╗██║
    ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
    `);
    term.green('=== Minecraft Launcher ===\n\n');
}

function renderProgressBar(label, current, total) {
    const width = 25;
    const percent = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const filled = Math.round((width * percent) / 100);
    const bar = '█'.repeat(filled) + '░'.repeat(width - filled);

    process.stdout.write(`\r${label} [${bar}] ${percent}%   `);
}

const selectMenu = (items) => new Promise((resolve) => {
    term.singleColumnMenu(items, {
        style: term.white,
        selectedStyle: term.black.bgCyan
    }, (err, res) => resolve(res));
});

const askInput = (promptText) => new Promise((resolve) => {
    term.cyan(promptText);
    term.inputField({ cancelable: true }, (err, input) => {
        term('\n');
        resolve(input === undefined ? null : input);
    });
});


function getInstalledVersions() {
    if (!fs.existsSync(CONFIG.paths.versions)) return [];

    return fs.readdirSync(CONFIG.paths.versions, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);
}

function getRequiredJavaVersion(mcVersion) {
    const parts = mcVersion.split('.').map(Number);
    const major = parts[0] || 1;
    const minor = parts[1] || 0;
    const patch = parts[2] || 0;

    if (major >= 26) return 21;
    if (minor < 17) return 8;
    if (minor === 20 && patch >= 5) return 21;
    if (minor >= 21) return 21;
    return 17;
}

function findJavaExecutable(dir) {
    if (!fs.existsSync(dir)) return null;

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            const found = findJavaExecutable(fullPath);
            if (found) return found;
        } else if (entry.name.toLowerCase() === 'javaw.exe') {
            return fullPath;
        }
    }
    return null;
}

async function ensureJava(javaVer, t) {
    const javaBaseDir = path.join(CONFIG.paths.runtime, `java-${javaVer}`);

    console.log(t('checkingJava', { ver: javaVer }));
    const existingJava = findJavaExecutable(javaBaseDir);
    if (existingJava) {
        console.log(t('javaReady', { ver: javaVer }));
        return existingJava;
    }

    console.log(t('downloadingJava', { ver: javaVer }));
    writeLog('INFO', `Downloading Java ${javaVer} from Adoptium API...`);

    const downloadUrl = [
        'https://' + 'api.adoptium.net',
        'v3',
        'binary',
        'latest',
        javaVer,
        'ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk'
    ].join('/');

    const response = await fetch(downloadUrl);
    if (!response.ok) {
        throw new Error(`Failed to download Java ${javaVer}: HTTP ${response.status}`);
    }

    const zipPath = path.join(process.cwd(), `temp-java-${javaVer}.zip`);
    const totalBytes = Number(response.headers.get('content-length')) || 0;
    let downloadedBytes = 0;

    renderProgressBar(`Java ${javaVer}`, 0, totalBytes || 1);

    const reader = response.body.getReader();
    const fileStream = fs.createWriteStream(zipPath);

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        downloadedBytes += value.length;
        fileStream.write(value);

        if (totalBytes > 0) {
            renderProgressBar(`Java ${javaVer}`, downloadedBytes, totalBytes);
        } else {
            const mb = (downloadedBytes / 1024 / 1024).toFixed(1);
            process.stdout.write(`\rJava ${javaVer}: ${mb} MB...   `);
        }
    }

    await new Promise((resolve) => fileStream.end(resolve));
    process.stdout.write('\n');

    console.log(t('extractingJava'));
    fs.mkdirSync(javaBaseDir, { recursive: true });

    const zip = new AdmZip(zipPath);
    zip.extractAllTo(javaBaseDir, true);
    fs.unlinkSync(zipPath);

    console.log(t('javaReady', { ver: javaVer }));
    writeLog('INFO', `Java ${javaVer} installed to ${javaBaseDir}`);

    return findJavaExecutable(javaBaseDir);
}

async function launchMinecraft({ langCode, username, version, t }) {
    const requiredJavaVer = getRequiredJavaVersion(version);
    let customJavaPath;

    try {
        customJavaPath = await ensureJava(requiredJavaVer, t);
    } catch (err) {
        console.error(`\n[ERROR] ${err.message}`);
        writeLog('ERROR', err.message);
        logStream.end();
        return;
    }

    console.log(t('preparing', { ver: version, user: username }));
    console.log(t('logsPath', { path: logFilePath }));
    writeLog('INFO', `Language: ${langCode.toUpperCase()} | Version: ${version} | Java: ${requiredJavaVer} | Player: ${username}`);

    const launcher = new Client();
    const opts = {
        authorization: Authenticator.getAuth(username),
        root: CONFIG.paths.root,
        javaPath: customJavaPath,
        version: {
            number: version,
            type: 'release'
        },
        memory: CONFIG.memory
    };

    launcher.on('progress', (e) => {
        renderProgressBar(`${t('downloading')} [${e.type}]`, e.task, e.total);
    });

    launcher.on('debug', (e) => {
        writeLog('DEBUG', e);
    });

    launcher.on('data', (e) => {
        writeLog('GAME', e);
        process.stdout.write(`\n[GAME] ${e}`);
    });

    launcher.on('close', (code) => {
        writeLog('CLOSE', `Game closed with code: ${code}`);
        console.log(t('closed', { code }));
        logStream.end();
        process.exit(0);
    });

    launcher.launch(opts);
}

async function main() {
    term.on('key', (name) => {
        if (name === 'CTRL_C') {
            term.grabInput(false);
            process.exit();
        }
    });

    const state = {
        step: 1,
        langCode: 'ru',
        t: loadLocale('ru'),
        username: CONFIG.defaultUsername,
        version: CONFIG.defaultVersion
    };

    while (state.step <= 4) {
        renderHeader();

        if (state.step === 1) {
            term.bold('Select language / Выберите язык:\n');
            const langChoice = await selectMenu(['Русский (RU)', 'English (EN)']);
            state.langCode = langChoice.selectedIndex === 1 ? 'en' : 'ru';
            state.t = loadLocale(state.langCode);
            state.step = 2;
        }
        else if (state.step === 2) {
            const usernameInput = await askInput(state.t('askUsername'));
            if (usernameInput === null) {
                state.step = 1;
                continue;
            }
            state.username = usernameInput.trim() || CONFIG.defaultUsername;
            state.step = 3;
        }
        else if (state.step === 3) {
            const installedVersions = getInstalledVersions();
            term.bold(`${state.t('selectVersion')}\n`);

            const menuItems = [
                ...installedVersions,
                state.t('customVersionOption'),
                state.t('back')
            ];
            const versionChoice = await selectMenu(menuItems);

            if (versionChoice.selectedIndex === menuItems.length - 1) {
                state.step = 2;
                continue;
            }
            if (versionChoice.selectedIndex === menuItems.length - 2) {
                state.step = 4;
                continue;
            }

            state.version = versionChoice.selectedText;
            break;
        }
        else if (state.step === 4) {const customInput = await askInput(state.t('askVersion'));
        if (customInput === null) {
        state.step = 3;
        continue;
              }
        state.version = customInput.trim() || CONFIG.defaultVersion;
        break;
        }
       }
        term.grabInput(false);
        await launchMinecraft(state);
        }
main();
