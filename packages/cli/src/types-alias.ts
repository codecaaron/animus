import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import {
  parseSync,
  rawTransferSupported,
  Visitor,
  visitorKeys,
} from 'oxc-parser';

import { UsageFailure } from './build';
import { isRelativeSpecifier, toPosix } from './types-resolve';

import type { TextEdit } from './types-map';
import type { ModuleIdentities } from './types-resolve';
import type {
  Comment,
  Declaration,
  Node,
  ParamPattern,
  ParserOptions,
  Program,
  PropertyKey,
  TSImportType,
  TSImportTypeQualifier,
  TSIntersectionType,
  TSLiteral,
  TSSignature,
  TSTupleElement,
  TSType,
  TSTypeAnnotation,
  TSTypeLiteral,
  TSTypeName,
  TSTypeParameterDeclaration,
  TSTypeParameterInstantiation,
} from 'oxc-parser';

export const ALIAS_HELPER_FILE = '__animus_registry__.d.ts';

const SYSTEM_PACKAGE = '@animus-ui/react';
const CORE_PACKAGE = '@animus-ui/core';
const SYSTEM_TYPES = new Set(['SystemInstance', 'SealedSystemInstance']);
const REGISTRY_MEMBERS = [
  ['PR', 'propRegistry'],
  ['GR', 'groupRegistry'],
] as const;

type RegistryMember = (typeof REGISTRY_MEMBERS)[number][1];

export interface RegistryAlias {
  name: string;
  anchorSpecifier: string;
  anchorExport: string;
  member: RegistryMember;
  tokens: readonly string[];
}

export interface SkippedAnchor {
  file: string;
  anchorExport: string;
  reason: string;
}

export interface AliasReplacement {
  start: number;
  end: number;
  alias: RegistryAlias;
  usesFileBindings: boolean;
}

class FileScope {
  readonly bindings = new Map<string, string | null>();
  #systemModule: string | null | undefined;

  constructor(
    readonly file: string,
    program: Program,
    readonly identities: ModuleIdentities
  ) {
    for (const statement of program.body) {
      if (statement.type === 'ImportDeclaration') {
        const target = identities.identify(statement.source.value, file);
        for (const specifier of statement.specifiers) {
          const imported =
            specifier.type === 'ImportSpecifier'
              ? moduleExportName(specifier.imported)
              : specifier.type === 'ImportDefaultSpecifier'
                ? 'default'
                : '*';
          this.bindings.set(
            specifier.local.name,
            target === null ? null : `${target}#${imported}`
          );
        }
      } else if (statement.type === 'ExportNamedDeclaration') {
        if (statement.declaration !== null)
          this.#declare(statement.declaration);
      } else if (statement.type === 'ExportDefaultDeclaration') {
        const declaration = statement.declaration;
        if (
          (declaration.type === 'FunctionDeclaration' ||
            declaration.type === 'TSDeclareFunction' ||
            declaration.type === 'ClassDeclaration' ||
            declaration.type === 'TSInterfaceDeclaration') &&
          declaration.id !== null
        ) {
          this.#local(declaration.id.name);
        }
      } else if (statement.type === 'TSImportEqualsDeclaration') {
        this.#importEquals(statement);
      } else if (isDeclaration(statement)) {
        this.#declare(statement);
      }
    }
  }

  get systemModule(): string | null {
    if (this.#systemModule === undefined) {
      const system = this.identities.locatePackage(
        SYSTEM_PACKAGE,
        dirname(this.file)
      );
      this.#systemModule =
        system === null || system.name !== SYSTEM_PACKAGE
          ? null
          : this.identities.identify(SYSTEM_PACKAGE, this.file);
    }
    return this.#systemModule;
  }

  #local(name: string): void {
    this.bindings.set(name, `local:${this.file}#${name}`);
  }

  #importEquals(
    statement: Extract<Declaration, { type: 'TSImportEqualsDeclaration' }>
  ): void {
    const moduleReference = statement.moduleReference;
    if (moduleReference.type !== 'TSExternalModuleReference') {
      this.#local(statement.id.name);
      return;
    }
    const target = this.identities.identify(
      moduleReference.expression.value,
      this.file
    );
    this.bindings.set(
      statement.id.name,
      target === null ? null : `${target}#=`
    );
  }

  #declare(declaration: Declaration): void {
    switch (declaration.type) {
      case 'VariableDeclaration':
        for (const declarator of declaration.declarations) {
          if (declarator.id.type === 'Identifier') {
            this.#local(declarator.id.name);
          }
        }
        return;
      case 'TSModuleDeclaration':
        if (
          declaration.id.type === 'Identifier' &&
          declaration.kind !== 'global'
        ) {
          this.#local(declaration.id.name);
        }
        return;
      case 'TSImportEqualsDeclaration':
        this.#importEquals(declaration);
        return;
      default:
        if (declaration.id !== null) this.#local(declaration.id.name);
    }
  }
}

