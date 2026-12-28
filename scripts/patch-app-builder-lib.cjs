/**
 * Correctif local pour app-builder-lib (electron-builder 26.18.x).
 *
 * Deux défauts NSIS connus (electron-userland/electron-builder#10721) :
 * 1. Les macros isUpdated / isForceRun / ... appellent StdUtils.TestParameter.
 *    StdUtils 1.14 libère la table argv de msvcrt au déchargement du plugin et
 *    termine l'installateur ou le désinstalleur avec 0xC0000374.
 * 2. Lors d'une mise à jour, l'ancien désinstalleur peut avoir retiré les fichiers
 *    puis planter avec 0xC0000374. L'installateur doit alors continuer.
 *
 * Le script est idempotent et lancé par postinstall.
 */
const fs = require('node:fs');
const path = require('node:path');

const MARK_FLAGS = 'NEXUS-01 patch';
const MARK_UNINSTALL = 'Correctif NEXUS-01';

function patchFlags(file) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes(MARK_FLAGS)) {
    console.log('[patch-app-builder-lib] flags NSIS déjà corrigées.');
    return false;
  }
  const start = source.indexOf('    flags(flags) {');
  const end = source.indexOf('\n    build() {', start);
  if (start < 0 || end < 0) {
    console.warn('[patch-app-builder-lib] méthode flags introuvable, ignorée.');
    return false;
  }
  const replacement = [
    '    flags(flags) {',
    `        // ${MARK_FLAGS}: flags lues dans $CMDLINE, sans StdUtils.TestParameter.`,
    '        this.lines.push([',
    "            '!include \"LogicLib.nsh\"',",
    "            'Var /GLOBAL NexusCmdFlagResult',",
    "            '!ifdef BUILD_UNINSTALLER',",
    "            'Function un.NexusCmdFlagPresent',",
    "            '!else',",
    "            'Function NexusCmdFlagPresent',",
    "            '!endif',",
    "            '  Exch $0',",
    "            '  Push $1',",
    "            '  Push $2',",
    "            '  Push $3',",
    "            '  Push $4',",
    "            '  Push $5',",
    "            '  Push $6',",
    "            '  Push $7',",
    "            '  StrCpy $NexusCmdFlagResult \"false\"',",
    "            '  StrCpy $2 \" $CMDLINE \"',",
    "            '  StrLen $6 $2',",
    "            '  StrCpy $4 0',",
    "            '  nexus_flag_prefix_loop:',",
    "            '    StrCpy $3 \" /$0 \"',",
    "            '    StrCmp $4 0 +2',",
    "            '    StrCpy $3 \" --$0 \"',",
    "            '    StrLen $7 $3',",
    "            '    StrCpy $1 0',",
    "            '  nexus_flag_scan_loop:',",
    "            '    StrCpy $5 $2 $7 $1',",
    "            '    StrCmp $5 $3 nexus_flag_found',",
    "            '    IntOp $1 $1 + 1',",
    "            '    StrCmp $1 $6 nexus_flag_next_prefix',",
    "            '    Goto nexus_flag_scan_loop',",
    "            '  nexus_flag_next_prefix:',",
    "            '    IntOp $4 $4 + 1',",
    "            '    StrCmp $4 2 nexus_flag_done',",
    "            '    Goto nexus_flag_prefix_loop',",
    "            '  nexus_flag_found:',",
    "            '    StrCpy $NexusCmdFlagResult \"true\"',",
    "            '  nexus_flag_done:',",
    "            '    Pop $7',",
    "            '    Pop $6',",
    "            '    Pop $5',",
    "            '    Pop $4',",
    "            '    Pop $3',",
    "            '    Pop $2',",
    "            '    Pop $1',",
    "            '    Pop $0',",
    "            '    Return',",
    "            'FunctionEnd',",
    "            '',",
    "        ].join('\\n'));",
    '        for (const flagName of flags) {',
    "            const variableName = getVarNameForFlag(flagName).replace(/[-]+(\\w|$)/g, (m, p1) => p1.toUpperCase());",
    '            this.lines.push([',
    '                `!macro _${variableName} _a _b _t _f`,',
    '                `  Push "${flagName}"`,',
    "                '!ifdef BUILD_UNINSTALLER',",
    "                '  Call un.NexusCmdFlagPresent',",
    "                '!else',",
    "                '  Call NexusCmdFlagPresent',",
    "                '!endif',",
    "                '  StrCpy $R9 $NexusCmdFlagResult',",
    "                '  StrCmp \"$R9\" \"true\" `\\${_t}` `\\${_f}`',",
    "                '!macroend',",
    "                '!define ' + variableName + ' ' + String.fromCharCode(96) + '\"\" ' + variableName + ' \"\"' + String.fromCharCode(96),",
    "                '',",
    "            ].join('\\n'));",
    '        }',
    '    }',
  ].join('\n');
  source = `${source.slice(0, start)}${replacement}${source.slice(end)}`;
  fs.writeFileSync(file, source, 'utf8');
  console.log('[patch-app-builder-lib] flags NSIS corrigées.');
  return true;
}

