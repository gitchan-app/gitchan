import path from 'node:path';

import { readEdition } from './mascot-edition';

const rootPath = path.join(__dirname, '..');

const nodeModulesPath = path.join(rootPath, 'node_modules');

const srcPath = path.join(rootPath, 'src');

const srcMainPath = path.join(srcPath, 'main');

const srcPreloadPath = path.join(srcPath, 'preload');

const srcRendererPath = path.join(srcPath, 'renderer');

const buildPath = path.join(
  rootPath,
  readEdition() === 'company' ? 'build-company' : 'build',
);

const distPath = path.join(rootPath, 'dist');

export default {
  rootPath,
  nodeModulesPath,
  srcPath,
  srcMainPath,
  srcPreloadPath,
  srcRendererPath,
  buildPath,
  distPath,
};