function isDeclaration(
  statement: Program['body'][number]
): statement is Declaration {
  switch (statement.type) {
    case 'VariableDeclaration':
    case 'FunctionDeclaration':
    case 'TSDeclareFunction':
    case 'ClassDeclaration':
    case 'TSTypeAliasDeclaration':
    case 'TSInterfaceDeclaration':
    case 'TSEnumDeclaration':
    case 'TSModuleDeclaration':
      return true;
    default:
      return false;
  }
}

function isAugmentation(
  statement: Program['body'][number]
): statement is Extract<Declaration, { type: 'TSModuleDeclaration' }> {
  return (
    statement.type === 'TSModuleDeclaration' &&
    (statement.kind === 'global' || statement.id.type === 'Literal')
  );
}

type ExportStatement = Extract<
  Program['body'][number],
  { type: 'ExportNamedDeclaration' }
>;

function* annotatedConsts(body: Program['body']): Generator<{
  statement: ExportStatement;
  name: string;
  declared: TSType;
  declarators: number;
}> {
  for (const statement of body) {
    if (
      statement.type !== 'ExportNamedDeclaration' ||
      statement.declaration?.type !== 'VariableDeclaration'
    ) {
      continue;
    }
    const { declarations } = statement.declaration;
    for (const declarator of declarations) {
      if (declarator.id.type !== 'Identifier') continue;
      const declared = declarator.id.typeAnnotation?.typeAnnotation;
      if (declared === undefined) continue;
      yield {
        statement,
        name: declarator.id.name,
        declared,
        declarators: declarations.length,
      };
    }
  }
}

function moduleExportName(
  name:
    | { type: 'Identifier'; name: string }
    | { type: 'Literal'; value: string }
): string {
  return name.type === 'Identifier' ? name.name : name.value;
}

interface TokenSink {
  accept(token: string): boolean;
}

class TokenRecorder implements TokenSink {
  readonly tokens: string[] = [];
  accept(token: string): boolean {
    this.tokens.push(token);
    return true;
  }
}

class TokenComparer implements TokenSink {
  index = 0;
  constructor(readonly expected: readonly string[]) {}
  accept(token: string): boolean {
    if (this.expected[this.index] !== token) return false;
    this.index += 1;
    return true;
  }
  get complete(): boolean {
    return this.index === this.expected.length;
  }
}

interface SerializeContext {
  scope: FileScope;
  sink: TokenSink;
  binders: string[];
  inferNames: string[] | null;
  usesFileBindings: boolean;
  usesLocalBindings: boolean;
}

function serializeContext(
  scope: FileScope,
  sink: TokenSink,
  binders: string[]
): SerializeContext {
  return {
    scope,
    sink,
    binders,
    inferNames: null,
    usesFileBindings: false,
    usesLocalBindings: false,
  };
}

function headToken(node: TSTypeLiteral | TSIntersectionType): string {
  return node.type === 'TSTypeLiteral'
    ? `members:${node.members.length}`
    : `TSIntersectionType:${node.types.length}`;
}

function emit(context: SerializeContext, token: string): boolean {
  return context.sink.accept(token);
}

function withBinders(
  context: SerializeContext,
  names: readonly string[],
  body: () => boolean
): boolean {
  const depth = context.binders.length;
  context.binders.push(...names);
  const ok = body();
  context.binders.length = depth;
  return ok;
}

function reference(context: SerializeContext, name: string): boolean {
  if (context.binders.includes(name)) return emit(context, `bound:${name}`);
  const bound = context.scope.bindings.get(name);
  if (bound === null) return false;
  if (bound !== undefined) {
    context.usesFileBindings = true;
    if (bound.startsWith('local:')) context.usesLocalBindings = true;
    return emit(context, bound);
  }
  return emit(context, `global:${name}`);
}

function typeName(context: SerializeContext, name: TSTypeName): boolean {
  switch (name.type) {
    case 'Identifier':
      return reference(context, name.name);
    case 'TSQualifiedName':
      return (
        typeName(context, name.left) && emit(context, `.${name.right.name}`)
      );
    case 'ThisExpression':
      return emit(context, 'this');
  }
}

function qualifier(name: TSImportTypeQualifier): string {
  return name.type === 'Identifier'
    ? name.name
    : `${qualifier(name.left)}.${name.right.name}`;
}

function importType(context: SerializeContext, node: TSImportType): boolean {
  if (node.options !== null) return false;
  const target = context.scope.identities.identify(
    node.source.value,
    context.scope.file
  );
  if (target === null) return false;
  return (
    emit(context, 'import') &&
    emit(context, target) &&
    emit(context, node.qualifier === null ? '' : qualifier(node.qualifier)) &&
    typeArguments(context, node.typeArguments)
  );
}

function typeArguments(
  context: SerializeContext,
  node: TSTypeParameterInstantiation | null
): boolean {
  if (node === null) return emit(context, 'args:none');
  return (
    emit(context, `args:${node.params.length}`) &&
    node.params.every((param) => type(context, param))
  );
}

