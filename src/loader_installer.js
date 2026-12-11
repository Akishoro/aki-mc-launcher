const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { CONFIG } = require('./config');

async function downloadFile(url, destPath, onProgress) {
    const res = await fetch(url, { headers: { 'User-Agent': 'aki-mc-launcher' } });
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    
    const total = parseInt(res.headers.get('content-length') || '0', 10);
    let downloaded = 0;
    
    const nodeStream = Readable.fromWeb(res.body);
    nodeStream.on('data', (chunk) => {
        downloaded += chunk.length;
        if (onProgress) onProgress(downloaded, total);
    });

    await pipeline(nodeStream, fs.createWriteStream(destPath));
}

async function installLoader(type, mcVersion, loaderVersion, javaPath, onProgress) {
    const rootDir = path.join(CONFIG.paths.root, 'minecraft');
    const tempDir = path.join(CONFIG.paths.root, 'temp_installers');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    const installerJar = path.join(tempDir, `${type}-installer.jar`);

   
    let downloadUrl;
    if (type === 'fabric') {
       
        const installerMeta = await (await fetch('https://meta.fabricmc.net/v2/versions/installer')).json();
        const latestInstaller = installerMeta[0].url;
        downloadUrl = latestInstaller;
    } else if (type === 'forge') {
      
        if (!loaderVersion || !loaderVersion.includes('-')) {
            throw new Error('Для Forge укажите версию в формате "MC-Forge" (например, 1.20.1-47.2.0)');
        }
        downloadUrl = `https://maven.minecraftforge.net/net/minecraftforge/forge/${loaderVersion}/forge-${loaderVersion}-installer.jar`;
    } else {
        throw new Error('Поддерживаются только Fabric и Forge');
    }

    console.log(`Скачивание установщика ${type}...`);
    await downloadFile(downloadUrl, installerJar, (downloaded, total) => {
        if (onProgress) onProgress(downloaded, total);
    });

 
    console.log(`Установка ${type} для ${mcVersion}...`);
    const javaArgs = ['-jar', installerJar];

    if (type === 'fabric') {
      
        javaArgs.push('client', '-dir', rootDir, '-mcversion', mcVersion);
        if (loaderVersion && loaderVersion !== 'latest') {
            javaArgs.push('-loader', loaderVersion);
        }
    } else if (type === 'forge') {
       
        javaArgs.push('--installClient', rootDir);
       
        javaArgs.push('--silent');
    }

    await new Promise((resolve, reject) => {
        execFile(javaPath || 'java', javaArgs, { cwd: rootDir }, (error, stdout, stderr) => {
            if (error) {
                console.error(`Ошибка установки: ${stderr}`);
                reject(error);
            } else {
                console.log(`Установка завершена: ${stdout}`);
                resolve();
            }
        });
    });

   
    fs.unlinkSync(installerJar);
}

module.exports = { installLoader };