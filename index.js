const { Client, Authenticator } = require('minecraft-launcher-core');
const readline = require('readline');
const path = require('path');
const fs = require('fs'); 

const launcher = new Client();

const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
const logFilePath = path.join(logsDir, `log-${timestamp}.txt`);


const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

function writeLog(tag, message) {
    const time = new Date().toLocaleTimeString();
    logStream.write(`[${time}] [${tag}] ${String(message).trim()}\n`);
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const askQuestion = (query) => new Promise((resolve) => rl.question(query, resolve));

async function startLauncher() {
    console.log(`
    █████╗ ██╗  ██╗██╗
   ██╔══██╗██║ ██╔╝██║
   ███████║█████╔╝ ██║
   ██╔══██║██╔═██╗ ██║
   ██║  ██║██║  ██╗██║
   ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
   === Minecraft Launcher ===
    `);


    const usernameInput = await askQuestion('Введите никнейм (по умолчанию Player): ');
    const username = usernameInput.trim() || 'Player';

    const versionInput = await askQuestion('Введите версию (по умолчанию 1.20.4): ');
    const version = versionInput.trim() || '1.20.4';

    rl.close();

    console.log(`\nПодготовка к запуску Minecraft ${version} для игрока ${username}...`);
    console.log(`Логи записываются в: ${logFilePath}\n`);

    writeLog('INFO', `Запуск версии ${version} для игрока ${username}`);

    const opts = {
        authorization: Authenticator.getAuth(username),
        root: path.join(process.cwd(), 'minecraft'),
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
        process.stdout.write(`\rСкачивание [${e.type}]: ${e.task} из ${e.total}   `);
    });

    launcher.on('debug', (e) => {
        writeLog('DEBUG', e);
    });

    launcher.on('data', (e) => {
        writeLog('GAME', e);
        process.stdout.write(`\n[GAME] ${e}`);
    });

    launcher.on('close', (code) => {
        writeLog('CLOSE', `Игра закрыта с кодом: ${code}`);
        console.log(`\nИгра закрыта с кодом: ${code}`);
        logStream.end(); 
    });

    launcher.launch(opts);
}

startLauncher();
