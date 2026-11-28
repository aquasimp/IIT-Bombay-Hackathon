const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Keeps Android CMake staging and object paths safely below Windows's 260-char
 * Ninja MAX_PATH limit without modifying generated files manually.
 */
module.exports = function withWindowsCmakeShortPath(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      return mod;
    }
    const argLine = 'arguments "-DCMAKE_OBJECT_PATH_MAX=190"';
    if (!mod.modResults.contents.includes(argLine)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        'defaultConfig {',
        `defaultConfig {\n        externalNativeBuild {\n            cmake {\n                ${argLine}\n            }\n        }`
      );
    }
    const stagingBlock =
      'buildStagingDirectory file(System.getenv("GH_CMAKE_DIR") ?: "${rootDir}/../.c")';
    if (!mod.modResults.contents.includes('buildStagingDirectory')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        "namespace 'com.goldenhour.recovery'",
        `namespace 'com.goldenhour.recovery'\n    externalNativeBuild {\n        cmake {\n            ${stagingBlock}\n        }\n    }`
      );
    }
    return mod;
  });
};
