const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('glb');

const previousBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(previousBlockList) ? previousBlockList : previousBlockList ? [previousBlockList] : []),
  ...['web', 'landing', 'videos', 'carrosseis', 'supabase'].map(folder =>
    new RegExp(`${__dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/${folder}/.*`)),
];

module.exports = config;
