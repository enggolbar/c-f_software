import { register } from 'tsx/esm/api';

register();
import('./server.ts').catch((error) => {
  console.error('Failed to load server entry:', error);
  process.exitCode = 1;
});
