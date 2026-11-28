import type {
  Assert,
  Equal,
  IsAny,
} from '../../../react/types/published/guards';
import type {
  AnimusDescription,
  CheckDiagnostic,
  CheckedComponent,
  CheckedDynamicProp,
  CheckedFile,
  CheckedSkip,
  CheckLevel,
  CheckReport,
  DescribedBreakpoint,
  DescribedColorModes,
  DescribedComponent,
  DescribedCondition,
  DescribedDeclarationScale,
  DescribedGroup,
  DescribedKeyframes,
  DescribedPositionTry,
  DescribedProp,
  DescribedScale,
  DescribedSelector,
  DescribedToken,
  DescribedVariant,
  DescribedViewTransition,
} from '@animus-ui/cli';
import type {
  JsonBlock,
  ManifestDiagnosticReason,
} from '@animus-ui/extract/pipeline';

export type _Describe = [
  Assert<Equal<IsAny<AnimusDescription>, false>>,
  Assert<
    Equal<
      keyof AnimusDescription,
      | 'schema'
      | 'root'
      | 'system'
      | 'breakpoints'
      | 'colorModes'
      | 'scales'
      | 'declarationScales'
      | 'contextualVariables'
      | 'groups'
      | 'props'
      | 'selectors'
      | 'conditions'
      | 'keyframes'
      | 'positionTries'
      | 'viewTransitions'
      | 'components'
    >
  >,
  Assert<Equal<AnimusDescription['schema'], 2>>,
  Assert<Equal<AnimusDescription['breakpoints'], DescribedBreakpoint[]>>,
  Assert<Equal<AnimusDescription['colorModes'], DescribedColorModes | null>>,
  Assert<Equal<AnimusDescription['scales'], DescribedScale[]>>,
  Assert<Equal<AnimusDescription['contextualVariables'], string[]>>,
  Assert<Equal<AnimusDescription['groups'], DescribedGroup[]>>,
  Assert<Equal<AnimusDescription['props'], DescribedProp[]>>,
  Assert<Equal<AnimusDescription['selectors'], DescribedSelector[]>>,
  Assert<Equal<AnimusDescription['conditions'], DescribedCondition[]>>,
  Assert<Equal<AnimusDescription['keyframes'], DescribedKeyframes[]>>,
  Assert<
    Equal<AnimusDescription['declarationScales'], DescribedDeclarationScale[]>
  >,
  Assert<Equal<AnimusDescription['positionTries'], DescribedPositionTry[]>>,
  Assert<
    Equal<AnimusDescription['viewTransitions'], DescribedViewTransition[]>
  >,
  Assert<Equal<AnimusDescription['components'], DescribedComponent[]>>,
  Assert<Equal<keyof DescribedDeclarationScale, 'name' | 'members' | 'values'>>,
  Assert<
    Equal<
      DescribedDeclarationScale['values'],
      Record<string, Record<string, string | number>>
    >
  >,
  Assert<
    Equal<
      keyof DescribedPositionTry,
      'reference' | 'collection' | 'key' | 'name' | 'descriptors'
    >
  >,
  Assert<Equal<DescribedPositionTry['descriptors'], JsonBlock>>,
  Assert<
    Equal<
      keyof DescribedViewTransition,
      'reference' | 'collection' | 'key' | 'name' | 'slots'
    >
  >,
  Assert<Equal<DescribedViewTransition['slots'], Record<string, JsonBlock>>>,
  Assert<Equal<keyof DescribedBreakpoint, 'name' | 'value'>>,
  Assert<
    Equal<
      keyof DescribedColorModes,
      'attribute' | 'modes' | 'default' | 'systemPreference'
    >
  >,
  Assert<Equal<DescribedColorModes['default'], string | null>>,
  Assert<
    Equal<
      DescribedColorModes['systemPreference'],
      { light: string; dark: string } | null
    >
  >,
  Assert<
    Equal<
      keyof DescribedKeyframes,
      'reference' | 'collection' | 'key' | 'name' | 'frames'
    >
  >,
  Assert<Equal<DescribedKeyframes['frames'], Record<string, JsonBlock>>>,
  Assert<Equal<keyof DescribedScale, 'name' | 'tokens'>>,
  Assert<Equal<DescribedScale['tokens'], DescribedToken[]>>,
  Assert<
    Equal<
      keyof DescribedToken,
      'key' | 'css' | 'value' | 'cssVariable' | 'modes'
    >
  >,
  Assert<Equal<DescribedToken['cssVariable'], string | null>>,
  Assert<Equal<DescribedToken['modes'], Record<string, string> | null>>,
  Assert<Equal<keyof DescribedGroup, 'name' | 'props'>>,
  Assert<
    Equal<
      keyof DescribedProp,
      | 'name'
      | 'properties'
      | 'scale'
      | 'scaleKeys'
      | 'strict'
      | 'negative'
      | 'transform'
      | 'groups'
    >
  >,
  Assert<Equal<DescribedProp['scale'], string | null>>,
  Assert<Equal<DescribedProp['scaleKeys'], string[] | null>>,
  Assert<Equal<keyof DescribedSelector, 'name' | 'selector'>>,
  Assert<Equal<keyof DescribedCondition, 'name' | 'query' | 'kind'>>,
  Assert<
    Equal<
      keyof DescribedComponent,
      | 'id'
      | 'name'
      | 'file'
      | 'terminal'
      | 'element'
      | 'extends'
      | 'variants'
      | 'compounds'
      | 'states'
      | 'groups'
      | 'props'
    >
  >,
  Assert<Equal<DescribedComponent['element'], string | null>>,
  Assert<Equal<DescribedComponent['extends'], string | null>>,
  Assert<Equal<DescribedComponent['variants'], DescribedVariant[]>>,
  Assert<Equal<DescribedComponent['compounds'], Array<Record<string, string>>>>,
  Assert<Equal<keyof DescribedVariant, 'prop' | 'options' | 'default'>>,
  Assert<Equal<DescribedVariant['default'], string | null>>,
];

