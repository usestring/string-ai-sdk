import { generateText, isStepCount } from 'ai';
import { stringFetch, stringSearch } from '@usestring/ai-sdk';

const { text } = await generateText({
  model: 'openai/gpt-5-mini',
  prompt:
    'Find the latest Node.js LTS release, read its release notes, and list the three most important changes.',
  tools: {
    search: stringSearch(),
    fetch: stringFetch(),
  },
  stopWhen: isStepCount(5),
});

console.log(text);