function annotation(
  context: SerializeContext,
  node: TSTypeAnnotation | null | undefined
): boolean {
  if (node === null || node === undefined) return emit(context, 'type:none');
  return type(context, node.typeAnnotation);
}

function optionalType(context: SerializeContext, node: TSType | null): boolean {
  return node === null ? emit(context, 'type:none') : type(context, node);
}

function literal(context: SerializeContext, node: TSLiteral): boolean {
  switch (node.type) {
    case 'Literal': {
      if ('bigint' in node) return emit(context, `bigint:${node.bigint}`);
      if ('regex' in node) return false;
      const { value } = node;
      if (value === null) return emit(context, 'null');
      if (value === true || value === false) {
        return emit(context, `boolean:${String(value)}`);
      }
      return value === String(value)
        ? emit(context, `string:${value}`)
        : emit(context, `number:${String(value)}`);
    }
    case 'TemplateLiteral':
      if (node.expressions.length !== 0 || node.quasis.length !== 1) {
        return false;
      }
      return node.quasis[0].value.cooked === null
        ? false
        : emit(context, `string:${node.quasis[0].value.cooked}`);
    case 'UnaryExpression':
      if (
        node.operator !== '-' ||
        node.argument.type !== 'Literal' ||
        'bigint' in node.argument ||
        node.argument.value !== Number(node.argument.value)
      ) {
        return false;
      }
      return emit(context, `number:${String(-node.argument.value)}`);
  }
}

function propertyKey(
  context: SerializeContext,
  key: PropertyKey,
  computed: boolean
): boolean {
  if (key.type === 'Literal') {
    if ('bigint' in key || 'regex' in key) return false;
    const { value } = key;
    if (value === null || value === true || value === false) return false;
    return value === String(value)
      ? emit(context, `key:string:${value}`)
      : emit(context, `key:number:${String(value)}`);
  }
  if (!computed) {
    return key.type === 'Identifier'
      ? emit(context, `key:string:${key.name}`)
      : false;
  }
  if (key.type === 'Identifier') {
    return emit(context, 'key:computed') && reference(context, key.name);
  }
  if (
    key.type === 'MemberExpression' &&
    !key.computed &&
    key.object.type === 'Identifier'
  ) {
    return (
      emit(context, 'key:computed') &&
      reference(context, key.object.name) &&
      emit(context, `.${key.property.name}`)
    );
  }
  return false;
}

function typeParameters(
  context: SerializeContext,
  node: TSTypeParameterDeclaration | null
): boolean {
  if (node === null) return emit(context, 'params:none');
  return (
    emit(context, `params:${node.params.length}`) &&
    node.params.every(
      (param) =>
        emit(context, `param:${param.name.name}`) &&
        emit(context, `in:${String(param.in)}`) &&
        emit(context, `out:${String(param.out)}`) &&
        emit(context, `const:${String(param.const)}`) &&
        optionalType(context, param.constraint) &&
        optionalType(context, param.default)
    )
  );
}

function parameters(
  context: SerializeContext,
  params: readonly ParamPattern[]
): boolean {
  if (!emit(context, `values:${params.length}`)) return false;
  for (const param of params) {
    if (param.type === 'Identifier') {
      if (
        !emit(context, `value:${param.name}`) ||
        !emit(context, `optional:${String(param.optional)}`) ||
        !annotation(context, param.typeAnnotation)
      ) {
        return false;
      }
    } else if (
      param.type === 'RestElement' &&
      param.argument.type === 'Identifier'
    ) {
      if (
        !emit(context, `rest:${param.argument.name}`) ||
        !annotation(context, param.typeAnnotation)
      ) {
        return false;
      }
    } else {
      return false;
    }
  }
  return true;
}

interface SignatureParts {
  typeParameters: TSTypeParameterDeclaration | null;
  params: ParamPattern[];
  returnType: TSTypeAnnotation | null;
}

function signature(context: SerializeContext, node: SignatureParts): boolean {
  const names = node.typeParameters?.params.map((param) => param.name.name);
  return withBinders(
    context,
    names ?? [],
    () =>
      typeParameters(context, node.typeParameters) &&
      parameters(context, node.params) &&
      annotation(context, node.returnType)
  );
}

function member(context: SerializeContext, node: TSSignature): boolean {
  switch (node.type) {
    case 'TSPropertySignature':
      return (
        emit(context, 'property') &&
        emit(context, `optional:${String(node.optional)}`) &&
        emit(context, `readonly:${String(node.readonly)}`) &&
        propertyKey(context, node.key, node.computed) &&
        annotation(context, node.typeAnnotation)
      );
    case 'TSMethodSignature':
      return (
        emit(context, `method:${node.kind}`) &&
        emit(context, `optional:${String(node.optional)}`) &&
        propertyKey(context, node.key, node.computed) &&
        signature(context, node)
      );
    case 'TSIndexSignature':
      return (
        emit(context, 'index') &&
        emit(context, `readonly:${String(node.readonly)}`) &&
        emit(context, `static:${String(node.static)}`) &&
        emit(context, `keys:${node.parameters.length}`) &&
        node.parameters.every((parameter) =>
          annotation(context, parameter.typeAnnotation)
        ) &&
        annotation(context, node.typeAnnotation)
      );
    case 'TSCallSignatureDeclaration':
      return emit(context, 'call') && signature(context, node);
    case 'TSConstructSignatureDeclaration':
      return emit(context, 'construct') && signature(context, node);
  }
}

