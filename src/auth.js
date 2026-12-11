const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const msmc = require('msmc');
const { CONFIG } = require('./config');

const AUTH_CACHE_PATH = path.join(CONFIG.paths.root, 'auth-cache.json');

function loadCache() {
    try {
        if (fs.existsSync(AUTH_CACHE_PATH)) {
            return JSON.parse(fs.readFileSync(AUTH_CACHE_PATH, 'utf8'));
        }
    } catch {}
    return {};
}

function saveCache(data) {
    try {
        fs.writeFileSync(AUTH_CACHE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (error) {
        console.error('Failed to save auth cache:', error.message);
    }
}

async function authenticateMicrosoft(t) {
    const cache = loadCache();

    if (cache.microsoft && cache.microsoft.refreshToken) {
        try {
            const authManager = new msmc.auth('select_account');
            const xboxManager = await authManager.refresh(cache.microsoft.refreshToken);
            const token = await xboxManager.getMinecraft();

            if (authManager.refreshToken && authManager.refreshToken !== cache.microsoft.refreshToken) {
                cache.microsoft.refreshToken = authManager.refreshToken;
                saveCache(cache);
            }

            console.log(`\n✔ Успешный вход (Microsoft, сохраненная сессия): ${token.profile.name}`);
            return { type: 'microsoft', mclcAuth: token.mclc(), name: token.profile.name, uuid: token.profile.id };
        } catch (error) {
            console.log('\nСохраненная сессия Microsoft истекла. Требуется повторный вход.');
            delete cache.microsoft;
            saveCache(cache);
        }
    }

    console.log(`\n${t('msAuthPrompt') || 'Для входа перейдите по ссылке и введите код:'}`);

    const authManager = new msmc.auth('select_account');
    const xboxManager = await authManager.launch('raw', (code) => {
        console.log(`\n=========================================`);
        console.log(`  Ссылка: ${code.verification_uri}`);
        console.log(`  Код:    ${code.user_code}`);
        console.log(`=========================================\n`);
    });

    const token = await xboxManager.getMinecraft();
    cache.microsoft = { refreshToken: authManager.refreshToken };
    saveCache(cache);

    console.log(`\n✔ Успешный вход (Microsoft): ${token.profile.name}`);
    return { type: 'microsoft', mclcAuth: token.mclc(), name: token.profile.name, uuid: token.profile.id };
}

async function authenticateElyBy(t) {
    const cache = loadCache();

    if (cache.elyby && cache.elyby.accessToken && cache.elyby.clientToken) {
        try {
            const res = await fetch('https://authserver.ely.by/auth/refresh', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    accessToken: cache.elyby.accessToken,
                    clientToken: cache.elyby.clientToken,
                    requestUser: true
                })
            });

            if (res.ok) {
                const data = await res.json();
                cache.elyby.accessToken = data.accessToken;
                saveCache(cache);
                console.log(`\n✔ Успешный вход (Ely.by, сохраненная сессия): ${data.selectedProfile.name}`);
                return {
                    type: 'elyby',
                    mclcAuth: {
                        access_token: data.accessToken,
                        client_token: cache.elyby.clientToken,
                        uuid: data.selectedProfile.id,
                        name: data.selectedProfile.name,
                        user_type: 'mojang' 
                    },
                    name: data.selectedProfile.name,
                    uuid: data.selectedProfile.id
                };
            }
        } catch {}
    }

    console.log(`\n${t('elybyAuthPrompt') || 'Вход в Ely.by'}`);

    let username = await askInput(`${t('askElyUsername') || 'Никнейм или E-mail Ely.by: '}`);
    if (username === null || !username.trim()) return null;

    let password = await askInput(`${t('askElyPassword') || 'Пароль (или password:totp, если включена 2FA): '}`, { hideEchoBack: true });
    if (password === null || !password.trim()) return null;

    const clientToken = randomUUID();

    const res = await fetch('https://authserver.ely.by/auth/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            username: username.trim(),
            password: password.trim(),
            clientToken,
            requestUser: true
        })
    });

    const data = await res.json();

    if (!res.ok) {
        const errorMsg = data.errorMessage || data.error || 'Неизвестная ошибка';
        throw new Error(`Ely.by: ${errorMsg}`);
    }

    cache.elyby = { accessToken: data.accessToken, clientToken };
    saveCache(cache);

    console.log(`\n✔ Успешный вход (Ely.by): ${data.selectedProfile.name}`);
    return {
        type: 'elyby',
        mclcAuth: {
            access_token: data.accessToken,
            client_token: clientToken,
            uuid: data.selectedProfile.id,
            name: data.selectedProfile.name,
            user_type: 'mojang'
        },
        name: data.selectedProfile.name,
        uuid: data.selectedProfile.id
    };
}
module.exports = {
    authenticateMicrosoft,
    authenticateElyBy,
    loadCache,
    saveCache,
    AUTH_CACHE_PATH
};