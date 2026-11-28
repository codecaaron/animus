import type { Flatten, ThemeBuilder } from '../theme/createTheme';
import type { LiteralPaths } from '../theme/flattenScale';
import type { ColorModeOptions } from '../types/theme';

export type DTCGJson =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly DTCGJson[]
  | DTCGObject;

export interface DTCGObject {
  readonly [key: string]: DTCGJson;
}

export type DTCGTokenType =
  | 'color'
  | 'dimension'
  | 'fontFamily'
  | 'fontWeight'
  | 'duration'
  | 'cubicBezier'
  | 'number'
  | 'strokeStyle'
  | 'border'
  | 'transition'
  | 'shadow'
  | 'gradient'
  | 'typography';

export type DTCGColorSpace =
  | 'srgb'
  | 'srgb-linear'
  | 'hsl'
  | 'hwb'
  | 'lab'
  | 'lch'
  | 'oklab'
  | 'oklch'
  | 'display-p3'
  | 'a98-rgb'
  | 'prophoto-rgb'
  | 'rec2020'
  | 'xyz-d65'
  | 'xyz-d50';

export type DTCGTokenDocument = DTCGObject;

export type DTCGSet = {
  description?: string;
  sources: DTCGObject[];
  $extensions?: DTCGObject;
};

export type DTCGModifier = {
  description?: string;
  contexts: { [context: string]: DTCGObject[] };
  default?: string;
  $extensions?: DTCGObject;
};

export type DTCGResolverDocument = {
  name?: string;
  version: '2025.10';
  description?: string;
  sets: { [name: string]: DTCGSet };
  modifiers: { [name: string]: DTCGModifier };
  resolutionOrder: { $ref: string }[];
};

export type DTCGDocument = DTCGTokenDocument | DTCGResolverDocument;

export type DTCGSources = { readonly [file: string]: DTCGObject };

export interface DTCGImportOptions<
  Contexts extends string,
  Files extends DTCGSources,
> {
  sources?: Files;
  modes?: ColorModeOptions<Record<Contexts, true>>;
}

type TokenNode = { readonly $value: DTCGJson };

type ChildKey<Group> =
  | Exclude<keyof Group, `$${string}`>
  | Extract<keyof Group, '$root'>;

type AnimusKey<Key> = Key extends '$root' ? '_' : Key;

type OwnType<Node, Inherited> = Node extends { readonly $type: infer Type }
  ? Type
  : Inherited;

type LeafValue<Token, Inherited> = Token extends {
  readonly $value: `{${string}}`;
}
  ? string
  : string extends OwnType<Token, Inherited>
    ? string | number
    : OwnType<Token, Inherited> extends 'number' | 'fontWeight'
      ? number
      : string;

type ScaleValues<Group, Inherited> = {
  -readonly [
    Key in ChildKey<Group> as AnimusKey<Key>
  ]: Group[Key] extends TokenNode
    ? LeafValue<Group[Key], OwnType<Group, Inherited>>
    : ScaleValues<Group[Key], OwnType<Group, Inherited>>;
};

type Segments<Path extends string> = Path extends `${infer Head}.${infer Rest}`
  ? [Head, ...Segments<Rest>]
  : [Path];

type Child<Node, Key> = Key extends keyof Node
  ? Node[Key]
  : Key extends `${infer Index extends number}`
    ? Index extends keyof Node
      ? Node[Index]
      : never
    : never;

type Located<Node, Path, Inherited> = Path extends [infer Head, ...infer Rest]
  ? Located<Child<Node, Head>, Rest, OwnType<Node, Inherited>>
  : [Node, Inherited];

type ResolvedType<
  Tree,
  Token,
  Inherited,
  Depth extends 0[] = [],
> = Token extends { readonly $type: infer Type }
  ? Type
  : Token extends { readonly $value: `{${infer Target}}` }
    ? Depth['length'] extends 8
      ? Inherited
      : TargetType<Tree, Located<Tree, Segments<Target>, undefined>, Depth>
    : Inherited;

type TargetType<Tree, Found, Depth extends 0[]> = Found extends [
  infer Token,
  infer Inherited,
]
  ? ResolvedType<Tree, Token, Inherited, [...Depth, 0]>
  : undefined;

