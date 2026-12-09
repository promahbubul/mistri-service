/** @type {import('@commitlint/types').UserConfig} */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Scope is optional; when given it must be one of these.
    'scope-enum': [
      2,
      'always',
      ['api', 'web', 'mobile', 'db', 'shared', 'config', 'ci', 'docs', 'deps', 'repo'],
    ],
  },
};