function patchUninstall(file) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes(MARK_UNINSTALL)) {
    console.log('[patch-app-builder-lib] reprise après ancien désinstalleur déjà corrigée.');
    return false;
  }
  const target = [
    '    CheckResult:',
    '      ${if} $R0 == 0',
    '        Return',
    '      ${endIf}',
    '',
    '    Sleep 1000',
  ].join('\n');
  if (!source.includes(target)) {
    console.warn('[patch-app-builder-lib] bloc CheckResult introuvable, ignoré.');
    return false;
  }
  const replacement = [
    '    CheckResult:',
    '      ${if} $R0 == 0',
    '        Return',
    '      ${endIf}',
    '      # Correctif NEXUS-01 : StdUtils 1.14 fait planter l\'ancien desinstalleur',
    '      # avec 0xC0000374 apres avoir retire les fichiers. Si l\'executable a',
    '      # disparu, la desinstallation est terminee.',
    '      ${if} $R0 == -1073740940',
    '        ${ifNot} ${FileExists} "$appExe"',
    '          Return',
    '        ${endIf}',
    '      ${endIf}',
    '',
    '    Sleep 1000',
  ].join('\n');
  source = source.replace(target, replacement);
  fs.writeFileSync(file, source, 'utf8');
  console.log('[patch-app-builder-lib] reprise après ancien désinstalleur corrigée.');
  return true;
}

function patchPortableFlags(file) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes('NEXUS-01 patch: portable')) {
    console.log('[patch-app-builder-lib] flags du portable déjà corrigées.');
    return false;
  }
  const target = '        scriptGenerator.flags(["updated", "force-run", "keep-shortcuts", "no-desktop-shortcut", "delete-app-data", "allusers", "currentuser"]);';
  if (!source.includes(target)) {
    console.warn('[patch-app-builder-lib] appel flags introuvable, ignoré.');
    return false;
  }
  const replacement = [
    "        // NEXUS-01 patch: portable n'utilise pas les flags (évite le warning 6010).",
    '        if (!this.isPortable) {',
    '            scriptGenerator.flags(["updated", "force-run", "keep-shortcuts", "no-desktop-shortcut", "delete-app-data", "allusers", "currentuser"]);',
    '        }',
  ].join('\n');
  source = source.replace(target, replacement);
  fs.writeFileSync(file, source, 'utf8');
  console.log('[patch-app-builder-lib] flags du portable corrigées.');
  return true;
}

function main() {
  let root;
  try {
    root = path.dirname(require.resolve('app-builder-lib/package.json'));
  } catch {
    console.log('[patch-app-builder-lib] app-builder-lib absent, ignoré.');
    return;
  }
  const generator = path.join(root, 'out', 'targets', 'nsis', 'nsisScriptGenerator.js');
  const installerUtil = path.join(root, 'templates', 'nsis', 'include', 'installUtil.nsh');
  const nsisTarget = path.join(root, 'out', 'targets', 'nsis', 'NsisTarget.js');
  let changed = false;
  if (fs.existsSync(generator)) changed = patchFlags(generator) || changed;
  if (fs.existsSync(installerUtil)) changed = patchUninstall(installerUtil) || changed;
  if (fs.existsSync(nsisTarget)) changed = patchPortableFlags(nsisTarget) || changed;
  if (!changed) console.log('[patch-app-builder-lib] rien à modifier.');
}

main();
