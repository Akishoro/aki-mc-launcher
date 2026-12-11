const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const { term, renderHeader, renderProgressBar, selectMenu, askInput } = require('./tui');
const { searchProjects, getProjectVersions } = require('./modrinth');
const { CONFIG } = require('./config');

const USER_AGENT = 'aki-mc-launcher/1.1.0 (local)';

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

async function runModrinthMenu(t, defaultVersion, log) {
    renderHeader();
    term.bold(`${t('modrinthTitle') || 'Modrinth — поиск и установка модов'}\n\n`);
    term.yellow(
        `${t('modLoaderNote') || 'Внимание: лаунчер не устанавливает Fabric/Forge. Мод будет скачан в minecraft/mods/'}\n\n`
    );

    const versionInput = await askInput(
        `${t('askModVersion') || 'Версия игры для фильтра'} [${defaultVersion || CONFIG.defaultVersion}]: `
    );
    if (versionInput === null) return;
    const gameVersion = versionInput.trim() || defaultVersion || CONFIG.defaultVersion;

    const loaderInput = await askInput(
        `${t('askModLoader') || 'Загрузчик (fabric / forge / quilt / neoforge, пусто = любой)'} [any]: `
    );
    if (loaderInput === null) return;
    const loader = loaderInput.trim() || null;

    const query = await askInput(t('searchModsPrompt') || 'Поиск модов на Modrinth: ');
    if (query === null || !query.trim()) return;

    term(`\n${t('searching') || 'Поиск'}...\n`);
    let hits;
    try {
        hits = await searchProjects(query.trim(), gameVersion, loader);
    } catch (error) {
        term.red(`${t('searchFailed') || 'Ошибка поиска'}: ${error.message}\n`);
        await askInput(t('pressEnter') || 'Нажмите Enter...');
        return;
    }

    if (!hits || hits.length === 0) {
        term.yellow(`${t('noResults') || 'Ничего не найдено'}\n`);
        await askInput(t('pressEnter') || 'Нажмите Enter...');
        return;
    }

    const items = hits.map((h, i) => `${i + 1}. ${h.title} — ${h.author} [${h.downloads} dl]`);
    items.push(t('back') || 'Назад');

    const choice = await selectMenu(items);
    if (!choice || choice.selectedIndex === items.length - 1) return;

    const project = hits[choice.selectedIndex];

    renderHeader();
    term.bold(`${project.title} — ${project.author}\n`);
    if (project.description) term(`${project.description}\n`);
    term('\n');

    term(`${t('fetchingVersions') || 'Получение совместимых версий'}...\n`);
    let versions;
    try {
        versions = await getProjectVersions(project.project_id, gameVersion, loader);
    } catch (error) {
        term.red(`${t('versionFetchFailed') || 'Не удалось получить версии'}: ${error.message}\n`);
        await askInput(t('pressEnter') || 'Нажмите Enter...');
        return;
    }

    if (!versions || versions.length === 0) {
        term.yellow(`${t('noCompatibleVersion') || 'Нет совместимых версий'}\n`);
        await askInput(t('pressEnter') || 'Нажмите Enter...');
        return;
    }

    const versionItems = versions.slice(0, 10).map(v => {
        const loaders = (v.loaders || []).join(', ') || '?';
        const gvs = (v.game_versions || []).slice(0, 3).join(', ') || '?';
        return `${v.name || v.version_number} — ${loaders} — ${gvs}`;
    });
    versionItems.push(t('back') || 'Назад');

    const vChoice = await selectMenu(versionItems);
    if (!vChoice || vChoice.selectedIndex === versionItems.length - 1) return;

    const version = versions[vChoice.selectedIndex];
    const file = (version.files || []).find(f => f.primary) || (version.files || [])[0];
    if (!file) {
        term.red(`${t('noFiles') || 'Нет файлов'}\n`);
        await askInput(t('pressEnter') || 'Нажмите Enter...');
        return;
    }

    const modsDir = path.join(CONFIG.paths.root, 'minecraft', 'mods');
    fs.mkdirSync(modsDir, { recursive: true });
    const destPath = path.join(modsDir, file.filename);

    term(`\n${t('downloading') || 'Загрузка'} ${file.filename}...\n`);
    try {
        await downloadFile(file.url, destPath, (downloaded, total) => {
            if (total > 0) {
                renderProgressBar(file.filename, downloaded, total);
            } else {
                process.stdout.write(`\r${file.filename}: ${(downloaded / 1024 / 1024).toFixed(1)} MB   `);
            }
        });
        process.stdout.write('\n');
        term.green(`${t('modInstalled') || 'Мод установлен'}: ${file.filename}\n`);
        if (log) log.write('INFO', `Modrinth mod installed: ${project.title} -> ${file.filename}`);
    } catch (error) {
        process.stdout.write('\n');
        term.red(`${t('downloadFailed') || 'Ошибка загрузки'}: ${error.message}\n`);
        if (log) log.write('ERROR', `Modrinth download failed: ${error.message}`);
    }

    await askInput(t('pressEnter') || 'Нажмите Enter...');
}

module.exports = { runModrinthMenu };