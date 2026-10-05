import { createStringMCPClient, createStringTools } from '../build/index.js';

const argumentsFromOptions = {
  web_access_search: ['searchCount'],
  web_access_fetch: ['countryCode', 'solveCaptcha'],
  web_access_request: ['countryCode', 'solveCaptcha'],
  web_access_sitemap: ['budgetUsd'],
};

const client = await createStringMCPClient();
try {
  const { tools: listed } = await client.listTools();
  const accepted = new Map(listed.map((tool) => [tool.name, Object.keys(tool.inputSchema?.properties ?? {})]));
  console.log([...accepted.keys()].join('\n'));

  const problems = [];
  for (const [name, tool] of Object.entries(createStringTools({ request: true, sitemap: true }))) {
    const known = accepted.get(name);
    if (!known) {
      problems.push(`${name} is not listed by the server`);
      continue;
    }
    const sent = [...Object.keys(tool.inputSchema.shape), ...argumentsFromOptions[name]];
    const unknown = sent.filter((key) => !known.includes(key));
    if (unknown.length > 0) problems.push(`${name} sends arguments the server does not list: ${unknown.join(', ')}`);
  }

  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
} finally {
  await client.close();
}
