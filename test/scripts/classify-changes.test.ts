import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import action from '../../automation/actions/classify-changes/action.yaml?raw';

const classifier = fileURLToPath(
  new URL('../../automation/actions/classify-changes/classify.ts', import.meta.url)
);
const keys = {
  converter: 'all quality unit e2e build dependency codeql semgrep semgrep_full security_tools',
  overlay:
    'all quality unit core e2e build osv semgrep codeql_actions codeql_javascript pinned_tools',
  gallery: 'quality unit e2e build osv semgrep codeql_actions codeql_javascript reason',
};
type Profile = keyof typeof keys;

const fixtures: string[] = [];
const launch = /^      run: (.+)$/m.exec(action)?.[1];
if (!launch) throw new Error('Composite action launcher is missing');
const launcher = launch;

function outputs(profile: Profile, selected: boolean, reason = 'classified-1-files'): string {
  return keys[profile]
    .split(' ')
    .map((key) => `${key}=${key === 'reason' ? reason : selected}\n`)
    .join('');
}

function emits(stdout: string): string {
  return `process.stdout.write(${JSON.stringify(stdout)});\n`;
}

function fixture(profile: Profile) {
  const root = mkdtempSync(join(tmpdir(), 'classify workflow changes-'));
  fixtures.push(root);
  const repository = join(root, 'checkout');
  const runnerTemp = join(root, 'runner temp');
  const actionPath = join(root, 'provider action');
  const output = join(root, 'step output');
  const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  for (const directory of [repository, runnerTemp, actionPath]) mkdirSync(directory);
  copyFileSync(classifier, join(actionPath, 'classify.ts'));

  function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: repository, env: gitEnv, encoding: 'utf8' }).trim();
  }

  git('init', '-q');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.test');

  const path = join(
    repository,
    'scripts/ci',
    profile === 'gallery' ? 'classify-changes.ts' : 'classify-workflow-changes.ts'
  );
  mkdirSync(dirname(path), { recursive: true });

  function commit(): string {
    git('add', '-A');
    git('commit', '--allow-empty', '--no-gpg-sign', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  }

  function run(event: string, base: string, overrides: NodeJS.ProcessEnv = {}) {
    writeFileSync(output, '');
    const result = spawnSync(
      'bash',
      ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', launcher],
      {
        cwd: repository,
        encoding: 'utf8',
        env: {
          ...gitEnv,
          BASH_ENV: '',
          PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ''}`,
          CLASSIFIER_PROFILE: profile,
          GITHUB_ACTION_PATH: actionPath,
          GITHUB_EVENT_NAME: event,
          EVENT_NAME: 'overridden by GITHUB_EVENT_NAME',
          GITHUB_OUTPUT: output,
          BASE_SHA: base,
          RUNNER_TEMP: runnerTemp,
          ...overrides,
        },
      }
    );
    expect(readdirSync(runnerTemp)).toEqual([]);
    return { ...result, outputs: readFileSync(output, 'utf8') };
  }

  return { commit, git, path, run };
}

afterEach(() => {
  for (const directory of fixtures.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('consumer workflow change classification', () => {
  it('exposes every named output and binds the common event inputs', () => {
    expect(launcher).toBe('node "$GITHUB_ACTION_PATH/classify.ts"');
    expect(action).toContain('CLASSIFIER_PROFILE: ${{ inputs.profile }}');
    expect(action).toContain('working-directory: ${{ github.workspace }}');
    expect(action).toContain(
      'BASE_SHA: ${{ github.event.pull_request.base.sha || github.event.merge_group.base_sha || github.event.before }}'
    );
    expect(action).toContain(
      'HEAD_SHA: ${{ github.event.pull_request.head.sha || github.event.merge_group.head_sha || github.sha }}'
    );
    const declarations = [
      ...action.matchAll(
        /^  (\w+):\n    description: .+\n    value: \$\{\{ steps\.classify\.outputs\.\1 \}\}$/gm
      ),
    ];
    const expected = new Set(Object.values(keys).flatMap((value) => value.split(' ')));
    expect(declarations).toHaveLength(expected.size);
    expect(new Set(declarations.map((match) => match[1]))).toEqual(expected);
  });

  it.each([
    ['converter', 'pull_request'],
    ['overlay', 'merge_group'],
    ['gallery', 'pull_request'],
  ] as const)(
    'runs the exact trusted %s blob for %s and never runs the checkout copy',
    (profile, event) => {
      const { commit, git, path, run } = fixture(profile);
      writeFileSync(
        path,
        `
if (!import.meta.main || process.env.GITHUB_OUTPUT !== undefined ||
    process.env.GITHUB_EVENT_NAME !== ${JSON.stringify(event)} || process.env.EVENT_NAME !== process.env.GITHUB_EVENT_NAME ||
    process.env.HEAD_SHA !== 'event head' || process.env.GITHUB_SHA !== 'event merge tree' ||
    process.env.GITHUB_EVENT_PATH !== 'event payload path') process.exit(2);
${emits(outputs(profile, false))}`
      );
      const base = commit();
      writeFileSync(path, emits(outputs(profile, true)));
      const proposed = commit();
      git('replace', base, proposed);

      const result = run(event, base, {
        HEAD_SHA: 'event head',
        GITHUB_SHA: 'event merge tree',
        GITHUB_EVENT_PATH: 'event payload path',
      });
      expect(result.status).toBe(0);
      expect(result.outputs).toBe(outputs(profile, false));
      expect(result.stdout).toBe('');
    }
  );

  it.each(['push', 'schedule', 'workflow_dispatch'])(
    'uses the checked-out classifier for %s and safely reports stderr',
    (event) => {
      const { commit, path, run } = fixture('gallery');
      const checkedOut =
        event === 'push' ? outputs('gallery', false) : outputs('gallery', true, `${event}-full`);
      writeFileSync(path, emits(outputs('gallery', true, 'other-revision')));
      const base = commit();
      const diagnostic = 'Unknown changed path: a\n::warning::line\r##[command]b%0A\x1b[31m\n';
      writeFileSync(
        path,
        `process.stderr.write(${JSON.stringify(diagnostic)});\n${emits(checkedOut)}`
      );
      const result = run(event, base);
      expect(result.status).toBe(0);
      expect(result.outputs).toBe(checkedOut);
      expect(result.stderr).toBe(
        'Consumer classifier: Unknown changed path\\u{3a} a\n' +
          'Consumer classifier: \\u{3a}\\u{3a}warning\\u{3a}\\u{3a}line\\u{d}##\\u{5b}command]b\\u{25}0A\\u{1b}\\u{5b}31m\n'
      );
    }
  );

  it.each(['converter', 'overlay', 'gallery'] as const)(
    'enables every %s gate when the trusted base or file is unavailable',
    (profile) => {
      const { commit, path, run } = fixture(profile);
      const base = commit();
      symlinkSync('placeholder.ts', path);
      const symlink = commit();
      rmSync(path);
      writeFileSync(path, emits(outputs(profile, false)));
      commit();
      for (const revision of ['HEAD', '0'.repeat(40), `${base}\n`, base, symlink]) {
        const result = run('pull_request', revision);
        expect(result.status).toBe(0);
        expect(result.outputs).toBe(outputs(profile, true, 'trusted-classifier-unavailable-full'));
      }
    }
  );

  it('fails on a trusted classifier that exits after writing a valid result', () => {
    const { commit, path, run } = fixture('gallery');
    writeFileSync(path, `${emits(outputs('gallery', false))}process.exitCode = 1;\n`);
    const base = commit();
    writeFileSync(path, emits(outputs('gallery', true)));
    commit();
    const result = run('merge_group', base);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Consumer classifier process failed');
    expect(result.outputs).toBe('');
  });

  const valid = outputs('gallery', false);
  it.each([
    ['missing', valid.replace('quality=false\n', '')],
    ['duplicate', `${valid}quality=true\n`],
    ['unexpected', `${valid}pinned_tools=false\n`],
    ['malformed', valid.replace('quality=false', 'quality false')],
    ['unterminated', valid.slice(0, -1)],
    ['incorrect boolean', valid.replace('quality=false', 'quality=False')],
    ['missing reason', valid.replace('reason=classified-1-files\n', '')],
    ['unsafe reason', valid.replace('classified-1-files', '::warning::unexpected')],
  ])('publishes nothing for %s output', (_label, stdout) => {
    const { commit, path, run } = fixture('gallery');
    writeFileSync(path, emits(stdout));
    const base = commit();
    const result = run('pull_request', base);
    expect(result.status).toBe(1);
    expect(result.outputs).toBe('');
    expect(result.stdout).toBe('');
  });

  it('rejects unsupported profiles without running the checked-out classifier', () => {
    const { commit, path, run } = fixture('gallery');
    writeFileSync(path, emits(outputs('gallery', true)));
    const base = commit();
    const result = run('push', base, { CLASSIFIER_PROFILE: path });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Expected a classifier profile');
    expect(result.outputs).toBe('');
  });
});
