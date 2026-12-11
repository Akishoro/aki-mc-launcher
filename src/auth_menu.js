const { term, renderHeader, selectMenu, askInput } = require('./tui');
const { authenticateMicrosoft, authenticateElyBy, loadCache, saveCache, AUTH_CACHE_PATH } = require('./auth');

async function runAuthMenu(t, currentAuth) {
    const cache = loadCache();
    const hasMicrosoft = !!cache.microsoft;
    const hasElyBy = !!cache.elyby;

    for (;;) {
        renderHeader();
        term.bold(`${t('authMenuTitle') || 'Авторизация'}\n\n`);

        if (currentAuth) {
            term.green(`${t('loggedInAs') || 'Вы вошли как'}: ${currentAuth.name} (${currentAuth.type === 'microsoft' ? 'Microsoft' : 'Ely.by'})\n\n`);
        } else {
            term.yellow(`${t('notLoggedIn') || 'Вы не авторизованы (офлайн-режим)'}\n\n`);
        }

        const items = [];

        if (!currentAuth) {
            items.push(t('authMicrosoft') || 'Войти через Microsoft (лицензия)');
            items.push(t('authElyBy') || 'Войти через Ely.by');
        } else {
            items.push(t('authLogout') || 'Выйти из аккаунта');
        }

        items.push(t('back') || 'Назад');

        const choice = await selectMenu(items);
        if (!choice) return currentAuth;

        if (currentAuth && choice.selectedIndex === 0) {
           
            delete cache.microsoft;
            delete cache.elyby;
            saveCache(cache);
            term.green(`\n${t('loggedOut') || 'Вы вышли из аккаунта'}\n`);
            await askInput(t('pressEnter') || 'Нажмите Enter...');
            return null;
        }

        if (!currentAuth) {
            if (choice.selectedIndex === 0) {
                
                try {
                    const result = await authenticateMicrosoft(t);
                    await askInput(t('pressEnter') || 'Нажмите Enter...');
                    return result;
                } catch (error) {
                    term.red(`\n${t('authFailed') || 'Ошибка авторизации'}: ${error.message}\n`);
                    await askInput(t('pressEnter') || 'Нажмите Enter...');
                }
            } else if (choice.selectedIndex === 1) {
            
                try {
                    const result = await authenticateElyBy(t);
                    if (result) {
                        await askInput(t('pressEnter') || 'Нажмите Enter...');
                        return result;
                    }
                } catch (error) {
                    term.red(`\n${t('authFailed') || 'Ошибка авторизации'}: ${error.message}\n`);
                    await askInput(t('pressEnter') || 'Нажмите Enter...');
                }
            } else {
                return currentAuth; 
            }
        } else {
            return currentAuth; 
        }
    }
}

module.exports = { runAuthMenu };