const BASE_URL = 'https://api.modrinth.com/v2';
const USER_AGENT = 'aki-mc-launcher/1.1.0 (local)';

async function modrinthFetch(url) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Modrinth API ${res.status} ${res.statusText}`);
    return res.json();
}

async function searchProjects(query, gameVersion, loader, limit = 15) {
    const facets = [];
    if (gameVersion) facets.push([`versions:${gameVersion}`]);
    if (loader) facets.push([`categories:${loader}`]);

    const params = new URLSearchParams({ query: query || '', limit: String(limit) });
    if (facets.length > 0) params.set('facets', JSON.stringify(facets));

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