type TokenTypes<Tree, Group, Inherited> = {
  [Key in ChildKey<Group>]: Group[Key] extends TokenNode
    ? ResolvedType<Tree, Group[Key], OwnType<Group, Inherited>>
    : TokenTypes<Tree, Group[Key], OwnType<Group, Inherited>>;
}[ChildKey<Group>];

type MergeNodes<Base, Over> = Over extends TokenNode
  ? Over
  : Base extends TokenNode
    ? Over
    : [Base, Over] extends [DTCGObject, DTCGObject]
      ? {
          [Key in keyof Base | keyof Over]: Key extends keyof Over
            ? Key extends keyof Base
              ? MergeNodes<Base[Key], Over[Key]>
              : Over[Key]
            : Key extends keyof Base
              ? Base[Key]
              : never;
        }
      : Over;

type SetsOf<Doc> = Doc extends { readonly sets: infer Sets } ? Sets : {};

type ModifiersOf<Doc> = Doc extends { readonly modifiers: infer Modifiers }
  ? Modifiers
  : {};

type SourceList<Entry> = Entry extends { readonly sources: infer List }
  ? List
  : [];

type SourceTree<Doc, Files, Source> = Source extends {
  readonly $ref: `#/sets/${infer Name}`;
}
  ? Name extends keyof SetsOf<Doc>
    ? SourcesTree<Doc, Files, SourceList<SetsOf<Doc>[Name]>>
    : {}
  : Source extends { readonly $ref: infer File }
    ? File extends keyof Files
      ? Files[File]
      : {}
    : Source;

type SourcesTree<Doc, Files, List, Tree = {}> = List extends readonly [
  infer Head,
  ...infer Rest,
]
  ? SourcesTree<
      Doc,
      Files,
      Rest,
      MergeNodes<Tree, SourceTree<Doc, Files, Head>>
    >
  : Tree;

type OrderItems<Doc> = Doc extends { readonly resolutionOrder: infer Items }
  ? Items
  : [];

type ItemSet<Doc, Item> = Item extends {
  readonly $ref: `#/sets/${infer Name}`;
}
  ? Name extends keyof SetsOf<Doc>
    ? SetsOf<Doc>[Name]
    : never
  : Item extends { readonly type: 'set' }
    ? Item
    : never;

type ItemModifier<Doc, Item> = Item extends {
  readonly $ref: `#/modifiers/${infer Name}`;
}
  ? Name extends keyof ModifiersOf<Doc>
    ? ModifiersOf<Doc>[Name]
    : never
  : Item extends { readonly type: 'modifier' }
    ? Item
    : never;

type ContextsOf<Modifier> = Modifier extends {
  readonly contexts: infer Contexts;
}
  ? Contexts
  : {};

type BaseTree<Doc, Files, Items, Tree = {}> = Items extends readonly [
  infer Head,
  ...infer Rest,
]
  ? BaseTree<
      Doc,
      Files,
      Rest,
      [ItemSet<Doc, Head>] extends [never]
        ? Tree
        : SourcesTree<Doc, Files, SourceList<ItemSet<Doc, Head>>, Tree>
    >
  : Tree;

type ModifierItem<Doc> = {
  [Index in keyof OrderItems<Doc>]: ItemModifier<Doc, OrderItems<Doc>[Index]>;
}[keyof OrderItems<Doc> & number];

type IsResolver<Doc> = Doc extends {
  readonly resolutionOrder: readonly DTCGJson[];
}
  ? true
  : false;

export type DTCGContextName<Doc> =
  IsResolver<Doc> extends true
    ? keyof ContextsOf<ModifierItem<Doc>> & string
    : never;

type ContextColors<Doc, Files, Contexts> = {
  [Context in keyof Contexts]: SourcesTree<
    Doc,
    Files,
    Contexts[Context]
  > extends infer Tree
    ? Tree extends { readonly colors: infer Colors }
      ? keyof LiteralPaths<
          ScaleValues<Colors, OwnType<Tree, undefined>>,
          '.',
          '_'
        >
      : never
    : never;
}[keyof Contexts];

