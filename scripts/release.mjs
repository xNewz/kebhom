#!/usr/bin/env node

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PKG_PATH = join(ROOT, 'package.json');
const LOCK_PATH = join(ROOT, 'package-lock.json');
const CHANGELOG_PATH = join(ROOT, 'CHANGELOG.md');
const MACOS_PLIST_PATH = join(ROOT, 'desktop', 'macos', 'Resources', 'Info.plist');
const MACOS_BUILD_SCRIPT = join(ROOT, 'desktop', 'macos', 'build.sh');
const MACOS_APP_PATH = join(ROOT, 'desktop', 'macos', 'build', 'Kebhom.app');
const RELEASE_DIST_DIR = join(ROOT, 'desktop', 'macos', 'build', 'release');

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const BUMP_TYPES = new Set(['patch', 'minor', 'major']);

function printHelp() {
  console.log(`
Kebhom Release Script

การใช้งาน:
  npm run release -- <patch|minor|major|X.Y.Z> [options]

ตัวอย่าง:
  npm run release -- patch --dry-run
  npm run release -- 1.0.0 --no-push
  npm run release -- minor --github-release
  npm run release -- 1.1.0 --with-macos --github-release

Options:
  --dry-run          จำลองการทำงานทั้งหมดโดยไม่แก้ไขไฟล์ ไม่ commit ไม่ tag และไม่ push
  --skip-checks      ข้าม typecheck, lint, test และ test:bundle
  --skip-build       ข้าม npm run build
  --with-macos       build แอป macOS (Kebhom.app) และแพ็กไฟล์ .zip สำหรับแนบ release
  --no-sync-macos    ไม่อัปเดตเวอร์ชันใน desktop/macos/Resources/Info.plist
  --no-push          สร้าง commit และ tag ในเครื่องเท่านั้น ไม่ push ขึ้น origin
  --github-release   สร้าง GitHub Release ด้วย gh CLI (ต้อง login gh แล้ว)
  --allow-dirty      อนุญาตให้รันแม้มีไฟล์ที่ยังไม่ commit
  --allow-branch     อนุญาตให้ release จาก branch อื่นที่ไม่ใช่ main
  -h, --help         แสดงวิธีใช้งานนี้
`.trim());
}

function parseArgs(argv) {
  const options = {
    target: null,
    dryRun: false,
    skipChecks: false,
    skipBuild: false,
    withMacos: false,
    syncMacos: true,
    push: true,
    githubRelease: false,
    allowDirty: false,
    allowBranch: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--skip-checks') {
      options.skipChecks = true;
    } else if (arg === '--skip-build') {
      options.skipBuild = true;
    } else if (arg === '--with-macos') {
      options.withMacos = true;
    } else if (arg === '--no-sync-macos') {
      options.syncMacos = false;
    } else if (arg === '--no-push') {
      options.push = false;
    } else if (arg === '--github-release') {
      options.githubRelease = true;
    } else if (arg === '--allow-dirty') {
      options.allowDirty = true;
    } else if (arg === '--allow-branch') {
      options.allowBranch = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`ไม่รู้จัก option: ${arg}`);
    } else if (!options.target) {
      options.target = arg;
    } else {
      throw new Error(`ระบุ argument เกินกว่าที่รองรับ: ${arg}`);
    }
  }

  return options;
}

function runCapture(cmd, args, { allowFail = false } = {}) {
  try {
    return execFileSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    if (allowFail) return '';
    const stderr = error?.stderr?.toString()?.trim();
    throw new Error(`คำสั่งล้มเหลว: ${cmd} ${args.join(' ')}${stderr ? `\n${stderr}` : ''}`);
  }
}

function runStep(label, cmd, args, { dryRun = false } = {}) {
  console.log(`\n▶ ${label}`);
  console.log(`  $ ${cmd} ${args.join(' ')}`);
  if (dryRun) {
    console.log('  [dry-run] ข้ามการรันจริง');
    return;
  }
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    throw new Error(`ขั้นตอน "${label}" ล้มเหลว (exit code ${result.status ?? 1})`);
  }
}