function type(context: SerializeContext, node: TSTupleElement): boolean {
  switch (node.type) {
    case 'TSAnyKeyword':
    case 'TSBigIntKeyword':
    case 'TSBooleanKeyword':
    case 'TSIntrinsicKeyword':
    case 'TSNeverKeyword':
    case 'TSNullKeyword':
    case 'TSNumberKeyword':
    case 'TSObjectKeyword':
    case 'TSStringKeyword':
    case 'TSSymbolKeyword':
    case 'TSUndefinedKeyword':
    case 'TSUnknownKeyword':
    case 'TSVoidKeyword':
    case 'TSThisType':
      return emit(context, node.type);
    case 'TSParenthesizedType':
      return type(context, node.typeAnnotation);
    case 'TSArrayType':
      return emit(context, node.type) && type(context, node.elementType);
    case 'TSOptionalType':
    case 'TSRestType':
      return emit(context, node.type) && type(context, node.typeAnnotation);
    case 'TSIndexedAccessType':
      return (
        emit(context, node.type) &&
        type(context, node.objectType) &&
        type(context, node.indexType)
      );
    case 'TSTypeOperator':
      return (
        emit(context, `operator:${node.operator}`) &&
        type(context, node.typeAnnotation)
      );
    case 'TSIntersectionType':
      return (
        emit(context, headToken(node)) &&
        node.types.every((part) => type(context, part))
      );
    case 'TSUnionType':
      return (
        emit(context, `${node.type}:${node.types.length}`) &&
        node.types.every((part) => type(context, part))
      );
    case 'TSTupleType':
      return (
        emit(context, `tuple:${node.elementTypes.length}`) &&
        node.elementTypes.every((element) => type(context, element))
      );
    case 'TSNamedTupleMember':
      return (
        emit(context, `label:${node.label.name}`) &&
        emit(context, `optional:${String(node.optional)}`) &&
        type(context, node.elementType)
      );
    case 'TSTypeLiteral':
      return (
        emit(context, headToken(node)) &&
        node.members.every((entry) => member(context, entry))
      );
    case 'TSLiteralType':
      return emit(context, 'literal') && literal(context, node.literal);
    case 'TSTemplateLiteralType':
      return (
        emit(context, `template:${node.types.length}`) &&
        node.quasis.every(
          (quasi) =>
            quasi.value.cooked !== null &&
            emit(context, `text:${quasi.value.cooked}`)
        ) &&
        node.types.every((part) => type(context, part))
      );
    case 'TSTypeReference':
      return (
        emit(context, 'reference') &&
        typeName(context, node.typeName) &&
        typeArguments(context, node.typeArguments)
      );
    case 'TSTypeQuery':
      return (
        emit(context, 'typeof') &&
        (node.exprName.type === 'TSImportType'
          ? importType(context, node.exprName)
          : typeName(context, node.exprName)) &&
        typeArguments(context, node.typeArguments)
      );
    case 'TSImportType':
      return importType(context, node);
    case 'TSTypePredicate':
      return (
        emit(context, `predicate:${String(node.asserts)}`) &&
        emit(
          context,
          node.parameterName.type === 'TSThisType'
            ? 'this'
            : `value:${node.parameterName.name}`
        ) &&
        annotation(context, node.typeAnnotation)
      );
    case 'TSFunctionType':
      return emit(context, 'function') && signature(context, node);
    case 'TSConstructorType':
      return (
        emit(context, `constructor:${String(node.abstract)}`) &&
        signature(context, node)
      );
    case 'TSInferType':
      context.inferNames?.push(node.typeParameter.name.name);
      return (
        emit(context, `infer:${node.typeParameter.name.name}`) &&
        optionalType(context, node.typeParameter.constraint)
      );
    case 'TSConditionalType': {
      const infers: string[] = [];
      const scratch: SerializeContext = {
        ...context,
        sink: new TokenRecorder(),
        binders: [...context.binders],
        inferNames: infers,
      };
      if (!type(scratch, node.extendsType)) return false;
      const enclosing = context.inferNames;
      if (!emit(context, 'conditional') || !type(context, node.checkType)) {
        return false;
      }
      context.inferNames = [];
      const scoped = withBinders(context, infers, () =>
        type(context, node.extendsType)
      );
      context.inferNames = enclosing;
      return (
        scoped &&
        withBinders(context, infers, () => type(context, node.trueType)) &&
        type(context, node.falseType)
      );
    }
    case 'TSMappedType':
      return (
        emit(
          context,
          `mapped:${String(node.optional)}:${String(node.readonly)}`
        ) &&
        emit(context, `param:${node.key.name}`) &&
        type(context, node.constraint) &&
        withBinders(
          context,
          [node.key.name],
          () =>
            optionalType(context, node.nameType) &&
            optionalType(context, node.typeAnnotation)
        )
      );
    case 'TSJSDocNullableType':
    case 'TSJSDocNonNullableType':
    case 'TSJSDocUnknownType':
      return false;
  }
}

