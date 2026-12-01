import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url);
const xcode = require('xcode');
const plist = require('@expo/plist').default;
const { configureProject } = require('../plugins/with-reading-session.js');

test('Live Activity prebuild is idempotent and configures an isolated widget target', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nookly-session-plugin-'));
  try {
    const fixture = resolve('node_modules/@react-native-async-storage/async-storage/ios/RNCAsyncStorage.xcodeproj/project.pbxproj');
    const project = xcode.project(fixture).parseSync();
    const config = { _projectRoot: process.cwd(), version: '1.2', ios: { bundleIdentifier: 'com.devjc.bookroom' } };
    configureProject(project, config, directory);
    const once = project.writeSync();
    configureProject(project, config, directory);
    assert.equal(project.writeSync(), once, 'second prebuild must not add duplicate targets, sources or embed phases');
    const targets = Object.entries(project.pbxNativeTargetSection()).filter(([key, value]) => !key.endsWith('_comment') && (value as { name: string }).name.includes('ReadingSessionActivity'));
    assert.equal(targets.length, 1);
    const target = targets[0][1] as { buildPhases: unknown[]; buildConfigurationList: string };
    assert.equal(target.buildPhases.length, 3);
    const list = project.pbxXCConfigurationList()[target.buildConfigurationList];
    for (const build of list.buildConfigurations) {
      const settings = project.pbxXCBuildConfigurationSection()[build.value].buildSettings;
      assert.equal(settings.APPLICATION_EXTENSION_API_ONLY, 'YES');
      assert.equal(settings.PRODUCT_BUNDLE_IDENTIFIER, 'com.devjc.bookroom.ReadingSessionActivity');
      assert.match(settings.SWIFT_ACTIVE_COMPILATION_CONDITIONS, /READING_SESSION_EXTENSION/);
    }
    const folder = join(directory, 'ReadingSessionActivity');
    const info = plist.parse(await readFile(join(folder, 'Info.plist'), 'utf8'));
    assert.equal(info.NSExtension.NSExtensionPointIdentifier, 'com.apple.widgetkit-extension');
    assert.equal(info.ReadingSessionAppGroup, 'group.com.devjc.bookroom.reading');
    const entitlements = plist.parse(await readFile(join(folder, 'ReadingSessionActivity.entitlements'), 'utf8'));
    assert.deepEqual(entitlements['com.apple.security.application-groups'], ['group.com.devjc.bookroom.reading']);
    assert.match(await readFile(join(folder, 'ReadingSessionActivity.swift'), 'utf8'), /ReadingFinishIntent/);
    for (const source of ['HomeWidgetState.swift', 'HomeWidgets.swift']) {
      assert.ok(project.hasFile(`ReadingSessionActivity/${source}`));
      assert.ok((await readFile(join(folder, source), 'utf8')).length > 0);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
