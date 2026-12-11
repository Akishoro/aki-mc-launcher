const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const AdmZip = require('adm-zip'); // Встроен в ваш package.json
const { term, renderHeader, renderProgressBar, selectMenu, askInput } = require('./tui');
const { searchProjects, getProjectVersions } = require('./modrinth');
const { CONFIG } = require('./config');

const USER_AGENT = 'aki-mc-launcher/1.1.0';

async function downloadFile(url, destPath, onProgress) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    if (!res.body) throw new Error('Empty response body');

    const total = parseInt(res.headers.get('content-length') || '0', 10);
    const fileStream = fs.createWriteStream(destPath);
    let downloaded = 0;
    const nodeStream = Readable.fromWeb(res.body);

    return new Promise((resolve, reject) => {
        nodeStream.on('data', (chunk) => {
            downloaded += chunk.length;
            if (onProgress) onProgress(downloaded, total);
        });
        nodeStream.on('error', reject);
        fileStream.on('error', reject);
        fileStream.on('finish', resolve);
        nodeStream.pipe(fileStream);
    });
}


async function installModpack(file, projectTitle, log) {
    const tempPath = path.join(CONFIG.paths.root, 'temp.mrpack');
    term(`\n${'Загрузка архива модпака'} ${file.filename}...\n`);
    
   
    await downloadFile(file.url, tempPath, (d, t) => {
        if (t > 0) renderProgressBar(file.filename, d, t);
    });
    process.stdout.write('\n');

    
    const zip = new AdmZip(tempPath);
    const indexData = zip.readAsText('modrinth.index.json');
    if (!indexData) {
        fs.unlinkSync(tempPath);
        throw new Error('В архиве нет modrinth.index.json. Это не модпак Modrinth.');
    }
    const index = JSON.parse(indexData);

    
    const safeName = projectTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const instanceDir = path.join(CONFIG.paths.root, 'instances', safeName);
    fs.mkdirSync(instanceDir, { recursive: true });

    term(`\n${'Распаковка overrides в'} ${instanceDir}...\n`);
    
    
    const zipEntries = zip.getEntries();
    for (const entry of zipEntries) {
        if (entry.entryName.startsWith('overrides/') && !entry.isDirectory) {
            const relativePath = entry.entryName.replace('overrides/', '');
            const outPath = path.join(instanceDir, relativePath);
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, entry.getData());
        }
    }

    
    term(`\n${'Скачивание модов из модпака'} (${index.files.length} шт.)...\n`);
    let count = 0;
    for (const mod of index.files) {
        if (mod.env && mod.env.client === 'unsupported') continue; 

        const outPath = path.join(instanceDir, mod.path);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        
        try {
            await downloadFile(mod.downloads[0], outPath);
            count++;
            process.stdout.write(`\rЗагружено модов: ${count} / ${index.files.length}`);
        } catch (err) {
            term.red(`\nОшибка загрузки ${mod.path}: ${err.message}`);
        }
    }
    process.stdout.write('\n');

    fs.unlinkSync(tempPath); 

    return {
        dir: instanceDir,
        mcVersion: index.dependencies.minecraft,
        loader: index.dependencies['fabric-loader'] ? 'fabric' : (index.dependencies['forge'] ? 'forge' : 'vanilla'),
        loaderVersion: index.dependencies['fabric-loader'] || index.dependencies['forge']
    };
}