export type _Check = [
  Assert<Equal<IsAny<CheckReport>, false>>,
  Assert<Equal<keyof CheckReport, 'schema' | 'root' | 'ok' | 'files'>>,
  Assert<Equal<CheckReport['schema'], 2>>,
  Assert<Equal<CheckReport['files'], CheckedFile[]>>,
  Assert<
    Equal<
      keyof CheckedFile,
      | 'file'
      | 'ok'
      | 'components'
      | 'skipped'
      | 'dynamic'
      | 'tokenMisses'
      | 'diagnostics'
    >
  >,
  Assert<Equal<CheckedFile['components'], CheckedComponent[]>>,
  Assert<Equal<CheckedFile['skipped'], CheckedSkip[]>>,
  Assert<Equal<CheckedFile['dynamic'], CheckedDynamicProp[]>>,
  Assert<Equal<CheckedFile['tokenMisses'], CheckDiagnostic[]>>,
  Assert<Equal<CheckedFile['diagnostics'], CheckDiagnostic[]>>,
  Assert<
    Equal<
      Exclude<keyof CheckedComponent, keyof DescribedComponent>,
      'extractable' | 'bailReason' | 'css'
    >
  >,
  Assert<Equal<CheckedComponent['css'], string>>,
  Assert<Equal<CheckLevel, 'error' | 'warn' | 'info'>>,
  Assert<
    Equal<
      keyof CheckDiagnostic,
      | 'code'
      | 'level'
      | 'component'
      | 'message'
      | 'property'
      | 'value'
      | 'reason'
      | 'token'
      | 'dropped'
      | 'line'
      | 'column'
    >
  >,
  Assert<Equal<CheckDiagnostic['code'], string | null>>,
  Assert<Equal<CheckDiagnostic['property'], string | null>>,
  Assert<Equal<CheckDiagnostic['reason'], ManifestDiagnosticReason | null>>,
  Assert<Equal<CheckDiagnostic['level'], CheckLevel>>,
  Assert<Equal<CheckDiagnostic['line'], number | null>>,
  Assert<
    Equal<
      keyof CheckedSkip,
      | 'component'
      | 'property'
      | 'reason'
      | 'message'
      | 'value'
      | 'level'
      | 'line'
      | 'column'
    >
  >,
  Assert<Equal<CheckedSkip['reason'], ManifestDiagnosticReason | null>>,
  Assert<
    Equal<
      keyof CheckedDynamicProp,
      'component' | 'prop' | 'kind' | 'line' | 'column'
    >
  >,
];

export const levelIsClosed: CheckLevel[] = [
  'error',
  'warn',
  'info',
  // @ts-expect-error
  'off',
];
