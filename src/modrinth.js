const BASE_URL = 'https://api.modrinth.com/v2';
const USER_AGENT = 'aki-mc-launcher/1.1.0 (https://github.com/Akishoro/aki-mc-launcher)';

async function modrinthFetch(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
        const res = await fetch(url, { 
            headers: { 'User-Agent': USER_AGENT },
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        
        if (!res.ok) {
            throw new Error(`Modrinth API: ${res.status} ${res.statusText}`);
        }
        return await res.json();
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Превышено время ожидания ответа от Modrinth (10 сек).');
        }
        throw error;
    }
}

async function searchProjects(query, gameVersion, loader, projectType, limit = 15) {
    const facets = [];
    
   
    if (projectType && projectType !== 'any') {
        facets.push([`project_type:${projectType}`]);
    } else {
       
    }

    if (gameVersion) facets.push([`versions:${gameVersion}`]);
    if (loader) facets.push([`categories:${loader}`]);

    const params = new URLSearchParams({ 
        query: query || '', 
        limit: String(limit),
        facets: JSON.stringify(facets)
    });

    const data = await modrinthFetch(`${BASE_URL}/search?${params}`);
    return data.hits || [];
}

async function getProjectVersions(projectId, gameVersion, loader) {
    const params = new URLSearchParams();
    if (gameVersion) params.set('game_versions', JSON.stringify([gameVersion]));
    if (loader) params.set('loaders', JSON.stringify([loader]));

    const qs = params.toString();
    return modrinthFetch(
        `${BASE_URL}/project/${encodeURIComponent(projectId)}/version${qs ? `?${qs}` : ''}`
    );
}

module.exports = { searchProjects, getProjectVersions };