#!/usr/bin/env node

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PKG_PATH = join(ROOT, 'package.json');
const LOCK_PATH = join(ROOT, 'package-lock.json');
const CHANGELOG_PATH = join(ROOT, 'CHANGELOG.md');

const MACOS_PLIST_PATH = join(ROOT, 'desktop', 'macos', 'Resources', 'Info.plist');
const MACOS_BUILD_SCRIPT = join(ROOT, 'desktop', 'macos', 'build.sh');
const MACOS_APP_PATH = join(ROOT, 'desktop', 'macos', 'build', 'Kebhom.app');

const ANDROID_DIR = join(ROOT, 'mobile', 'android');
const ANDROID_GRADLE_PATH = join(ANDROID_DIR, 'build.gradle');
const ANDROID_GRADLEW_PATH = join(ANDROID_DIR, 'gradlew');
const ANDROID_KEYSTORE_PROPS = join(ANDROID_DIR, 'keystore.properties');
const ANDROID_RELEASE_DIR = join(ANDROID_DIR, 'build', 'outputs', 'apk', 'release');
const ANDROID_RELEASE_SIGNED_APK = join(ANDROID_RELEASE_DIR, 'Kebhom-release.apk');
const ANDROID_RELEASE_UNSIGNED_APK = join(ANDROID_RELEASE_DIR, 'Kebhom-release-unsigned.apk');

const IOS_DIR = join(ROOT, 'mobile', 'ios');
const IOS_PROJECT_PATH = join(IOS_DIR, 'Kebhom.xcodeproj');
const IOS_PBXPROJ_PATH = join(IOS_PROJECT_PATH, 'project.pbxproj');

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const BUMP_TYPES = new Set(['patch', 'minor', 'major']);