export interface ParsedDeclaration {
  rel: string;
  text: string;
  program: Program;
  comments: Comment[];
  scope: FileScope;
}

const PARSE_OPTIONS: ParserOptions & { experimentalRawTransfer: boolean } = {
  lang: 'dts',
  sourceType: 'module',
  astType: 'ts',
  preserveParens: false,
  experimentalRawTransfer: rawTransferSupported(),
};

export function parseDeclaration(
  rel: string,
  text: string,
  identities: ModuleIdentities,
  file: string = join(identities.packetRoot, rel)
): ParsedDeclaration {
  const parsed = parseSync(rel, text, PARSE_OPTIONS);
  if (parsed.errors.length > 0) {
    throw new Error(
      `${rel} does not parse as a declaration file: ${parsed.errors[0].message}`
    );
  }
  const program = parsed.program;
  return {
    rel,
    text,
    program,
    comments: parsed.comments,
    scope: new FileScope(file, program, identities),
  };
}

interface SystemDeclaration {
  exportName: string;
  registries: readonly TSType[];
  start: number;
  end: number;
}

export function mayDeclareSystem(text: string): boolean {
  return text.includes('SystemInstance');
}

function findSystemDeclarations(
  parsed: ParsedDeclaration
): SystemDeclaration[] {
  const found: SystemDeclaration[] = [];
  for (const { statement, name, declared } of annotatedConsts(
    parsed.program.body
  )) {
    const registries = systemTypeReference(
      declared,
      parsed.scope,
      SYSTEM_TYPES
    )?.typeArguments;
    if (registries !== null && registries !== undefined) {
      found.push({
        exportName: name,
        registries,
        start: statement.start,
        end: statement.end,
      });
    }
  }
  return found;
}

function systemTypeReference(
  node: TSType,
  scope: FileScope,
  names: ReadonlySet<string>
): { name: string; typeArguments: readonly TSType[] | null } | null {
  if (node.type === 'TSImportType') {
    return node.options === null &&
      node.qualifier?.type === 'Identifier' &&
      names.has(node.qualifier.name) &&
      scope.systemModule !== null &&
      scope.identities.identify(node.source.value, scope.file) ===
        scope.systemModule
      ? {
          name: node.qualifier.name,
          typeArguments: node.typeArguments?.params ?? null,
        }
      : null;
  }
  if (node.type === 'TSTypeReference' && node.typeName.type === 'Identifier') {
    const bound = scope.bindings.get(node.typeName.name);
    if (bound === null || bound === undefined) return null;
    const split = bound.lastIndexOf('#');
    const name = bound.slice(split + 1);
    return names.has(name) &&
      scope.systemModule !== null &&
      bound.slice(0, split) === scope.systemModule
      ? { name, typeArguments: node.typeArguments?.params ?? null }
      : null;
  }
  return null;
}

function registryAliases(
  scope: FileScope,
  specifier: string,
  exportName: string,
  registries: readonly TSType[],
  takenNames: Set<string>
): RegistryAlias[] | string {
  if (registries.length < REGISTRY_MEMBERS.length) {
    return 'its system type has no registry type arguments';
  }
  const aliases: RegistryAlias[] = [];
  for (const [index, [suffix, property]] of REGISTRY_MEMBERS.entries()) {
    const registry = registries[index];
    if (
      registry.type !== 'TSTypeLiteral' &&
      registry.type !== 'TSIntersectionType'
    ) {
      return `its ${property} is not a type literal`;
    }
    if (headToken(registry).endsWith(':0')) return `its ${property} is empty`;
    const recorder = new TokenRecorder();
    if (!type(serializeContext(scope, recorder, []), registry)) {
      return `its ${property} contains a construct the matcher does not resolve`;
    }
    let name = `${exportName}_${suffix}`;
    for (let n = 2; takenNames.has(name); n += 1)
      name = `${exportName}_${suffix}${n}`;
    takenNames.add(name);
    aliases.push({
      name,
      anchorSpecifier: specifier,
      anchorExport: exportName,
      member: property,
      tokens: recorder.tokens,
    });
  }
  return aliases;
}

export interface AnchorSet {
  aliases: RegistryAlias[];
  skipped: SkippedAnchor[];
  anchorSpans: Map<string, Array<readonly [number, number]>>;
  anchorFiles: Map<RegistryAlias, string>;
  anchorRoots: Set<string>;
}

function packetAnchorSpecifier(rel: string): string {
  return `./${rel.replace(/\.d\.(m|c)?ts$/, (_, flavor: string | undefined) => `.${flavor ?? ''}js`)}`;
}

