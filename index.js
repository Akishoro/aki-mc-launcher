const { Client, Authenticator } = require('minecraft-launcher-core');
const readline = require('readline');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');

const launcher = new Client();

// 1. Загрузчик локализации из папки locales/
function loadLocale(langCode) {
    const filePath = path.join(process.cwd(), 'locales', `${langCode}.json`);
    const dict = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    // Возвращаем удобную функцию t('ключ', { переменная: значение })
    return (key, vars = {}) => {
        let text = dict[key] || key;
        for (const [k, v] of Object.entries(vars)) {
            text = text.replace(`{${k}}`, v);
        }
        return text;
    };
}

// Настройка логов
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
const logFilePath = path.join(logsDir, `log-${timestamp}.txt`);
const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

function writeLog(tag, message) {
    const time = new Date().toLocaleTimeString();
    logStream.write(`[${time}] [${tag}] ${String(message).trim()}\n`);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const askQuestion = (query) => new Promise((resolve) => rl.question(query, resolve));

// 2. Определяем нужную версию Java
function getRequiredJavaVersion(mcVersion) {
    const parts = mcVersion.split('.').map(Number);
    const major = parts[0] || 1;
    const minor = parts[1] || 0;
    const patch = parts[2] || 0;

    // Новый формат версий (26.1 и новее) -> Java 21
    if (major >= 26) return 21;

    // Старый формат версий (1.x)
    if (minor < 17) return 8;                        // До 1.16.5 -> Java 8
    if (minor === 20 && patch >= 5) return 21;       // 1.20.5 и 1.20.6 -> Java 21
    if (minor >= 21) return 21;                      // 1.21+ -> Java 21
    return 17;                                       // 1.17 - 1.20.4 -> Java 17
}

// 3. Функция поиска или скачивания Java
async function ensureJava(javaVer, t) {
    const javaBaseDir = path.join(process.cwd(), 'runtime', `java-${javaVer}`);

    const findJavaExe = (dir) => {
        if (!fs.existsSync(dir)) return null;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                const found = findJavaExe(fullPath);
                if (found) return found;
            } else if (entry.name.toLowerCase() === 'javaw.exe') {
                return fullPath;
            }
        }
        return null;
    };

    console.log(t('checkingJava', { ver: javaVer }));
    let existingJava = findJavaExe(javaBaseDir);
    if (existingJava) {
        console.log(t('javaReady', { ver: javaVer }));
        return existingJava;
    }

    console.log(t('downloadingJava', { ver: javaVer }));
    writeLog('INFO', `Downloading Java ${javaVer} from Adoptium API...`);

    const downloadUrl = `https://adoptium.net{javaVer}/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk`;


    const response = await fetch(downloadUrl);

    if (!response.ok) {
        throw new Error(`Failed to download Java ${javaVer}: HTTP ${response.status}`);
    }

    const zipPath = path.join(process.cwd(), `temp-java-${javaVer}.zip`);
    const arrayBuffer = await response.arrayBuffer();
    fs.writeFileSync(zipPath, Buffer.from(arrayBuffer));

    console.log(t('extractingJava'));
    fs.mkdirSync(javaBaseDir, { recursive: true });

    const zip = new AdmZip(zipPath);
    zip.extractAllTo(javaBaseDir, true);
    fs.unlinkSync(zipPath);

    console.log(t('javaReady', { ver: javaVer }));
    writeLog('INFO', `Java ${javaVer} installed to ${javaBaseDir}`);

    return findJavaExe(javaBaseDir);
}

async function startLauncher() {
    console.clear();
    console.log(`
     █████╗ ██╗  ██╗██╗
    ██╔══██╗██║ ██╔╝██║
    ███████║█████╔╝ ██║
    ██╔══██║██╔═██╗ ██║
    ██║  ██║██║  ██╗██║
    ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
    === Minecraft Launcher ===
    `);

    const versionsDir = path.join(process.cwd(), 'minecraft', 'versions');
    let installedVersions = [];

    if (fs.existsSync(versionsDir)) {
        installedVersions = fs.readdirSync(versionsDir, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
    }

    if (installedVersions.length > 0) {
        console.log(`Installed / Скачанные версии: ${installedVersions.join(', ')}\n`);
    }

    const langInput = await askQuestion('Select language / Выберите язык [1 - RU / 2 - EN] (default 1): ');
    const langCode = (langInput.trim() === '2' || langInput.trim().toLowerCase() === 'en') ? 'en' : 'ru';
    const t = loadLocale(langCode); // Подгружаем выбранный JSON

    const usernameInput = await askQuestion(t('askUsername'));
    const username = usernameInput.trim() || 'Player';

    const defaultVersion = installedVersions[0] || '1.20.4';
    const versionInput = await askQuestion(t('askVersion', { def: defaultVersion }));
    const version = versionInput.trim() || defaultVersion;

    rl.close();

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

    const opts = {
        authorization: Authenticator.getAuth(username),
        root: path.join(process.cwd(), 'minecraft'),
        javaPath: customJavaPath,
        version: {
            number: version,
            type: 'release'
        },
        memory: {
            max: '4G',
            min: '2G'
        }
    };

    launcher.on('progress', (e) => {
        process.stdout.write(`\r${t('downloading')} [${e.type}]: ${e.task} ${t('of')} ${e.total}   `);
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
    });

    launcher.launch(opts);
}

startLauncher();