async function runModrinthMenu(t, defaultVersion, log) {
    renderHeader();
    term.bold(`${t('modrinthTitle') || 'Modrinth — поиск и установка контента'}\n\n`);
    
    const typeItems = [
        t('typeMods') || 'Моды (Mods)',
        t('typeResourcepacks') || 'Ресурспаки (Resource Packs)',
        t('typeShaders') || 'Шейдеры (Shaders)',
        t('typeModpacks') || 'Модпаки (Modpacks)',
        t('back') || 'Назад'
    ];
    
    const typeChoice = await selectMenu(typeItems);
    if (!typeChoice || typeChoice.selectedIndex === typeItems.length - 1) return;
    
    const typeMap = ['mod', 'resourcepack', 'shader', 'modpack'];
    const projectType = typeMap[typeChoice.selectedIndex];

    renderHeader();
    term.bold(`${t('modrinthTitle') || 'Modrinth'} — ${typeItems[typeChoice.selectedIndex]}\n\n`);

   
    let gameVersion = null;
    let loader = null;
    if (projectType !== 'modpack') {
        const versionInput = await askInput(`${t('askModVersion') || 'Версия игры'} [${defaultVersion}]: `);
        if (versionInput === null) return;
        gameVersion = versionInput.trim() || defaultVersion;

        const loaderInput = await askInput(`${t('askModLoader') || 'Загрузчик (fabric / forge)'} [any]: `);
        if (loaderInput === null) return;
        loader = loaderInput.trim() || null;
    }

    const query = await askInput(t('searchModsPrompt') || 'Поиск (Enter = популярные): ');
    if (query === null) return;

    term(`\n${t('searching') || 'Поиск'}...\n`);
    let hits;
    try {
        hits = await searchProjects(query.trim(), gameVersion, loader, projectType);
    } catch (error) {
        term.red(`\nОшибка поиска: ${error.message}\n`);
        await askInput(t('pressEnter') || 'Enter...');
        return;
    }

    if (!hits || hits.length === 0) {
        term.yellow(`\nНичего не найдено\n`);
        await askInput(t('pressEnter') || 'Enter...');
        return;
    }

    const items = hits.map((h, i) => `${i + 1}. ${h.title} — ${h.author}`);
    items.push(t('back') || 'Назад');

    const choice = await selectMenu(items);
    if (!choice || choice.selectedIndex === items.length - 1) return;

    const project = hits[choice.selectedIndex];

    renderHeader();
    term.bold(`${project.title} — ${project.author}\n\n`);

    term(`Получение совместимых версий...\n`);
    let versions;
    try {
        versions = await getProjectVersions(project.project_id, gameVersion, loader);
    } catch (error) {
        term.red(`Ошибка: ${error.message}\n`);
        await askInput('Enter...');
        return;
    }

    if (!versions || versions.length === 0) {
        term.yellow(`Нет совместимых версий\n`);
        await askInput('Enter...');
        return;
    }

   
    const versionItems = versions.slice(0, 10).map(v => `${v.name || v.version_number}`);
    versionItems.push(t('back') || 'Назад');
    const vChoice = await selectMenu(versionItems);
    if (!vChoice || vChoice.selectedIndex === versionItems.length - 1) return;

    const version = versions[vChoice.selectedIndex];
    const file = (version.files || []).find(f => f.primary) || (version.files || [])[0];
    
    if (!file) {
        term.red(`Нет файлов для скачивания\n`);
        await askInput('Enter...');
        return;
    }

   
    try {
        if (projectType === 'modpack') {
           
            const result = await installModpack(file, project.title, log);
            
            term.green(`\n✔ Модпак установлен!`);
            term(`\nПапка: ${result.dir}`);
            term(`\nВерсия: ${result.mcVersion} (${result.loader} ${result.loaderVersion || ''})`);
            term(`\n\nЧтобы поиграть, выберите в главном меню запуск и укажите кастомную версию, либо мы добавим поддержку инстансов позже.\n`);
            
            if (log) log.write('INFO', `Modpack installed: ${project.title} to ${result.dir}`);
        } else {
           
            const folderMap = { 'mod': 'mods', 'resourcepack': 'resourcepacks', 'shader': 'shaderpacks' };
            const destFolderName = folderMap[projectType] || 'mods';
            
           
            const destDir = path.join(CONFIG.paths.root, destFolderName);
            fs.mkdirSync(destDir, { recursive: true });
            const destPath = path.join(destDir, file.filename);

            term(`\nЗагрузка ${file.filename} в ${destFolderName}/...\n`);
            await downloadFile(file.url, destPath, (d, t) => {
                if (t > 0) renderProgressBar(file.filename, d, t);
            });
            process.stdout.write('\n');
            term.green(`\n✔ Установлено: ${file.filename}\n`);
            if (log) log.write('INFO', `Installed: ${project.title} -> ${destFolderName}/${file.filename}`);
        }
    } catch (error) {
        process.stdout.write('\n');
        term.red(`\n✖ Ошибка: ${error.message}\n`);
        if (log) log.write('ERROR', `Modrinth install failed: ${error.message}`);
    }

    await askInput(t('pressEnter') || 'Нажмите Enter...');
}

module.exports = { runModrinthMenu };