export function collectAnchors(
  packetCandidates: Iterable<ParsedDeclaration>,
  requests: readonly string[],
  identities: ModuleIdentities
): AnchorSet {
  const taken = new Set<string>();
  const set: AnchorSet = {
    aliases: [],
    skipped: [],
    anchorSpans: new Map(),
    anchorFiles: new Map(),
    anchorRoots: new Set(),
  };
  const add = (
    parsed: ParsedDeclaration,
    specifier: string,
    exportName: string,
    found: SystemDeclaration,
    loads: string
  ): void => {
    set.anchorRoots.add(loads);
    const recorded = registryAliases(
      parsed.scope,
      specifier,
      exportName,
      found.registries,
      taken
    );
    if (Array.isArray(recorded)) {
      set.aliases.push(...recorded);
      for (const alias of recorded) set.anchorFiles.set(alias, loads);
    } else
      set.skipped.push({
        file: parsed.rel,
        anchorExport: exportName,
        reason: recorded,
      });
  };
  for (const parsed of packetCandidates) {
    for (const found of findSystemDeclarations(parsed)) {
      const spans = set.anchorSpans.get(parsed.rel) ?? [];
      spans.push([found.start, found.end]);
      set.anchorSpans.set(parsed.rel, spans);
      add(
        parsed,
        packetAnchorSpecifier(parsed.rel),
        found.exportName,
        found,
        join(identities.packetRoot, parsed.rel)
      );
    }
  }
  for (const request of requests) {
    const hash = request.lastIndexOf('#');
    const specifier = request.slice(0, hash);
    const exportName = request.slice(hash + 1);
    if (hash <= 0 || exportName === '' || isRelativeSpecifier(specifier)) {
      throw new UsageFailure(
        `--anchor ${request} is not <package specifier>#<export>`
      );
    }
    const entry = identities.resolvePackageEntry(
      specifier,
      identities.packetRoot,
      identities.modeOf(join(identities.packetRoot, ALIAS_HELPER_FILE))
    );
    const located =
      entry === null
        ? null
        : locateExportedSystem(entry, exportName, identities, 0);
    if (entry === null || located === null) {
      throw new UsageFailure(
        `--anchor ${request}: no \`export declare const\` of an @animus-ui/react ` +
          `system reaches ${entry ?? specifier} under that name`
      );
    }
    add(located.parsed, specifier, exportName, located.found, entry);
  }
  return set;
}

function locateExportedSystem(
  file: string,
  name: string,
  identities: ModuleIdentities,
  depth: number
): { parsed: ParsedDeclaration; found: SystemDeclaration } | null {
  if (depth > 16) return null;
  const parsed = parseDeclaration(
    file,
    readFileSync(file, 'utf8'),
    identities,
    file
  );
  const found = findSystemDeclarations(parsed).find(
    (system) => system.exportName === name
  );
  if (found !== undefined) return { parsed, found };
  const follow = (specifier: string, local: string) => {
    if (!isRelativeSpecifier(specifier)) return null;
    const next = identities.resolveFile(resolve(dirname(file), specifier));
    return next === null
      ? null
      : locateExportedSystem(next, local, identities, depth + 1);
  };
  for (const statement of parsed.program.body) {
    if (
      statement.type === 'ExportNamedDeclaration' &&
      statement.source !== null
    ) {
      for (const specifier of statement.specifiers) {
        if (moduleExportName(specifier.exported) !== name) continue;
        return follow(
          statement.source.value,
          moduleExportName(specifier.local)
        );
      }
    } else if (
      statement.type === 'ExportAllDeclaration' &&
      statement.exported === null
    ) {
      const reached = follow(statement.source.value, name);
      if (reached !== null) return reached;
    }
  }
  return null;
}

export interface DeclarationScan {
  replacements: AliasReplacement[];
  imports: Set<string>;
  importStatements: string;
  augments: boolean;
  augmentsSystem: boolean;
  attributed: boolean;
  localOccurrences: number;
}

type WalkChild = Node | ReadonlyArray<Node | null> | null | undefined;

function isChildList(child: WalkChild): child is ReadonlyArray<Node | null> {
  return Array.isArray(child);
}

function eachChild(node: Node, visit: (child: Node) => void): void {
  const fields = node as Node & { readonly [key: string]: WalkChild };
  for (const key of visitorKeys[node.type] ?? []) {
    const child = fields[key];
    if (child === null || child === undefined) continue;
    if (isChildList(child)) {
      for (const item of child) if (item !== null) visit(item);
    } else {
      visit(child);
    }
  }
}

const TRIPLE_SLASH =
  /^\/\s*<reference\s+(path|types|lib)\s*=\s*["']([^"']+)["']/;
const MODULE_SYNTAX = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportDefaultDeclaration',
  'ExportAllDeclaration',
  'TSExportAssignment',
  'TSNamespaceExportDeclaration',
]);

