const fs = require('node:fs');
const path = require('node:path');
const plist = require('@expo/plist').default;
const { withEntitlementsPlist, withInfoPlist, withXcodeProject } = require('@expo/config-plugins');

const TARGET = 'ReadingSessionActivity';
const GROUP = 'group.com.devjc.bookroom.reading';

function configureProject(project, config, iosRoot) {
  const folder = path.join(iosRoot, TARGET);
  fs.mkdirSync(folder, { recursive: true });
  const bundleId = `${config.ios.bundleIdentifier}.${TARGET}`;
  const files = ['ReadingSessionState.swift', 'ReadingSessionActivity.swift', 'HomeWidgetState.swift', 'HomeWidgets.swift'];
  for (const file of files) fs.copyFileSync(path.join(config._projectRoot, 'modules/reading-session/ios', file), path.join(folder, file));
  fs.writeFileSync(path.join(folder, 'Info.plist'), plist.build({
    CFBundleDisplayName: 'Sessão de leitura', CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
    CFBundleExecutable: '$(EXECUTABLE_NAME)', CFBundleName: '$(PRODUCT_NAME)', CFBundlePackageType: 'XPC!',
    CFBundleShortVersionString: '$(MARKETING_VERSION)', CFBundleVersion: '$(CURRENT_PROJECT_VERSION)',
    ReadingSessionAppGroup: GROUP, NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
  }));
  fs.writeFileSync(path.join(folder, `${TARGET}.entitlements`), plist.build({ 'com.apple.security.application-groups': [GROUP] }));
  const targets = project.pbxNativeTargetSection();
  let target = Object.entries(targets).find(([key, value]) => !key.endsWith('_comment') && value.name?.replaceAll('"', '') === TARGET);
  if (!target) {
    const created = project.addTarget(TARGET, 'app_extension', TARGET, bundleId);
    target = [created.uuid, created.pbxNativeTarget];
    project.addBuildPhase(files.map(file => `${TARGET}/${file}`), 'PBXSourcesBuildPhase', 'Sources', created.uuid);
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', created.uuid);
    project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', created.uuid);
  }
  for (const file of files) {
    const source = `${TARGET}/${file}`;
    if (!project.hasFile(source)) project.addSourceFile(source, { target: target[0] });
  }
  const configurations = project.pbxXCBuildConfigurationSection();
  const configList = project.pbxXCConfigurationList()[target[1].buildConfigurationList];
  const parentList = project.pbxXCConfigurationList()[project.getFirstTarget().firstTarget.buildConfigurationList];
  for (const item of configList.buildConfigurations) {
    const build = configurations[item.value];
    const parent = parentList.buildConfigurations.map(item => configurations[item.value]).find(item => item.name === build.name)?.buildSettings ?? {};
    Object.assign(build.buildSettings, {
      PRODUCT_BUNDLE_IDENTIFIER: bundleId, PRODUCT_NAME: TARGET, SWIFT_VERSION: '5.0',
      IPHONEOS_DEPLOYMENT_TARGET: parent.IPHONEOS_DEPLOYMENT_TARGET ?? '16.0',
      INFOPLIST_FILE: `${TARGET}/Info.plist`, CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
      APPLICATION_EXTENSION_API_ONLY: 'YES', GENERATE_INFOPLIST_FILE: 'NO', TARGETED_DEVICE_FAMILY: '1',
      SWIFT_ACTIVE_COMPILATION_CONDITIONS: '"$(inherited) READING_SESSION_EXTENSION"',
      CURRENT_PROJECT_VERSION: parent.CURRENT_PROJECT_VERSION ?? '1', MARKETING_VERSION: config.version ?? parent.MARKETING_VERSION,
      CODE_SIGN_STYLE: 'Automatic', ...(parent.DEVELOPMENT_TEAM ? { DEVELOPMENT_TEAM: parent.DEVELOPMENT_TEAM } : {}),
    });
  }
  return project;
}

module.exports = function withReadingSession(config) {
  config = withInfoPlist(config, config => {
    config.modResults.NSSupportsLiveActivities = true;
    config.modResults.ReadingSessionAppGroup = GROUP;
    return config;
  });
  config = withEntitlementsPlist(config, config => {
    config.modResults['com.apple.security.application-groups'] = [...new Set([...(config.modResults['com.apple.security.application-groups'] ?? []), GROUP])];
    return config;
  });
  const experimental = (((config.extra ??= {}).eas ??= {}).build ??= {}).experimental ??= {};
  experimental.ios ??= {};
  const extensions = experimental.ios.appExtensions ??= [];
  if (!extensions.some(item => item.targetName === TARGET)) extensions.push({ targetName: TARGET, bundleIdentifier: `${config.ios.bundleIdentifier}.${TARGET}`, entitlements: { 'com.apple.security.application-groups': [GROUP] } });
  return withXcodeProject(config, config => {
    config.modResults = configureProject(config.modResults, { ...config, _projectRoot: config.modRequest.projectRoot }, config.modRequest.platformProjectRoot);
    return config;
  });
};
module.exports.configureProject = configureProject;