function resolveNextVersion(currentVersion, target) {
  if (!target) {
    throw new Error('กรุณาระบุเวอร์ชัน เช่น patch, minor, major หรือเลขเวอร์ชัน เช่น 1.0.0');
  }

  if (BUMP_TYPES.has(target)) {
    const match = SEMVER_RE.exec(currentVersion);
    if (!match) {
      throw new Error(`เวอร์ชันปัจจุบันใน package.json ไม่ถูกต้อง: ${currentVersion}`);
    }
    let major = Number(match[1]);
    let minor = Number(match[2]);
    let patch = Number(match[3]);

    if (target === 'major') {
      major += 1;
      minor = 0;
      patch = 0;
    } else if (target === 'minor') {
      minor += 1;
      patch = 0;
    } else {
      patch += 1;
    }
    return `${major}.${minor}.${patch}`;
  }

  if (!SEMVER_RE.test(target)) {
    throw new Error(`รูปแบบเวอร์ชันไม่ถูกต้อง: "${target}" (ต้องเป็น patch | minor | major | X.Y.Z)`);
  }

  return target.replace(/^v/, '');
}

function getLatestTag() {
  return runCapture('git', ['describe', '--tags', '--abbrev=0'], { allowFail: true });
}

function collectCommits(sinceTag) {
  const range = sinceTag ? `${sinceTag}..HEAD` : 'HEAD';
  const raw = runCapture('git', ['log', range, '--pretty=format:%h%x09%s'], { allowFail: true });
  if (!raw) return [];
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, ...subjectParts] = line.split('\t');
      return { hash, subject: subjectParts.join('\t').trim() };
    })
    .filter(({ subject }) => !subject.startsWith('chore(release):'));
}

function formatReleaseNotes(version, commits) {
  const today = new Date().toISOString().slice(0, 10);
  const groups = {
    Features: [],
    'Bug Fixes': [],
    Improvements: [],
    Documentation: [],
    'Other Changes': [],
  };

  for (const commit of commits) {
    const entry = `- ${commit.subject} (\`${commit.hash}\`)`;
    if (/^feat(\(.+\))?:/i.test(commit.subject)) {
      groups.Features.push(entry);
    } else if (/^fix(\(.+\))?:/i.test(commit.subject)) {
      groups['Bug Fixes'].push(entry);
    } else if (/^(refactor|perf)(\(.+\))?:/i.test(commit.subject)) {
      groups.Improvements.push(entry);
    } else if (/^docs(\(.+\))?:/i.test(commit.subject)) {
      groups.Documentation.push(entry);
    } else {
      groups['Other Changes'].push(entry);
    }
  }

  const sections = [];
  for (const [title, items] of Object.entries(groups)) {
    if (items.length > 0) {
      sections.push(`### ${title}\n${items.join('\n')}`);
    }
  }

  if (sections.length === 0) {
    sections.push('- Maintenance release');
  }

  return `## v${version} (${today})\n\n${sections.join('\n\n')}`;
}

function updateJsonVersion(filePath, nextVersion, { isLockfile = false } = {}) {
  const data = JSON.parse(readFileSync(filePath, 'utf8'));
  data.version = nextVersion;
  if (isLockfile && data.packages && data.packages['']) {
    data.packages[''].version = nextVersion;
  }
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function updateMacosPlist(nextVersion) {
  const raw = readFileSync(MACOS_PLIST_PATH, 'utf8');
  let updated = raw.replace(
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)([^<]*)(<\/string>)/,
    `$1${nextVersion}$3`,
  );

  const buildMatch = /(<key>CFBundleVersion<\/key>\s*<string>)(\d+)(<\/string>)/.exec(updated);
  const nextBuild = buildMatch ? Number(buildMatch[2]) + 1 : 1;
  if (buildMatch) {
    updated = updated.replace(
      /(<key>CFBundleVersion<\/key>\s*<string>)(\d+)(<\/string>)/,
      `$1${nextBuild}$3`,
    );
  }

  writeFileSync(MACOS_PLIST_PATH, updated, 'utf8');
  return nextBuild;
}