function printHelp() {
  console.log(`
Kebhom Release Script (Web + macOS Desktop + Android + iOS)

การใช้งาน:
  npm run release -- <patch|minor|major|X.Y.Z> [options]

ตัวอย่าง:
  npm run release:dry -- 1.0.0
  npm run release -- 1.0.0 --github-release
  npm run release -- patch --github-release --web-only
  npm run release -- minor --no-push --no-ios

Options:
  --dry-run          จำลองการทำงานทั้งหมดโดยไม่แก้ไขไฟล์ ไม่ build ไม่ commit ไม่ tag และไม่ push
  --skip-checks      ข้าม typecheck, lint, test และ test:bundle
  --skip-build       ข้าม npm run build (Next.js)
  --web-only         ข้ามการ build แอป macOS, Android และ iOS ทั้งหมด
  --no-macos         ข้ามการ build แอป macOS Desktop (.zip)
  --no-android       ข้ามการ build แอป Android (.apk)
  --no-ios           ข้ามการ build แอป iOS (.ipa)
  --no-sync-native   ไม่อัปเดตเวอร์ชันในไฟล์ macOS/Android/iOS
  --no-push          สร้าง commit และ tag ในเครื่องเท่านั้น ไม่ push ขึ้น origin
  --github-release   สร้าง GitHub Release ด้วย gh CLI พร้อมแนบไฟล์ Desktop + Mobile ทั้งหมด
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
    withMacos: true,
    withAndroid: true,
    withIos: true,
    syncNative: true,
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
    } else if (arg === '--web-only') {
      options.withMacos = false;
      options.withAndroid = false;
      options.withIos = false;
    } else if (arg === '--with-macos') {
      options.withMacos = true;
    } else if (arg === '--no-macos') {
      options.withMacos = false;
    } else if (arg === '--no-android') {
      options.withAndroid = false;
    } else if (arg === '--no-ios') {
      options.withIos = false;
    } else if (arg === '--no-sync-native' || arg === '--no-sync-macos') {
      options.syncNative = false;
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

function runCapture(cmd, args, { allowFail = false, cwd = ROOT } = {}) {
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    if (allowFail) return '';
    const stderr = error?.stderr?.toString()?.trim();
    throw new Error(`คำสั่งล้มเหลว: ${cmd} ${args.join(' ')}${stderr ? `\n${stderr}` : ''}`);
  }
}

function runStep(label, cmd, args, { dryRun = false, cwd = ROOT, allowFail = false, env = null } = {}) {
  console.log(`\n▶ ${label}`);
  console.log(`  $ ${cmd} ${args.join(' ')}`);
  if (dryRun) {
    console.log('  [dry-run] ข้ามการรันจริง');
    return true;
  }
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: env ? { ...process.env, ...env } : process.env,
  });
  if (result.status !== 0) {
    if (allowFail) return false;
    throw new Error(`ขั้นตอน "${label}" ล้มเหลว (exit code ${result.status ?? 1})`);
  }
  return true;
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

function updateAndroidGradle(nextVersion) {
  const raw = readFileSync(ANDROID_GRADLE_PATH, 'utf8');
  let updated = raw.replace(/(versionName\s+['"])([^'"]+)(['"])/, `$1${nextVersion}$3`);

  const codeMatch = /(versionCode\s+)(\d+)/.exec(updated);
  const nextCode = codeMatch ? Number(codeMatch[2]) + 1 : 1;
  if (codeMatch) {
    updated = updated.replace(/(versionCode\s+)(\d+)/, `$1${nextCode}`);
  }

  writeFileSync(ANDROID_GRADLE_PATH, updated, 'utf8');
  return nextCode;
}

function updateIosPbxproj(nextVersion) {
  const raw = readFileSync(IOS_PBXPROJ_PATH, 'utf8');
  const buildMatch = /(CURRENT_PROJECT_VERSION\s*=\s*)(\d+);/.exec(raw);
  const nextBuild = buildMatch ? Number(buildMatch[2]) + 1 : 1;

  const updated = raw
    .replace(/(MARKETING_VERSION\s*=\s*)[^;]+;/g, `$1${nextVersion};`)
    .replace(/(CURRENT_PROJECT_VERSION\s*=\s*)\d+;/g, `$1${nextBuild};`);

  writeFileSync(IOS_PBXPROJ_PATH, updated, 'utf8');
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

function buildMacosArtifact(tagName, releaseDistDir, dryRun) {
  if (!existsSync(MACOS_BUILD_SCRIPT)) {
    console.log('\n⚠️  ไม่พบ desktop/macos/build.sh — ข้าม macOS');
    return [];
  }
  runStep('Build macOS Desktop App (Kebhom.app)', 'bash', [MACOS_BUILD_SCRIPT], { dryRun });
  const zipPath = join(releaseDistDir, `Kebhom-${tagName}-macos.zip`);
  runStep(
    'Package macOS Desktop Zip',
    'ditto',
    ['-c', '-k', '--sequesterRsrc', '--keepParent', MACOS_APP_PATH, zipPath],
    { dryRun },
  );
  return [{ label: 'macOS Desktop App (`.zip`)', path: zipPath }];
}

function ensureAndroidReleaseSigning(dryRun) {
  if (existsSync(ANDROID_KEYSTORE_PROPS) || process.env.KEBHOM_KEYSTORE_PATH) {
    return null;
  }
  const defaultDir = join(homedir(), '.kebhom');
  const keystorePath = join(defaultDir, 'android-release.jks');
  const env = {
    KEBHOM_KEYSTORE_PATH: keystorePath,
    KEBHOM_KEYSTORE_PASSWORD: 'kebhom-release-store',
    KEBHOM_KEY_ALIAS: 'kebhom',
    KEBHOM_KEY_PASSWORD: 'kebhom-release-store',
  };
  if (!dryRun && !existsSync(keystorePath)) {
    mkdirSync(defaultDir, { recursive: true });
    runStep('Generate Android release signing keystore', 'keytool', [
      '-genkeypair',
      '-v',
      '-keystore',
      keystorePath,
      '-alias',
      env.KEBHOM_KEY_ALIAS,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      env.KEBHOM_KEYSTORE_PASSWORD,
      '-keypass',
      env.KEBHOM_KEY_PASSWORD,
      '-dname',
      'CN=Kebhom, OU=Mobile, O=Kebhom, L=Bangkok, C=TH',
    ]);
  }
  return env;
}

function buildAndroidArtifacts(tagName, releaseDistDir, dryRun) {
  if (!existsSync(ANDROID_GRADLEW_PATH)) {
    console.log('\n⚠️  ไม่พบ mobile/android/gradlew — ข้าม Android');
    return [];
  }
  const signingEnv = ensureAndroidReleaseSigning(dryRun);
  runStep('Build Android Release APK', './gradlew', ['assembleRelease'], {
    dryRun,
    cwd: ANDROID_DIR,
    env: signingEnv,
  });

  const releaseDest = join(releaseDistDir, `Kebhom-${tagName}-android.apk`);

  if (dryRun) {
    return [{ label: 'Android App (`.apk` release)', path: releaseDest }];
  }

  if (existsSync(ANDROID_RELEASE_SIGNED_APK)) {
    copyFileSync(ANDROID_RELEASE_SIGNED_APK, releaseDest);
    return [{ label: 'Android App (`.apk` release)', path: releaseDest }];
  }
  if (existsSync(ANDROID_RELEASE_UNSIGNED_APK)) {
    const unsignedDest = join(releaseDistDir, `Kebhom-${tagName}-android-unsigned.apk`);
    copyFileSync(ANDROID_RELEASE_UNSIGNED_APK, unsignedDest);
    return [{ label: 'Android App (`.apk` release unsigned)', path: unsignedDest }];
  }

  return [];
}

function buildIosArtifact(tagName, releaseDistDir, dryRun) {
  if (!existsSync(IOS_PROJECT_PATH)) {
    console.log('\n⚠️  ไม่พบ mobile/ios/Kebhom.xcodeproj — ข้าม iOS');
    return [];
  }

  const ipaDest = join(releaseDistDir, `Kebhom-${tagName}-ios-unsigned.ipa`);
  const tmpIosOut = join(tmpdir(), `kebhom-ios-build-${tagName}`);
  const payloadDir = join(tmpIosOut, 'Payload');

  if (dryRun) {
    runStep(
      'Build iOS App (unsigned .ipa via xcodebuild)',
      'xcodebuild',
      [
        '-project',
        IOS_PROJECT_PATH,
        '-target',
        'Kebhom',
        '-configuration',
        'Release',
        '-sdk',
        'iphoneos',
        'CODE_SIGNING_ALLOWED=NO',
        'CODE_SIGNING_REQUIRED=NO',
        `CONFIGURATION_BUILD_DIR=${payloadDir}`,
        'build',
      ],
      { dryRun: true },
    );
    runStep('Package iOS .ipa', 'ditto', ['-c', '-k', '--keepParent', payloadDir, ipaDest], {
      dryRun: true,
    });
    return [{ label: 'iOS App (`.ipa` unsigned สำหรับ Sideload / Xcode)', path: ipaDest }];
  }

  rmSync(tmpIosOut, { recursive: true, force: true });
  mkdirSync(payloadDir, { recursive: true });

  const built = runStep(
    'Build iOS App (unsigned .ipa via xcodebuild)',
    'xcodebuild',
    [
      '-project',
      IOS_PROJECT_PATH,
      '-target',
      'Kebhom',
      '-configuration',
      'Release',
      '-sdk',
      'iphoneos',
      'CODE_SIGNING_ALLOWED=NO',
      'CODE_SIGNING_REQUIRED=NO',
      `CONFIGURATION_BUILD_DIR=${payloadDir}`,
      'build',
    ],
    { allowFail: true },
  );

  const builtAppPath = join(payloadDir, 'Kebhom.app');
  if (built && existsSync(builtAppPath)) {
    // Keep only Kebhom.app inside Payload before zipping to .ipa
    const cleanPayloadRoot = join(tmpIosOut, 'ipa_stage');
    const cleanPayload = join(cleanPayloadRoot, 'Payload');
    mkdirSync(cleanPayload, { recursive: true });
    runStep('Copy Kebhom.app to Payload', 'cp', ['-R', builtAppPath, join(cleanPayload, 'Kebhom.app')]);
    runStep('Package iOS .ipa', 'ditto', ['-c', '-k', '--keepParent', cleanPayload, ipaDest]);
    rmSync(tmpIosOut, { recursive: true, force: true });
    return [{ label: 'iOS App (`.ipa` unsigned สำหรับ Sideload / Xcode)', path: ipaDest }];
  }

  rmSync(tmpIosOut, { recursive: true, force: true });
  console.log('\n⚠️  ไม่สามารถ build iOS .ipa อัตโนมัติได้ — จะแพ็กโปรเจกต์ Xcode แทน');
  const projZip = join(releaseDistDir, `Kebhom-${tagName}-ios-xcode-project.zip`);
  runStep(
    'Package iOS Xcode Project Zip',
    'zip',
    ['-r', '-q', projZip, 'mobile/ios', '-x', 'mobile/ios/build/*', '*.DS_Store'],
  );
  return [{ label: 'iOS Xcode Project (`.zip` สำหรับเปิด build ใน Xcode)', path: projZip }];
}

function writeChecksums(releaseDistDir, artifacts, dryRun) {
  if (artifacts.length === 0) return null;
  const checksumPath = join(releaseDistDir, 'SHA256SUMS.txt');
  if (dryRun) {
    console.log(`\n▶ Generate SHA256SUMS.txt\n  [dry-run] ข้ามการสร้างจริง (${checksumPath})`);
    return checksumPath;
  }
  const lines = artifacts.map(({ path: filePath }) => {
    const out = runCapture('shasum', ['-a', '256', basename(filePath)], { cwd: releaseDistDir });
    return out;
  });
  writeFileSync(checksumPath, `${lines.join('\n')}\n`, 'utf8');
  return checksumPath;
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
  const releaseDistDir = join(ROOT, 'dist', 'release', tagName);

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
  const changelogSection = formatReleaseNotes(nextVersion, commits);

  const shouldSyncMacos = options.syncNative && existsSync(MACOS_PLIST_PATH);
  const shouldSyncAndroid = options.syncNative && existsSync(ANDROID_GRADLE_PATH);
  const shouldSyncIos = options.syncNative && existsSync(IOS_PBXPROJ_PATH);

  console.log('========================================');
  console.log(`Kebhom Release ${options.dryRun ? '(DRY RUN)' : ''}`);
  console.log('========================================');
  console.log(`Branch:        ${branch}`);
  console.log(`Current:       v${currentVersion}`);
  console.log(`Next:          ${tagName}`);
  console.log(`Previous tag:  ${lastTag || '(ยังไม่เคยมี tag)'}`);
  console.log(`Commits:       ${commits.length} รายการ`);
  console.log(
    `Sync versions: Web${shouldSyncMacos ? ' + macOS' : ''}${shouldSyncAndroid ? ' + Android' : ''}${shouldSyncIos ? ' + iOS' : ''}`,
  );
  console.log(
    `Build apps:    macOS=${options.withMacos ? 'ใช่' : 'ไม่'}, Android=${options.withAndroid ? 'ใช่' : 'ไม่'}, iOS=${options.withIos ? 'ใช่' : 'ไม่'}`,
  );
  console.log(`Output dir:    dist/release/${tagName}`);
  console.log(`Push origin:   ${options.push ? 'ใช่' : 'ไม่ (--no-push)'}`);
  console.log(`GitHub Release:${options.githubRelease ? ' ใช่ (gh CLI)' : ' ไม่'}`);

  if (dirtyStatus && options.dryRun) {
    console.log('\nหมายเหตุ: พบไฟล์ที่ยังไม่ commit ในเครื่อง (dry-run อนุญาตให้ดูตัวอย่างได้)');
  }

  if (!options.skipChecks) {
    runStep('Typecheck', 'npm', ['run', 'typecheck'], { dryRun: options.dryRun });
    runStep('Lint', 'npm', ['run', 'lint'], { dryRun: options.dryRun });
    runStep('Unit Tests', 'npm', ['run', 'test:unit'], { dryRun: options.dryRun });
  } else {
    console.log('\n⏭ ข้าม pre-release checks (--skip-checks)');
  }

  if (!options.skipBuild) {
    runStep('Next.js Production Build', 'npm', ['run', 'build'], { dryRun: options.dryRun });
    if (!options.dryRun) {
      runCapture('git', ['checkout', '--', 'next-env.d.ts'], { allowFail: true });
    }
    if (!options.skipChecks) {
      runStep('Widget Bundle Test', 'npm', ['run', 'test:bundle'], { dryRun: options.dryRun });
    }
  } else {
    console.log('\n⏭ ข้าม Next.js build (--skip-build)');
  }

  const filesToStage = ['package.json', 'CHANGELOG.md'];
  if (existsSync(LOCK_PATH)) filesToStage.push('package-lock.json');
  if (shouldSyncMacos) filesToStage.push('desktop/macos/Resources/Info.plist');
  if (shouldSyncAndroid) filesToStage.push('mobile/android/build.gradle');
  if (shouldSyncIos) filesToStage.push('mobile/ios/Kebhom.xcodeproj/project.pbxproj');

  console.log('\n▶ อัปเดตเวอร์ชันและ CHANGELOG.md');
  console.log(`  ไฟล์ที่จะแก้ไข: ${filesToStage.join(', ')}`);

  if (!options.dryRun) {
    updateJsonVersion(PKG_PATH, nextVersion);
    if (existsSync(LOCK_PATH)) {
      updateJsonVersion(LOCK_PATH, nextVersion, { isLockfile: true });
    }
    if (shouldSyncMacos) {
      const nextBuild = updateMacosPlist(nextVersion);
      console.log(`  อัปเดต macOS Info.plist -> ${nextVersion} (build ${nextBuild})`);
    }
    if (shouldSyncAndroid) {
      const nextCode = updateAndroidGradle(nextVersion);
      console.log(`  อัปเดต Android build.gradle -> ${nextVersion} (versionCode ${nextCode})`);
    }
    if (shouldSyncIos) {
      const nextBuild = updateIosPbxproj(nextVersion);
      console.log(`  อัปเดต iOS project.pbxproj -> ${nextVersion} (build ${nextBuild})`);
    }
    prependChangelog(changelogSection);
  } else {
    console.log('\n--- ตัวอย่าง Release Notes ---');
    console.log(changelogSection);
    console.log('------------------------------');
  }

  // Build Desktop & Mobile release artifacts into dist/release/vX.Y.Z/
  if (!options.dryRun && (options.withMacos || options.withAndroid || options.withIos)) {
    rmSync(releaseDistDir, { recursive: true, force: true });
    mkdirSync(releaseDistDir, { recursive: true });
  }

  const artifacts = [];
  if (options.withMacos) {
    artifacts.push(...buildMacosArtifact(tagName, releaseDistDir, options.dryRun));
  }
  if (options.withAndroid) {
    artifacts.push(...buildAndroidArtifacts(tagName, releaseDistDir, options.dryRun));
  }
  if (options.withIos) {
    artifacts.push(...buildIosArtifact(tagName, releaseDistDir, options.dryRun));
  }

  const checksumPath = writeChecksums(releaseDistDir, artifacts, options.dryRun);
  const uploadFiles = [...artifacts.map((a) => a.path), ...(checksumPath ? [checksumPath] : [])];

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
    console.log(
      `\n⏭ ข้ามการ push (--no-push) สามารถ push เองภายหลังด้วย:\n  git push origin ${branch} --follow-tags`,
    );
  }

  if (options.githubRelease) {
    if (!options.push && !options.dryRun) {
      throw new Error('ไม่สามารถใช้ --github-release ร่วมกับ --no-push ได้ เพราะต้อง push tag ขึ้น GitHub ก่อน');
    }

    const artifactSection =
      artifacts.length > 0
        ? `\n\n### Downloads\n${artifacts
            .map((a) => `- **${a.label}**: \`${basename(a.path)}\``)
            .join('\n')}\n- **Checksums**: \`SHA256SUMS.txt\``
        : '';
    const fullReleaseNotes = `${changelogSection}${artifactSection}\n`;

    const notesFile = join(tmpdir(), `kebhom-release-${tagName}.md`);
    const ghArgs = [
      'release',
      'create',
      tagName,
      '--title',
      `Kebhom ${tagName}`,
      '--notes-file',
      notesFile,
      ...uploadFiles,
    ];

    if (options.dryRun) {
      runStep('Create GitHub Release', 'gh', ghArgs, { dryRun: true });
    } else {
      runStep('Verify GitHub CLI auth', 'gh', ['auth', 'status']);
      writeFileSync(notesFile, fullReleaseNotes, 'utf8');
      try {
        runStep('Create GitHub Release', 'gh', ghArgs);
      } finally {
        rmSync(notesFile, { force: true });
      }
    }
  }

  if (artifacts.length > 0) {
    console.log(`\n📦 ไฟล์แอปที่เตรียมไว้ใน dist/release/${tagName}:`);
    for (const a of artifacts) {
      console.log(`   - ${basename(a.path)} (${a.label})`);
    }
    if (checksumPath) {
      console.log(`   - ${basename(checksumPath)}`);
    }
  }

  console.log(
    `\n${options.dryRun ? '✅ Dry-run เสร็จสมบูรณ์ (ยังไม่มีการเปลี่ยนแปลงจริง)' : `✅ Release ${tagName} เสร็จสมบูรณ์!`}`,
  );
}

try {
  main();
} catch (error) {
  console.error(`\n❌ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
