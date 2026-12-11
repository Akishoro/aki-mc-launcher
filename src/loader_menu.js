const { term, renderHeader, selectMenu, askInput, renderProgressBar } = require('./tui');
const { installLoader } = require('./loader_installer');
const { getInstalledVersions } = require('./versions');
const { ensureJava, findJavaExecutable } = require('./java'); 
const { getRequiredJavaVersion } = require('./versions');
const { CONFIG } = require('./config');
const path = require('path');

async function runLoaderMenu(t) {
    for (;;) {
        renderHeader();
        term.bold(`${t('loaderMenuTitle') || 'Установка модлоадеров'}\n\n`);

        const menuItems = [
            t('loaderFabric') || 'Fabric',
            t('loaderForge') || 'Forge',
            t('back') || 'Назад'
        ];

        const choice = await selectMenu(menuItems);
        if (!choice || choice.selectedIndex === menuItems.length - 1) return;

        const loaderType = ['fabric', 'forge'][choice.selectedIndex];


        const installed = getInstalledVersions(CONFIG.paths.versions);
        const versionItems = [...installed, t('customVersionOption') || 'Ввести вручную...', t('back') || 'Назад'];
        
        term(`\n${t('selectVersion') || 'Выберите версию Minecraft:'}\n`);
        const vChoice = await selectMenu(versionItems);
        if (!vChoice || vChoice.selectedIndex === versionItems.length - 1) continue;

        let mcVersion;
        if (vChoice.selectedIndex === versionItems.length - 2) {
            const input = await askInput(t('askVersion') || 'Введите версию Minecraft: ');
            if (input === null || !input.trim()) continue;
            mcVersion = input.trim();
        } else {
            mcVersion = installed[vChoice.selectedIndex];
        }

        
        let loaderVersion = 'latest';
        if (loaderType === 'forge') {
            const input = await askInput(`Введите версию Forge (например, 1.20.1-47.2.0): `);
            if (input === null) continue;
            loaderVersion = input.trim();
        }

        
        const javaVer = getRequiredJavaVersion(mcVersion);
        term(`\nПоиск Java ${javaVer}...\n`);
        let javaPath;
        try {
            javaPath = await ensureJava(javaVer, { runtimeDir: CONFIG.paths.runtime, t, log: null });
        } catch (err) {
            term.red(`Java не найдена: ${err.message}\n`);
            await askInput(t('pressEnter') || 'Нажмите Enter...');
            continue;
        }

        term(`\n${t('installingLoader') || 'Установка'} ${loaderType} для ${mcVersion}...\n`);

        try {
            await installLoader(loaderType, mcVersion, loaderVersion, javaPath, (downloaded, total) => {
                if (total > 0) renderProgressBar('Загрузка', downloaded, total);
            });
            process.stdout.write('\n');
            term.green(`\n✔ ${t('loaderInstalled') || 'Загрузчик успешно установлен!'}\n`);
        } catch (error) {
            process.stdout.write('\n');
            term.red(`\n✖ ${error.message}\n`);
        }

        await askInput(t('pressEnter') || 'Нажмите Enter...');
    }
}

module.exports = { runLoaderMenu };