export function scanDeclaration(
  parsed: ParsedDeclaration,
  aliases: readonly RegistryAlias[],
  skipped: ReadonlyArray<readonly [number, number]> = []
): DeclarationScan {
  const { scope } = parsed;
  const scan: DeclarationScan = {
    replacements: [],
    imports: new Set(),
    importStatements: '',
    augments: false,
    augmentsSystem: false,
    attributed: false,
    localOccurrences: 0,
  };
  const edge = (specifier: string): void => {
    const target = scope.identities.resolveImport(specifier, scope.file);
    if (target !== null) scan.imports.add(target);
  };
  for (const statement of parsed.program.body) {
    if (
      statement.type === 'ImportDeclaration' ||
      statement.type === 'ExportAllDeclaration' ||
      (statement.type === 'ExportNamedDeclaration' && statement.source !== null)
    ) {
      if (statement.source !== null) edge(statement.source.value);
      if (statement.attributes.length > 0) scan.attributed = true;
      if (statement.type === 'ImportDeclaration') {
        scan.importStatements += `${parsed.text.slice(statement.start, statement.end)}\n`;
      }
    } else if (
      statement.type === 'TSImportEqualsDeclaration' &&
      statement.moduleReference.type === 'TSExternalModuleReference'
    ) {
      edge(statement.moduleReference.expression.value);
      scan.importStatements += `${parsed.text.slice(statement.start, statement.end)}\n`;
    } else if (isAugmentation(statement)) {
      scan.augments = true;
      if (
        statement.id.type === 'Literal' &&
        (statement.id.value === SYSTEM_PACKAGE ||
          statement.id.value === CORE_PACKAGE)
      ) {
        scan.augmentsSystem = true;
      }
    }
  }
  if (
    !parsed.program.body.some((statement) => MODULE_SYNTAX.has(statement.type))
  ) {
    scan.augments = true;
  }
  for (const comment of parsed.comments) {
    const directive =
      comment.type === 'Line' ? TRIPLE_SLASH.exec(comment.value) : null;
    if (directive === null) continue;
    if (/resolution-mode/.test(comment.value)) scan.attributed = true;
    const [, kind, target] = directive;
    if (kind === 'lib') scan.augments = true;
    else if (kind === 'types') edge(target);
    else edge(target.startsWith('.') ? target : `./${target}`);
  }

  const seenBinders = new Set<string>();
  const heads = new Set(aliases.map((alias) => alias.tokens[0]));
  let namespaceDepth = 0;
  const tryMatch = (node: TSTypeLiteral | TSIntersectionType): boolean => {
    if (
      namespaceDepth > 0 ||
      !heads.has(headToken(node)) ||
      skipped.some(([start, end]) => node.start >= start && node.end <= end)
    ) {
      return false;
    }
    for (const alias of aliases) {
      const comparer = new TokenComparer(alias.tokens);
      const context = serializeContext(scope, comparer, [...seenBinders]);
      if (type(context, node) && comparer.complete) {
        if (context.usesLocalBindings) {
          scan.localOccurrences += 1;
          return true;
        }
        scan.replacements.push({
          start: node.start,
          end: node.end,
          alias,
          usesFileBindings: context.usesFileBindings,
        });
        return true;
      }
    }
    return false;
  };
  const visit = (node: Node): void => {
    switch (node.type) {
      case 'TSTypeParameter':
        seenBinders.add(node.name.name);
        break;
      case 'TSMappedType':
        seenBinders.add(node.key.name);
        break;
      case 'TSImportType':
        edge(node.source.value);
        if (node.options !== null) scan.attributed = true;
        break;
      case 'TSTypeLiteral':
      case 'TSIntersectionType':
        if (tryMatch(node)) return;
        break;
      case 'TSModuleDeclaration':
        namespaceDepth += 1;
        visitChildren(node);
        namespaceDepth -= 1;
        return;
    }
    visitChildren(node);
  };
  const visitChildren = (node: Node): void => eachChild(node, visit);
  visit(parsed.program);
  return scan;
}

const COMPONENT_TYPES = new Set(['AnimusComponent', 'AnimusWrappedComponent']);

export interface ComponentName {
  start: number;
  end: number;
  after: number;
  name: string;
}

export interface DeclarationNames {
  components: ComponentName[];
  closeAt: number | null;
}

export const NO_NAMES: DeclarationNames = { components: [], closeAt: null };

function isEmptyExport(statement: Program['body'][number]): boolean {
  return (
    statement.type === 'ExportNamedDeclaration' &&
    statement.declaration === null &&
    statement.specifiers.length === 0 &&
    statement.source === null
  );
}

function identifierNames(program: Program): Set<string> {
  const names = new Set<string>();
  const visit = (node: Node): void => {
    if (node.type === 'Identifier') names.add(node.name);
    eachChild(node, visit);
  };
  visit(program);
  return names;
}

