import webpack from 'webpack';

import { loadRigs, readEdition } from './mascot-edition';

const edition = readEdition();

const configuration: webpack.Configuration = {
  plugins: [
    new webpack.DefinePlugin({
      __GITCHAN_EDITION__: JSON.stringify(edition),
      __GITCHAN_RIGS__: JSON.stringify(loadRigs(edition)),
    }),
  ],
  module: {
    rules: [
      {
        test: /\.(js|ts|tsx)?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
    ],
  },

  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
  },

  node: {
    __dirname: false,
    __filename: false,
  },
};

export default configuration;