type ModeKeys<Doc, Files> =
  IsResolver<Doc> extends true
    ? ContextColors<Doc, Files, ContextsOf<ModifierItem<Doc>>>
    : never;

type TreeOf<Doc, Files> =
  IsResolver<Doc> extends true ? BaseTree<Doc, Files, OrderItems<Doc>> : Doc;

type RootType<Tree> = OwnType<Tree, undefined>;

type GroupName<Tree> = Exclude<keyof Tree & string, `$${string}`>;

type TokenValues<Group> = {
  [Key in ChildKey<Group>]: Group[Key] extends { readonly $value: infer Value }
    ? Value
    : TokenValues<Group[Key]>;
}[ChildKey<Group>];

type HoldsTypography<Group> = [
  Extract<TokenValues<Group>, { readonly fontFamily: unknown }>,
] extends [never]
  ? false
  : true;

type DeclaresTypography<Types, Group> = string extends Types
  ? HoldsTypography<Group>
  : 'typography' extends Types
    ? true
    : false;

type IsDeclaration<Tree, Name extends keyof Tree> = DeclaresTypography<
  TokenTypes<Tree, Tree[Name], RootType<Tree>>,
  Tree[Name]
>;

type ScalarName<Tree> = {
  [Name in GroupName<Tree>]: Name extends 'breakpoints'
    ? never
    : IsDeclaration<Tree, Name> extends true
      ? never
      : Name;
}[GroupName<Tree>];

type DeclarationName<Tree> = {
  [Name in GroupName<Tree>]: Name extends 'breakpoints'
    ? never
    : IsDeclaration<Tree, Name> extends true
      ? Name
      : never;
}[GroupName<Tree>];

type ScaleOf<Tree, Name extends keyof Tree> = LiteralPaths<
  ScaleValues<Tree[Name], RootType<Tree>>,
  '.'
>;

type TypographyRecord = {
  fontFamily: string;
  fontSize: string;
  fontWeight: string | number;
  letterSpacing: string;
  lineHeight: string | number;
};

type BreakpointsOf<Tree> =
  'breakpoints' extends GroupName<Tree>
    ? { -readonly [Key in ChildKey<Tree['breakpoints' & keyof Tree]>]: number }
    : Record<string, number>;

type ScalesOf<Tree, Modes extends string | number> = {
  [
    Name in ScalarName<Tree> | ([Modes] extends [never] ? never : 'colors')
  ]: Flatten<
    (Name extends ScalarName<Tree> ? ScaleOf<Tree, Name> : {}) &
      (Name extends 'colors' ? { [Key in Modes]: string } : {})
  >;
};

type DeclarationsOf<Tree> = [DeclarationName<Tree>] extends [never]
  ? {}
  : {
      __declarationScales: {
        [Name in DeclarationName<Tree>]: {
          [
            Key in keyof LiteralPaths<
              ScaleValues<Tree[Name], RootType<Tree>>,
              '.',
              '_'
            >
          ]: TypographyRecord;
        };
      };
    };

type EmitsOff<Group> = Group extends {
  readonly $extensions: {
    readonly 'com.github.codecaaron.animus': { readonly emit: false };
  };
}
  ? true
  : false;

export type DTCGThemeOf<Doc, Files = {}> = Flatten<
  { breakpoints: BreakpointsOf<TreeOf<Doc, Files>> } & ScalesOf<
    TreeOf<Doc, Files>,
    ModeKeys<Doc, Files>
  > &
    DeclarationsOf<TreeOf<Doc, Files>>
>;

export type DTCGEmittedOf<Doc, Files = {}> = {
  [
    Name in ScalarName<TreeOf<Doc, Files>> as EmitsOff<
      TreeOf<Doc, Files>[Name]
    > extends true
      ? never
      : Name
  ]: true;
};

export type DTCGThemeBuilder<Doc, Files = {}> = ThemeBuilder<
  DTCGThemeOf<Doc, Files>,
  DTCGEmittedOf<Doc, Files>,
  'extend',
  string,
  `${ModeKeys<Doc, Files> & (string | number)}`
>;