export function nameComponents(parsed: ParsedDeclaration): DeclarationNames {
  const body = parsed.program.body;
  if (body.some((statement) => statement.type === 'TSExportAssignment')) {
    return NO_NAMES;
  }
  const closed = body.some(isEmptyExport);
  if (
    !closed &&
    body.some(
      (statement) => isDeclaration(statement) && !isAugmentation(statement)
    )
  ) {
    return NO_NAMES;
  }

  let identifiers: Set<string> | null = null;
  const mentioned = (name: string): boolean => {
    identifiers ??= identifierNames(parsed.program);
    return (
      identifiers.has(name) ||
      new RegExp(`(?<![\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`).test(
        parsed.text
      )
    );
  };
  const added = new Set<string>();
  const components: ComponentName[] = [];
  for (const { statement, name, declared, declarators } of annotatedConsts(
    body
  )) {
    if (declarators !== 1) continue;
    const kind = systemTypeReference(declared, parsed.scope, COMPONENT_TYPES);
    const alias = `${name}Component`;
    if (kind === null || added.has(alias) || mentioned(alias)) continue;
    added.add(alias);
    components.push({
      start: declared.start,
      end: declared.end,
      after: statement.end,
      name: alias,
    });
  }

  const mapComment = parsed.comments.find((comment) =>
    comment.value.startsWith('# sourceMappingURL=')
  );
  return {
    components,
    closeAt:
      closed || components.length === 0
        ? null
        : (mapComment?.start ?? parsed.text.length),
  };
}

export function helperReference(rel: string, alias: RegistryAlias): string {
  let path = toPosix(
    relative(dirname(rel), ALIAS_HELPER_FILE.replace(/\.d\.ts$/, '.js'))
  );
  if (!path.startsWith('.')) path = `./${path}`;
  return `import("${path}").${alias.name}`;
}

export interface RewrittenDeclaration {
  text: string;
  edits: TextEdit[];
}

interface Change {
  start: number;
  end: number;
  text: string;
}

function splice(
  original: string,
  start: number,
  end: number,
  changes: readonly Change[]
): RewrittenDeclaration {
  let text = '';
  let cursor = start;
  const edits: TextEdit[] = [];
  for (const change of changes) {
    text += original.slice(cursor, change.start) + change.text;
    edits.push({
      start: change.start,
      end: change.end,
      length: change.text.length,
    });
    cursor = change.end;
  }
  return { text: text + original.slice(cursor, end), edits };
}

export function rewriteDeclaration(
  rel: string,
  original: string,
  replacements: readonly AliasReplacement[],
  names: DeclarationNames
): RewrittenDeclaration {
  const aliased: Change[] = replacements.map((replacement) => ({
    start: replacement.start,
    end: replacement.end,
    text: helperReference(rel, replacement.alias),
  }));
  const span = (start: number, end: number): string =>
    splice(
      original,
      start,
      end,
      aliased.filter((change) => change.start >= start && change.end <= end)
    ).text;
  const changes = aliased.filter(
    (change) =>
      !names.components.some(
        (name) => change.start >= name.start && change.end <= name.end
      )
  );
  for (const component of names.components) {
    changes.push(
      { start: component.start, end: component.end, text: component.name },
      {
        start: component.after,
        end: component.after,
        text: `\ntype ${component.name} = ${span(component.start, component.end)};`,
      }
    );
  }
  if (names.closeAt !== null) {
    changes.push({
      start: names.closeAt,
      end: names.closeAt,
      text: 'export {};\n',
    });
  }
  changes.sort((a, b) => a.start - b.start);
  return splice(original, 0, original.length, changes);
}

export function helperModule(aliases: readonly RegistryAlias[]): string {
  const lines = [
    '// Generated by `animus types alias`: each registry type, read from the',
    '// system declaration that owns it. Rebuilt with the packet; do not edit.',
  ];
  for (const alias of aliases) {
    lines.push(
      `export type ${alias.name} = (typeof import("${alias.anchorSpecifier}").${alias.anchorExport})["${alias.member}"];`
    );
  }
  return `${lines.join('\n')}\n`;
}

export function probeSpecifiers(file: string, text: string): string[] {
  const parsed = parseSync(file, text, {
    lang: file.endsWith('.tsx') ? 'tsx' : 'ts',
    sourceType: 'module',
  });
  if (parsed.errors.length > 0) {
    throw new UsageFailure(
      `probe ${file} does not parse: ${parsed.errors[0].message}`
    );
  }
  const specifiers: string[] = [];
  new Visitor({
    ImportDeclaration(node) {
      specifiers.push(node.source.value);
    },
    ExportAllDeclaration(node) {
      specifiers.push(node.source.value);
    },
    ExportNamedDeclaration(node) {
      if (node.source !== null) specifiers.push(node.source.value);
    },
    TSImportType(node) {
      specifiers.push(node.source.value);
    },
    ImportExpression(node) {
      if (
        node.source.type === 'Literal' &&
        node.source.value === String(node.source.value)
      ) {
        specifiers.push(node.source.value);
      }
    },
  }).visit(parsed.program);
  return specifiers;
}