function prependChangelog(section) {
  const header = '# Changelog\n\nบันทึกการเปลี่ยนแปลงทั้งหมดของ Kebhom\n';
  if (!existsSync(CHANGELOG_PATH)) {
    writeFileSync(CHANGELOG_PATH, `${header}\n${section}\n`, 'utf8');
    return;
  }

  const existing = readFileSync(CHANGELOG_PATH, 'utf8');
  const firstReleaseIdx = existing.search(/^##\s+/m);
  if (firstReleaseIdx === -1) {
    writeFileSync(CHANGELOG_PATH, `${existing.trimEnd()}\n\n${section}\n`, 'utf8');
    return;
  }

  const prefix = existing.slice(0, firstReleaseIdx).trimEnd();
  const rest = existing.slice(firstReleaseIdx).trimStart();
  writeFileSync(CHANGELOG_PATH, `${prefix}\n\n${section}\n\n${rest}`, 'utf8');
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const pkg = JSON.parse(readFileSync(PKG_PATH, 'utf8'));
  const currentVersion = pkg.version || '0.0.0';
  const nextVersion = resolveNextVersion(currentVersion, options.target);
  const tagName = `v${nextVersion}`;

  if (nextVersion === currentVersion) {
    throw new Error(`เวอร์ชันใหม่ (${nextVersion}) ซ้ำกับเวอร์ชันปัจจุบัน`);
  }

  const branch = runCapture('git', ['branch', '--show-current']);
  const ignoredDirtyFiles = new Set(['next-env.d.ts']);
  const dirtyLines = runCapture('git', ['status', '--porcelain'])
    .split('\n')
    .filter(Boolean)
    .filter((line) => !ignoredDirtyFiles.has(line.replace(/^\s*[A-Z?!]{1,2}\s+/, '').trim()));
  const dirtyStatus = dirtyLines.join('\n');
  const existingTag = runCapture('git', ['tag', '-l', tagName]);

  if (!options.dryRun && !options.allowDirty && dirtyStatus) {
    throw new Error(
      `มีไฟล์ที่ยังไม่ commit ใน working tree:\n${dirtyStatus}\nกรุณา commit หรือ stash ก่อน (หรือใช้ --allow-dirty)`,
    );
  }

  if (!options.dryRun && !options.allowBranch && branch !== 'main') {
    throw new Error(
      `กำลังอยู่บน branch "${branch}" (ปกติควร release จาก "main" หรือใช้ --allow-branch เพื่อข้ามการตรวจ)`,
    );
  }

  if (existingTag === tagName) {
    throw new Error(`Tag ${tagName} มีอยู่แล้วใน repository`);
  }

  const lastTag = getLatestTag();
  const commits = collectCommits(lastTag);
  const releaseNotes = formatReleaseNotes(nextVersion, commits);
  const shouldSyncMacos = options.syncMacos && existsSync(MACOS_PLIST_PATH);

  console.log('========================================');
  console.log(`Kebhom Release ${options.dryRun ? '(DRY RUN)' : ''}`);
  console.log('========================================');
  console.log(`Branch:        ${branch}`);
  console.log(`Current:       v${currentVersion}`);
  console.log(`Next:          ${tagName}`);
  console.log(`Previous tag:  ${lastTag || '(ยังไม่เคยมี tag)'}`);
  console.log(`Commits:       ${commits.length} รายการ`);
  console.log(`Sync macOS:    ${shouldSyncMacos ? 'ใช่ (Info.plist)' : 'ไม่'}`);
  console.log(`Build macOS:   ${options.withMacos ? 'ใช่ (Kebhom.app + .zip)' : 'ไม่'}`);
  console.log(`Push origin:   ${options.push ? 'ใช่' : 'ไม่ (--no-push)'}`);
  console.log(`GitHub Release:${options.githubRelease ? ' ใช่ (gh CLI)' : ' ไม่'}`);

  if (dirtyStatus && options.dryRun) {
    console.log('\nหมายเหตุ: พบไฟล์ที่ยังไม่ commit ในเครื่อง (dry-run อนุญาตให้ดูตัวอย่างได้)');
  }

  if (!options.skipChecks) {
    runStep('Typecheck', 'npm', ['run', 'typecheck'], { dryRun: options.dryRun });
    runStep('Lint', 'npm', ['run', 'lint'], { dryRun: options.dryRun });
    runStep('Unit Tests', 'npm', ['run', 'test'], { dryRun: options.dryRun });
    runStep('Widget Bundle Test', 'npm', ['run', 'test:bundle'], { dryRun: options.dryRun });
  } else {
    console.log('\n⏭ ข้าม pre-release checks (--skip-checks)');
  }

  if (!options.skipBuild) {
    runStep('Next.js Production Build', 'npm', ['run', 'build'], { dryRun: options.dryRun });
    if (!options.dryRun) {
      runCapture('git', ['checkout', '--', 'next-env.d.ts'], { allowFail: true });
    }
  } else {
    console.log('\n⏭ ข้าม Next.js build (--skip-build)');
  }

  const filesToStage = ['package.json', 'CHANGELOG.md'];
  if (existsSync(LOCK_PATH)) {
    filesToStage.push('package-lock.json');
  }
  if (shouldSyncMacos) {
    filesToStage.push('desktop/macos/Resources/Info.plist');
  }

  console.log('\n▶ อัปเดตเวอร์ชันและ CHANGELOG.md');
  console.log(`  ไฟล์ที่จะแก้ไข: ${filesToStage.join(', ')}`);

  if (!options.dryRun) {
    updateJsonVersion(PKG_PATH, nextVersion);
    if (existsSync(LOCK_PATH)) {
      updateJsonVersion(LOCK_PATH, nextVersion, { isLockfile: true });
    }
    if (shouldSyncMacos) {
      const nextBuild = updateMacosPlist(nextVersion);
      console.log(`  อัปเดต Info.plist -> ${nextVersion} (build ${nextBuild})`);
    }
    prependChangelog(releaseNotes);
  } else {
    console.log('\n--- ตัวอย่าง Release Notes ---');
    console.log(releaseNotes);
    console.log('------------------------------');
  }

  let macosZipPath = null;
  if (options.withMacos) {
    if (!existsSync(MACOS_BUILD_SCRIPT)) {
      throw new Error('ไม่พบ desktop/macos/build.sh');
    }
    runStep('Build macOS App', 'bash', [MACOS_BUILD_SCRIPT], { dryRun: options.dryRun });
    macosZipPath = join(RELEASE_DIST_DIR, `Kebhom-${tagName}-macos.zip`);
    if (!options.dryRun) {
      mkdirSync(RELEASE_DIST_DIR, { recursive: true });
    }
    runStep(
      'Package macOS Zip',
      'ditto',
      ['-c', '-k', '--sequesterRsrc', '--keepParent', MACOS_APP_PATH, macosZipPath],
      { dryRun: options.dryRun },
    );
  }

  runStep('Stage release files', 'git', ['add', ...filesToStage], { dryRun: options.dryRun });
  runStep('Commit release', 'git', ['commit', '-m', `chore(release): ${tagName}`], {
    dryRun: options.dryRun,
  });
  runStep('Create annotated tag', 'git', ['tag', '-a', tagName, '-m', `Release ${tagName}`], {
    dryRun: options.dryRun,
  });

  if (options.push) {
    runStep('Push commit & tag to origin', 'git', ['push', 'origin', branch, '--follow-tags'], {
      dryRun: options.dryRun,
    });
  } else {
    console.log(`\n⏭ ข้ามการ push (--no-push) สามารถ push เองภายหลังด้วย:\n  git push origin ${branch} --follow-tags`);
  }

  if (options.githubRelease) {
    if (!options.push && !options.dryRun) {
      throw new Error('ไม่สามารถใช้ --github-release ร่วมกับ --no-push ได้ เพราะต้อง push tag ขึ้น GitHub ก่อน');
    }
    const notesFile = join(tmpdir(), `kebhom-release-${tagName}.md`);
    const ghArgs = ['release', 'create', tagName, '--title', `Kebhom ${tagName}`, '--notes-file', notesFile];
    if (macosZipPath) {
      ghArgs.push(macosZipPath);
    }

    if (options.dryRun) {
      runStep('Create GitHub Release', 'gh', ghArgs, { dryRun: true });
    } else {
      runStep('Verify GitHub CLI auth', 'gh', ['auth', 'status']);
      writeFileSync(notesFile, `${releaseNotes}\n`, 'utf8');
      try {
        runStep('Create GitHub Release', 'gh', ghArgs);
      } finally {
        rmSync(notesFile, { force: true });
      }
    }
  }

  console.log(`\n${options.dryRun ? '✅ Dry-run เสร็จสมบูรณ์ (ยังไม่มีการเปลี่ยนแปลงจริง)' : `✅ Release ${tagName} เสร็จสมบูรณ์!`}`);
}

try {
  main();
} catch (error) {
  console.error(`\n❌ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
