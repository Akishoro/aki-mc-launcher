const { term, renderHeader, selectMenu, askInput } = require('./tui');
const { loadSettings, saveSettings } = require('./settings');

const MEM_REGEX = /^\d+[MG]$/i;

async function runSettingsMenu(t) {
    let settings = loadSettings();

    for (;;) {
        renderHeader();
        term.bold(`${t('settingsTitle') || 'Настройки лаунчера'}\n\n`);
        term(`${t('currentMemory') || 'Текущая память'}: ${settings.memory.min} — ${settings.memory.max}\n\n`);

        const choice = await selectMenu([
            t('changeMemory') || 'Изменить выделение памяти',
            t('back') || 'Назад'
        ]);

        if (!choice || choice.selectedIndex === 1) break;
        if (choice.selectedIndex !== 0) continue;

        const minInput = await askInput(
            `${t('enterMinMemory') || 'Мин. объём (например, 2G)'} [${settings.memory.min}]: `
        );
        if (minInput === null) continue;

        const maxInput = await askInput(
            `${t('enterMaxMemory') || 'Макс. объём (например, 4G)'} [${settings.memory.max}]: `
        );
        if (maxInput === null) continue;

        const newMin = (minInput.trim() || settings.memory.min).toUpperCase();
        const newMax = (maxInput.trim() || settings.memory.max).toUpperCase();

        if (!MEM_REGEX.test(newMin) || !MEM_REGEX.test(newMax)) {
            term.red(`${t('invalidMemory') || 'Неверный формат. Используйте 2G или 4096M'}\n`);
            await askInput(t('pressEnter') || 'Нажмите Enter...');
            continue;
        }

        settings.memory.min = newMin;
        settings.memory.max = newMax;

        if (saveSettings(settings)) {
            term.green(`${t('settingsSaved') || 'Настройки сохранены'}\n`);
        } else {
            term.red(`${t('settingsSaveFailed') || 'Ошибка сохранения'}\n`);
        }
        await askInput(t('pressEnter') || 'Нажмите Enter...');
    }

    return settings;
}

module.exports = { runSettingsMenu };