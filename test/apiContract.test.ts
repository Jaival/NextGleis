/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_TYPES_PATH = path.join(REPO_ROOT, 'types', 'index.ts');
const BACKEND_TYPES_PATH = path.join(REPO_ROOT, 'backend', 'types', 'index.ts');

const SHARED_DTOS = [
  'ServiceKind',
  'Notice',
  'DepartureRow',
  'ArrivalRow',
  'TripStop',
  'Trip',
  'StationSearchResult',
  'NearbyStop',
  'JourneyLeg',
  'Journey',
  'JourneyPage',
] as const;

const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noUncheckedIndexedAccess: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
  lib: ['lib.es5.d.ts'],
};

function exportedTypeNames(fileName: string, source: string): string[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.ES2022, true);
  const names: string[] = [];
  for (const stmt of sf.statements) {
    if (!ts.isTypeAliasDeclaration(stmt) && !ts.isInterfaceDeclaration(stmt)) continue;
    const isExported = stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (isExported) names.push(stmt.name.text);
  }
  return names;
}

function buildContractCheckSource(dtoNames: readonly string[]): string {
  const lines = [
    "import type * as App from './app';",
    "import type * as Backend from './backend';",
    '',
    'type Expand<T> = T extends readonly (infer Item)[]',
    '  ? Expand<Item>[]',
    '  : T extends object',
    '    ? { [K in keyof T]: Expand<T[K]> }',
    '    : T;',
    '',
    'type ExactEqual<A, B> =',
    '  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2',
    '    ? true',
    '    : false;',
    '',
    'type AssertEqual<T extends true> = T;',
    '',
  ];
  for (const name of dtoNames) {
    lines.push(
      `export type Check_${name} = AssertEqual<ExactEqual<Expand<App.${name}>, Expand<Backend.${name}>>>;`,
    );
  }
  return `${lines.join('\n')}\n`;
}

function verifyApiContract(
  appSource: string,
  backendSource: string,
  dtoNames: readonly string[] = SHARED_DTOS,
): string[] {
  const errors: string[] = [];

  const backendExports = exportedTypeNames('backend.ts', backendSource);
  const appExports = new Set(exportedTypeNames('app.ts', appSource));
  const expectedSet = new Set<string>(dtoNames);

  for (const name of backendExports) {
    if (!expectedSet.has(name)) {
      errors.push(`backend/types/index.ts exports "${name}" which is not listed in SHARED_DTOS`);
    }
  }
  for (const name of dtoNames) {
    if (!appExports.has(name)) {
      errors.push(`types/index.ts is missing exported DTO "${name}"`);
    }
    if (!backendExports.includes(name)) {
      errors.push(`backend/types/index.ts is missing exported DTO "${name}"`);
    }
  }
  if (errors.length > 0) return errors;

  const virtualDir = path.join(REPO_ROOT, '__api_contract_virtual__');
  const appFile = path.resolve(virtualDir, 'app.ts');
  const backendFile = path.resolve(virtualDir, 'backend.ts');
  const checkFile = path.resolve(virtualDir, 'check.ts');

  const virtualFiles = new Map<string, string>([
    [appFile, appSource],
    [backendFile, backendSource],
    [checkFile, buildContractCheckSource(dtoNames)],
  ]);

  const baseHost = ts.createCompilerHost(COMPILER_OPTIONS);
  const resolvedVirtualDir = path.resolve(virtualDir);
  const lookup = (fileName: string) => virtualFiles.get(path.resolve(fileName));

  const host: ts.CompilerHost = {
    ...baseHost,
    directoryExists: (dirName) =>
      path.resolve(dirName) === resolvedVirtualDir ||
      (baseHost.directoryExists?.(dirName) ?? false),
    fileExists: (fileName) => lookup(fileName) !== undefined || baseHost.fileExists(fileName),
    readFile: (fileName) => lookup(fileName) ?? baseHost.readFile(fileName),
    getSourceFile: (fileName, languageVersion, onError, shouldCreate) => {
      const content = lookup(fileName);
      if (content !== undefined) {
        return ts.createSourceFile(fileName, content, languageVersion, true);
      }
      return baseHost.getSourceFile(fileName, languageVersion, onError, shouldCreate);
    },
  };

  const program = ts.createProgram([appFile, backendFile, checkFile], COMPILER_OPTIONS, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);

  for (const diagnostic of diagnostics) {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
    if (diagnostic.file && diagnostic.start !== undefined) {
      const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
      const lineText = diagnostic.file.text.split(/\r?\n/)[line] ?? '';
      errors.push(
        `${path.basename(diagnostic.file.fileName)}:${line + 1}: ${message} (${lineText.trim()})`,
      );
    } else {
      errors.push(message);
    }
  }

  return errors;
}

describe('API DTO contract alignment', () => {
  const appSource = readFileSync(APP_TYPES_PATH, 'utf8');
  const backendSource = readFileSync(BACKEND_TYPES_PATH, 'utf8');

  it('keeps shared DTOs in types/index.ts and backend/types/index.ts structurally identical', () => {
    const errors = verifyApiContract(appSource, backendSource);
    assert.deepEqual(errors, []);
  });

  it('detects optional field drift on a DTO', () => {
    const driftedBackend = backendSource.replace(
      'tripId?: string;\n};',
      'tripId?: string;\n  extraField?: string;\n};',
    );
    assert.notEqual(driftedBackend, backendSource);
    const errors = verifyApiContract(appSource, driftedBackend);
    assert.ok(errors.length > 0, 'expected optional field drift to fail contract check');
    assert.ok(
      errors.some((e) => e.includes('Check_DepartureRow')),
      `expected DepartureRow failure, got: ${errors.join('; ')}`,
    );
  });

  it('detects union member drift on ServiceKind', () => {
    const driftedBackend = backendSource.replace(
      "export type ServiceKind = 'db' | 'rail' | 'transit';",
      "export type ServiceKind = 'db' | 'rail' | 'transit' | 'ferry';",
    );
    const errors = verifyApiContract(appSource, driftedBackend);
    assert.ok(errors.length > 0, 'expected union drift to fail contract check');
    assert.ok(
      errors.some((e) => e.includes('Check_ServiceKind')),
      `expected ServiceKind failure, got: ${errors.join('; ')}`,
    );
  });

  it('detects unguarded new exported types in backend/types/index.ts', () => {
    const driftedBackend = `${backendSource}\nexport type UnlistedDto = { ok: boolean };\n`;
    const errors = verifyApiContract(appSource, driftedBackend);
    assert.ok(
      errors.some((e) => e.includes('UnlistedDto')),
      `expected unlisted DTO failure, got: ${errors.join('; ')}`,
    );
  });
});
