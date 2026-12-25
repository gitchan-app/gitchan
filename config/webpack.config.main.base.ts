import path from 'node:path';

import CopyWebpackPlugin from 'copy-webpack-plugin';
import type webpack from 'webpack';
import { merge } from 'webpack-merge';

import { readEdition } from './mascot-edition';
import baseConfig from './webpack.config.common';
import webpackPaths from './webpack.paths';

const personal = readEdition() === 'personal';

const configuration: webpack.Configuration = {
  devtool: 'inline-source-map',

  mode: 'development',

  target: 'electron-main',

  entry: {
    ...(personal && {
      'mascot-3d-renderer': {
        import: path.join(webpackPaths.srcMainPath, 'mascot-vrm-renderer.ts'),
        library: { name: 'GitChan3D', type: 'window' },
      },
      'mascot-puppet-renderer': {
        import: path.join(
          webpackPaths.srcMainPath,
          'mascot-puppet-renderer.ts',
        ),
        library: { name: 'GitChanPuppet', type: 'window' },
      },
      'mascot-skill-renderer': {
        import: path.join(webpackPaths.srcMainPath, 'mascot-skill-renderer.ts'),
        library: { name: 'GitChanSkills', type: 'window' },
      },
    }),
    main: path.join(webpackPaths.srcMainPath, 'index.ts'),
    'mascot-preload': path.join(webpackPaths.srcMainPath, 'mascot-preload.ts'),
  },

  output: {
    path: webpackPaths.buildPath,
    filename: '[name].js',
  },

  plugins: [
    // Copy GitChan mascot HTML file
    new CopyWebpackPlugin({
      patterns: [
        ...(personal
          ? [
              {
                from: path.join(webpackPaths.nodeModulesPath, 'three/LICENSE'),
                to: 'mascot-3d-three.LICENSE.txt',
              },
              {
                from: path.join(
                  webpackPaths.nodeModulesPath,
                  '@pixiv/three-vrm/LICENSE',
                ),
                to: 'mascot-3d-three-vrm.LICENSE.txt',
              },
            ]
          : []),
        {
          from: path.join(webpackPaths.srcMainPath, 'mascot.html'),
          to: 'mascot.html',
          transform: (content) =>
            readEdition() === 'company'
              ? content
                  .toString()
                  .replace(
                    /^.*<script src="[^"]*(?:live2d|cubism)[^"]*".*\n/gim,
                    '',
                  )
              : content,
        },
      ],
    }),
  ],
};

export default merge(baseConfig, configuration);
