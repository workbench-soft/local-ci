import { type Routes, variablesToSet } from './cloud-route.ts';
import { callGitHub, getJson, githubStatus } from './github-api.ts';
import { orgName } from './settings.ts';

const syncMs = 30 * 60_000;
type Applied = { applied: string; appliedAt: number };
type Repo = { name: string; archived: boolean };
type Variable = { name: string; value: string };

/** GitHub Free hides org variables from private repos, so each private repo needs a copy. */
export async function setCloudVariables(store: Applied, routes: Routes, now: number): Promise<void> {
  const key = JSON.stringify([routes.light, routes.heavy, routes.windows]);
  if (store.applied === key && now - store.appliedAt < syncMs) return;
  const repos: Repo[] = [];
  for (let page = 1; ; page++) {
    const batch = await getJson<Repo[]>(
      `/orgs/${orgName}/repos?type=private&per_page=100&page=${page}`,
      undefined,
      true,
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const changed = new Set<string>();
  const failed: string[] = [];
  for (const repo of repos.filter((item) => !item.archived)) {
    try {
      const path = `/repos/${orgName}/${repo.name}/actions/variables`;
      const variables: Variable[] = [];
      for (let page = 1; ; page++) {
        const batch = await getJson<{ variables: Variable[] }>(`${path}?per_page=100&page=${page}`, undefined, true);
        variables.push(...batch.variables);
        if (batch.variables.length < 100) break;
      }
      const current = Object.fromEntries(variables.map((item) => [item.name, item.value]));
      for (const [name, value] of variablesToSet(current, routes)) {
        if (name in current) await callGitHub(`${path}/${name}`, 'PATCH', {}, { name, value });
        else await callGitHub(path, 'POST', {}, { name, value });
        changed.add(repo.name);
      }
    } catch (error) {
      failed.push(`${repo.name}: ${String(error)}`);
      if (githubStatus(error) === 429) break;
    }
  }
  if (failed.length) {
    store.applied = '';
    throw new Error(`Cloud routes not fully applied: ${failed.join('; ')}`);
  }
  if (changed.size)
    console.log(`${new Date().toISOString()} Set cloud routes in ${changed.size} repo(s). ${routes.why}`);
  store.applied = key;
  store.appliedAt = now;
}
