/* oxlint-disable anti-slop/no-shape-in-symbol-names */
export type Globals =
  | '-moz-initial'
  | 'inherit'
  | 'initial'
  | 'revert'
  | 'revert-layer'
  | 'unset';

export type SizeProperty =
  | 'MozBorderEndWidth'
  | 'WebkitLogicalHeight'
  | 'WebkitLogicalWidth'
  | 'WebkitMaxInlineSize'
  | 'blockSize'
  | 'borderBlockEndWidth'
  | 'borderBlockStartWidth'
  | 'borderBlockWidth'
  | 'borderBottomWidth'
  | 'borderInlineEndWidth'
  | 'borderInlineStartWidth'
  | 'borderInlineWidth'
  | 'borderLeftWidth'
  | 'borderRightWidth'
  | 'borderTopWidth'
  | 'borderWidth'
  | 'bottom'
  | 'height'
  | 'inlineSize'
  | 'inset'
  | 'insetBlock'
  | 'insetBlockEnd'
  | 'insetBlockStart'
  | 'insetBottom'
  | 'insetInline'
  | 'insetInlineEnd'
  | 'insetInlineStart'
  | 'insetLeft'
  | 'insetRight'
  | 'insetTop'
  | 'left'
  | 'maxBlockSize'
  | 'maxHeight'
  | 'maxInlineSize'
  | 'maxSize'
  | 'maxWidth'
  | 'minBlockSize'
  | 'minHeight'
  | 'minInlineSize'
  | 'minSize'
  | 'minWidth'
  | 'offsetBlock'
  | 'offsetBlockEnd'
  | 'offsetBlockStart'
  | 'offsetInline'
  | 'offsetInlineEnd'
  | 'offsetInlineStart'
  | 'right'
  | 'size'
  | 'top'
  | 'width';

export interface CssProperties<
  Overrides = (string & {}) | 0,
  Variable = never,
> {
  KhtmlBoxAlign?: Globals | (string & {}) | undefined;
  KhtmlBoxDirection?: Globals | (string & {}) | undefined;
  KhtmlBoxFlex?: Globals | (string & {}) | undefined;
  KhtmlBoxFlexGroup?: Globals | (string & {}) | undefined;
  KhtmlBoxLines?: Globals | (string & {}) | undefined;
  KhtmlBoxOrdinalGroup?: Globals | (string & {}) | undefined;
  KhtmlBoxOrient?: Globals | (string & {}) | undefined;
  KhtmlBoxPack?: Globals | (string & {}) | undefined;
  KhtmlLineBreak?:
    | Globals
    | 'anywhere'
    | 'auto'
    | 'loose'
    | 'normal'
    | 'strict'
    | Variable
    | undefined;
  KhtmlOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  KhtmlUserModify?: Globals | (string & {}) | undefined;
  KhtmlUserSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | Variable
    | undefined;
  MozAnimation?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'auto'
    | 'backwards'
    | 'both'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'forwards'
    | 'infinite'
    | 'linear'
    | 'none'
    | 'normal'
    | 'paused'
    | 'reverse'
    | 'running'
    | 'step-end'
    | 'step-start'
    | (number & {})
    | (string & {})
    | undefined;
  MozAnimationDelay?: Globals | (string & {}) | undefined;
  MozAnimationDirection?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'normal'
    | 'reverse'
    | (string & {})
    | undefined;
  MozAnimationDuration?: Globals | 'auto' | (string & {}) | undefined;
  MozAnimationFillMode?:
    | Globals
    | 'backwards'
    | 'both'
    | 'forwards'
    | 'none'
    | (string & {})
    | undefined;
  MozAnimationIterationCount?:
    | Globals
    | 'infinite'
    | (number & {})
    | (string & {})
    | undefined;
  MozAnimationName?: Globals | 'none' | (string & {}) | undefined;
  MozAnimationPlayState?:
    | Globals
    | 'paused'
    | 'running'
    | (string & {})
    | undefined;
  MozAnimationTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  MozAppearance?:
    | Globals
    | '-moz-mac-unified-toolbar'
    | '-moz-win-borderless-glass'
    | '-moz-win-browsertabbar-toolbox'
    | '-moz-win-communications-toolbox'
    | '-moz-win-communicationstext'
    | '-moz-win-exclude-glass'
    | '-moz-win-glass'
    | '-moz-win-media-toolbox'
    | '-moz-win-mediatext'
    | '-moz-window-button-box'
    | '-moz-window-button-box-maximized'
    | '-moz-window-button-close'
    | '-moz-window-button-maximize'
    | '-moz-window-button-minimize'
    | '-moz-window-button-restore'
    | '-moz-window-frame-bottom'
    | '-moz-window-frame-left'
    | '-moz-window-frame-right'
    | '-moz-window-titlebar'
    | '-moz-window-titlebar-maximized'
    | 'button'
    | 'button-arrow-down'
    | 'button-arrow-next'
    | 'button-arrow-previous'
    | 'button-arrow-up'
    | 'button-bevel'
    | 'button-focus'
    | 'caret'
    | 'checkbox'
    | 'checkbox-container'
    | 'checkbox-label'
    | 'checkmenuitem'
    | 'dualbutton'
    | 'groupbox'
    | 'listbox'
    | 'listitem'
    | 'menuarrow'
    | 'menubar'
    | 'menucheckbox'
    | 'menuimage'
    | 'menuitem'
    | 'menuitemtext'
    | 'menulist'
    | 'menulist-button'
    | 'menulist-text'
    | 'menulist-textfield'
    | 'menupopup'
    | 'menuradio'
    | 'menuseparator'
    | 'meterbar'
    | 'meterchunk'
    | 'none'
    | 'progressbar'
    | 'progressbar-vertical'
    | 'progresschunk'
    | 'progresschunk-vertical'
    | 'radio'
    | 'radio-container'
    | 'radio-label'
    | 'radiomenuitem'
    | 'range'
    | 'range-thumb'
    | 'resizer'
    | 'resizerpanel'
    | 'scale-horizontal'
    | 'scale-vertical'
    | 'scalethumb-horizontal'
    | 'scalethumb-vertical'
    | 'scalethumbend'
    | 'scalethumbstart'
    | 'scalethumbtick'
    | 'scrollbarbutton-down'
    | 'scrollbarbutton-left'
    | 'scrollbarbutton-right'
    | 'scrollbarbutton-up'
    | 'scrollbarthumb-horizontal'
    | 'scrollbarthumb-vertical'
    | 'scrollbartrack-horizontal'
    | 'scrollbartrack-vertical'
    | 'searchfield'
    | 'separator'
    | 'sheet'
    | 'spinner'
    | 'spinner-downbutton'
    | 'spinner-textfield'
    | 'spinner-upbutton'
    | 'splitter'
    | 'statusbar'
    | 'statusbarpanel'
    | 'tab'
    | 'tab-scroll-arrow-back'
    | 'tab-scroll-arrow-forward'
    | 'tabpanel'
    | 'tabpanels'
    | 'textfield'
    | 'textfield-multiline'
    | 'toolbar'
    | 'toolbarbutton'
    | 'toolbarbutton-dropdown'
    | 'toolbargripper'
    | 'toolbox'
    | 'tooltip'
    | 'treeheader'
    | 'treeheadercell'
    | 'treeheadersortarrow'
    | 'treeitem'
    | 'treeline'
    | 'treetwisty'
    | 'treetwistyopen'
    | 'treeview'
    | Variable
    | undefined;
  MozBackfaceVisibility?: Globals | 'hidden' | 'visible' | Variable | undefined;
  MozBackgroundClip?:
    | Globals
    | 'border-area'
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | 'text'
    | (string & {})
    | undefined;
  MozBackgroundOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  MozBackgroundSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  MozBinding?: Globals | 'none' | (string & {}) | undefined;
  MozBorderBottomColors?:
    | Globals
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBorderEndColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBorderEndStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  MozBorderEndWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  MozBorderImage?:
    | Globals
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  MozBorderLeftColors?:
    | Globals
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBorderRadius?: Globals | Overrides | (string & {}) | undefined;
  MozBorderRadiusBottomleft?: Globals | Overrides | (string & {}) | undefined;
  MozBorderRadiusBottomright?: Globals | Overrides | (string & {}) | undefined;
  MozBorderRadiusTopleft?: Globals | Overrides | (string & {}) | undefined;
  MozBorderRadiusTopright?: Globals | Overrides | (string & {}) | undefined;
  MozBorderRightColors?:
    | Globals
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBorderStartColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBorderStartStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  MozBorderTopColors?:
    | Globals
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  MozBoxAlign?: Globals | (string & {}) | undefined;
  MozBoxDirection?: Globals | (string & {}) | undefined;
  MozBoxFlex?: Globals | (string & {}) | undefined;
  MozBoxOrdinalGroup?: Globals | (string & {}) | undefined;
  MozBoxOrient?: Globals | (string & {}) | undefined;
  MozBoxPack?: Globals | (string & {}) | undefined;
  MozBoxShadow?: Globals | 'none' | (string & {}) | undefined;
  MozBoxSizing?: Globals | 'border-box' | 'content-box' | Variable | undefined;
  MozColumnCount?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  MozColumnFill?:
    | Globals
    | 'auto'
    | 'balance'
    | 'balance-all'
    | Variable
    | undefined;
  MozColumnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  MozColumnRuleColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  MozColumnRuleStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  MozColumnRuleWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  MozColumnWidth?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | Variable
    | undefined;
  MozColumns?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  MozContextProperties?:
    | Globals
    | 'fill'
    | 'fill-opacity'
    | 'none'
    | 'stroke'
    | 'stroke-opacity'
    | (string & {})
    | undefined;
  MozFloatEdge?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'margin-box'
    | 'padding-box'
    | Variable
    | undefined;
  MozFontFeatureSettings?: Globals | 'normal' | (string & {}) | undefined;
  MozFontLanguageOverride?: Globals | 'normal' | (string & {}) | undefined;
  MozForceBrokenImageIcon?: Globals | (number & {}) | (string & {}) | undefined;
  MozHyphens?: Globals | 'auto' | 'manual' | 'none' | Variable | undefined;
  MozMarginEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  MozMarginStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  MozOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  MozOrient?:
    | Globals
    | 'block'
    | 'horizontal'
    | 'inline'
    | 'vertical'
    | Variable
    | undefined;
  MozOsxFontSmoothing?: Globals | (string & {}) | undefined;
  MozOutline?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'auto'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  MozOutlineColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  MozOutlineRadius?: Globals | Overrides | (string & {}) | undefined;
  MozOutlineRadiusBottomleft?: Globals | Overrides | (string & {}) | undefined;
  MozOutlineRadiusBottomright?: Globals | Overrides | (string & {}) | undefined;
  MozOutlineRadiusTopleft?: Globals | Overrides | (string & {}) | undefined;
  MozOutlineRadiusTopright?: Globals | Overrides | (string & {}) | undefined;
  MozOutlineStyle?:
    | Globals
    | 'auto'
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  MozOutlineWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  MozPaddingEnd?: Globals | Overrides | (string & {}) | undefined;
  MozPaddingStart?: Globals | Overrides | (string & {}) | undefined;
  MozPerspective?: Globals | Overrides | 'none' | Variable | undefined;
  MozPerspectiveOrigin?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  MozStackSizing?: Globals | 'ignore' | 'stretch-to-fit' | Variable | undefined;
  MozTabSize?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
  MozTextAlignLast?:
    | Globals
    | 'auto'
    | 'center'
    | 'end'
    | 'justify'
    | 'left'
    | 'match-parent'
    | 'right'
    | 'start'
    | Variable
    | undefined;
  MozTextBlink?: Globals | 'blink' | 'none' | Variable | undefined;
  MozTextDecorationColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  MozTextDecorationLine?:
    | Globals
    | 'blink'
    | 'grammar-error'
    | 'line-through'
    | 'none'
    | 'overline'
    | 'spelling-error'
    | 'underline'
    | (string & {})
    | undefined;
  MozTextDecorationStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'solid'
    | 'wavy'
    | Variable
    | undefined;
  MozTextSizeAdjust?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  MozTransform?: Globals | 'none' | (string & {}) | undefined;
  MozTransformOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  MozTransformStyle?: Globals | 'flat' | 'preserve-3d' | Variable | undefined;
  MozTransition?:
    | Globals
    | 'all'
    | 'allow-discrete'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'none'
    | 'normal'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  MozTransitionDelay?: Globals | (string & {}) | undefined;
  MozTransitionDuration?: Globals | (string & {}) | undefined;
  MozTransitionProperty?: Globals | 'all' | 'none' | (string & {}) | undefined;
  MozTransitionTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  MozUserFocus?:
    | Globals
    | 'ignore'
    | 'none'
    | 'normal'
    | 'select-after'
    | 'select-all'
    | 'select-before'
    | 'select-menu'
    | 'select-same'
    | Variable
    | undefined;
  MozUserInput?:
    | Globals
    | 'auto'
    | 'disabled'
    | 'enabled'
    | 'none'
    | Variable
    | undefined;
  MozUserModify?:
    | Globals
    | 'read-only'
    | 'read-write'
    | 'write-only'
    | Variable
    | undefined;
  MozUserSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | Variable
    | undefined;
  MozWindowDragging?: Globals | 'drag' | 'no-drag' | Variable | undefined;
  MozWindowShadow?:
    | Globals
    | 'default'
    | 'menu'
    | 'none'
    | 'sheet'
    | 'tooltip'
    | Variable
    | undefined;
  OAnimation?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'auto'
    | 'backwards'
    | 'both'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'forwards'
    | 'infinite'
    | 'linear'
    | 'none'
    | 'normal'
    | 'paused'
    | 'reverse'
    | 'running'
    | 'step-end'
    | 'step-start'
    | (number & {})
    | (string & {})
    | undefined;
  OAnimationDelay?: Globals | (string & {}) | undefined;
  OAnimationDirection?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'normal'
    | 'reverse'
    | (string & {})
    | undefined;
  OAnimationDuration?: Globals | 'auto' | (string & {}) | undefined;
  OAnimationFillMode?:
    | Globals
    | 'backwards'
    | 'both'
    | 'forwards'
    | 'none'
    | (string & {})
    | undefined;
  OAnimationIterationCount?:
    | Globals
    | 'infinite'
    | (number & {})
    | (string & {})
    | undefined;
  OAnimationName?: Globals | 'none' | (string & {}) | undefined;
  OAnimationPlayState?:
    | Globals
    | 'paused'
    | 'running'
    | (string & {})
    | undefined;
  OAnimationTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  OBackgroundSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  OBorderImage?:
    | Globals
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  OObjectFit?:
    | Globals
    | 'contain'
    | 'cover'
    | 'fill'
    | 'none'
    | 'scale-down'
    | Variable
    | undefined;
  OObjectPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  OTabSize?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
  OTextOverflow?:
    | Globals
    | 'clip'
    | 'ellipsis'
    | 'fade'
    | (string & {})
    | undefined;
  OTransform?: Globals | 'none' | (string & {}) | undefined;
  OTransformOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  OTransition?:
    | Globals
    | 'all'
    | 'allow-discrete'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'none'
    | 'normal'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  OTransitionDelay?: Globals | (string & {}) | undefined;
  OTransitionDuration?: Globals | (string & {}) | undefined;
  OTransitionProperty?: Globals | 'all' | 'none' | (string & {}) | undefined;
  OTransitionTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  WebkitAlignContent?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitAlignItems?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitAlignSelf?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'auto'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitAnimation?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'auto'
    | 'backwards'
    | 'both'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'forwards'
    | 'infinite'
    | 'linear'
    | 'none'
    | 'normal'
    | 'paused'
    | 'reverse'
    | 'running'
    | 'step-end'
    | 'step-start'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitAnimationDelay?: Globals | (string & {}) | undefined;
  WebkitAnimationDirection?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'normal'
    | 'reverse'
    | (string & {})
    | undefined;
  WebkitAnimationDuration?: Globals | 'auto' | (string & {}) | undefined;
  WebkitAnimationFillMode?:
    | Globals
    | 'backwards'
    | 'both'
    | 'forwards'
    | 'none'
    | (string & {})
    | undefined;
  WebkitAnimationIterationCount?:
    | Globals
    | 'infinite'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitAnimationName?: Globals | 'none' | (string & {}) | undefined;
  WebkitAnimationPlayState?:
    | Globals
    | 'paused'
    | 'running'
    | (string & {})
    | undefined;
  WebkitAnimationTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  WebkitAppearance?:
    | Globals
    | '-apple-pay-button'
    | 'auto'
    | 'base'
    | 'base-select'
    | 'button'
    | 'button-bevel'
    | 'caret'
    | 'checkbox'
    | 'default-button'
    | 'inner-spin-button'
    | 'listbox'
    | 'listitem'
    | 'media-controls-background'
    | 'media-controls-fullscreen-background'
    | 'media-current-time-display'
    | 'media-enter-fullscreen-button'
    | 'media-exit-fullscreen-button'
    | 'media-fullscreen-button'
    | 'media-mute-button'
    | 'media-overlay-play-button'
    | 'media-play-button'
    | 'media-seek-back-button'
    | 'media-seek-forward-button'
    | 'media-slider'
    | 'media-sliderthumb'
    | 'media-time-remaining-display'
    | 'media-toggle-closed-captions-button'
    | 'media-volume-slider'
    | 'media-volume-slider-container'
    | 'media-volume-sliderthumb'
    | 'menulist'
    | 'menulist-button'
    | 'menulist-text'
    | 'menulist-textfield'
    | 'meter'
    | 'none'
    | 'progress-bar'
    | 'progress-bar-value'
    | 'push-button'
    | 'radio'
    | 'searchfield'
    | 'searchfield-cancel-button'
    | 'searchfield-decoration'
    | 'searchfield-results-button'
    | 'searchfield-results-decoration'
    | 'slider-horizontal'
    | 'slider-vertical'
    | 'sliderthumb-horizontal'
    | 'sliderthumb-vertical'
    | 'square-button'
    | 'textarea'
    | 'textfield'
    | Variable
    | undefined;
  WebkitBackdropFilter?: Globals | 'none' | (string & {}) | undefined;
  WebkitBackfaceVisibility?:
    | Globals
    | 'hidden'
    | 'visible'
    | Variable
    | undefined;
  WebkitBackgroundClip?:
    | Globals
    | 'border-area'
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | 'text'
    | (string & {})
    | undefined;
  WebkitBackgroundOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  WebkitBackgroundSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  WebkitBorderBefore?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  WebkitBorderBeforeColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitBorderBeforeStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  WebkitBorderBeforeWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  WebkitBorderBottomLeftRadius?:
    | Globals
    | Overrides
    | (string & {})
    | undefined;
  WebkitBorderBottomRightRadius?:
    | Globals
    | Overrides
    | (string & {})
    | undefined;
  WebkitBorderImage?:
    | Globals
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitBorderImageSlice?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitBorderRadius?: Globals | Overrides | (string & {}) | undefined;
  WebkitBorderTopLeftRadius?: Globals | Overrides | (string & {}) | undefined;
  WebkitBorderTopRightRadius?: Globals | Overrides | (string & {}) | undefined;
  WebkitBoxAlign?: Globals | (string & {}) | undefined;
  WebkitBoxDecorationBreak?: Globals | 'clone' | 'slice' | Variable | undefined;
  WebkitBoxDirection?: Globals | (string & {}) | undefined;
  WebkitBoxFlex?: Globals | (string & {}) | undefined;
  WebkitBoxFlexGroup?: Globals | (string & {}) | undefined;
  WebkitBoxLines?: Globals | (string & {}) | undefined;
  WebkitBoxOrdinalGroup?: Globals | (string & {}) | undefined;
  WebkitBoxOrient?: Globals | (string & {}) | undefined;
  WebkitBoxPack?: Globals | (string & {}) | undefined;
  WebkitBoxReflect?:
    | Globals
    | Overrides
    | 'above'
    | 'below'
    | 'left'
    | 'right'
    | (string & {})
    | undefined;
  WebkitBoxShadow?: Globals | 'none' | (string & {}) | undefined;
  WebkitBoxSizing?:
    | Globals
    | 'border-box'
    | 'content-box'
    | Variable
    | undefined;
  WebkitClipPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'half-border-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  WebkitColumnCount?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitColumnFill?:
    | Globals
    | 'auto'
    | 'balance'
    | 'balance-all'
    | Variable
    | undefined;
  WebkitColumnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  WebkitColumnRuleColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitColumnRuleStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  WebkitColumnRuleWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  WebkitColumnSpan?: Globals | 'all' | 'auto' | 'none' | Variable | undefined;
  WebkitColumnWidth?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | Variable
    | undefined;
  WebkitColumns?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitFilter?: Globals | 'none' | (string & {}) | undefined;
  WebkitFlex?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'content'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitFlexBasis?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'content'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitFlexDirection?:
    | Globals
    | 'column'
    | 'column-reverse'
    | 'row'
    | 'row-reverse'
    | Variable
    | undefined;
  WebkitFlexFlow?:
    | Globals
    | 'balance'
    | 'column'
    | 'column-reverse'
    | 'nowrap'
    | 'row'
    | 'row-reverse'
    | 'wrap'
    | 'wrap-reverse'
    | (string & {})
    | undefined;
  WebkitFlexGrow?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitFlexShrink?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitFlexWrap?:
    | Globals
    | 'balance'
    | 'nowrap'
    | 'wrap'
    | 'wrap-reverse'
    | (string & {})
    | undefined;
  WebkitFontFeatureSettings?: Globals | 'normal' | (string & {}) | undefined;
  WebkitFontKerning?:
    | Globals
    | 'auto'
    | 'none'
    | 'normal'
    | Variable
    | undefined;
  WebkitFontSmoothing?: Globals | (string & {}) | undefined;
  WebkitFontVariantLigatures?:
    | Globals
    | 'common-ligatures'
    | 'contextual'
    | 'discretionary-ligatures'
    | 'historical-ligatures'
    | 'no-common-ligatures'
    | 'no-contextual'
    | 'no-discretionary-ligatures'
    | 'no-historical-ligatures'
    | 'none'
    | 'normal'
    | (string & {})
    | undefined;
  WebkitHyphenateCharacter?: Globals | 'auto' | (string & {}) | undefined;
  WebkitHyphenateLimitLines?: Globals | (string & {}) | undefined;
  WebkitHyphens?: Globals | 'auto' | 'manual' | 'none' | Variable | undefined;
  WebkitInitialLetter?:
    | Globals
    | 'normal'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitJustifyContent?:
    | Globals
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'left'
    | 'normal'
    | 'right'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitLineBreak?:
    | Globals
    | 'anywhere'
    | 'auto'
    | 'loose'
    | 'normal'
    | 'strict'
    | Variable
    | undefined;
  WebkitLineClamp?:
    | Globals
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitLogicalHeight?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitLogicalWidth?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitMarginAfter?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginBefore?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMask?:
    | Globals
    | Overrides
    | 'add'
    | 'alpha'
    | 'block-end'
    | 'block-start'
    | 'border'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content'
    | 'content-box'
    | 'exclude'
    | 'fill-box'
    | 'half-border-box'
    | 'inline-end'
    | 'inline-start'
    | 'intersect'
    | 'left'
    | 'luminance'
    | 'margin-box'
    | 'match-source'
    | 'no-clip'
    | 'no-repeat'
    | 'none'
    | 'padding'
    | 'padding-box'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'right'
    | 'round'
    | 'space'
    | 'stroke-box'
    | 'subtract'
    | 'text'
    | 'top'
    | 'view-box'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  WebkitMaskAttachment?:
    | Globals
    | 'fixed'
    | 'local'
    | 'scroll'
    | (string & {})
    | undefined;
  WebkitMaskBoxImage?:
    | Globals
    | 'alpha'
    | 'luminance'
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitMaskBoxImageOutset?:
    | Globals
    | Overrides
    | (number & {})
    | (string & {})
    | undefined;
  WebkitMaskBoxImageRepeat?:
    | Globals
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitMaskBoxImageSlice?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitMaskBoxImageSource?: Globals | 'none' | (string & {}) | undefined;
  WebkitMaskBoxImageWidth?:
    | Globals
    | Overrides
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitMaskClip?:
    | Globals
    | 'border'
    | 'border-box'
    | 'content'
    | 'content-box'
    | 'fill-box'
    | 'no-clip'
    | 'padding'
    | 'padding-box'
    | 'stroke-box'
    | 'text'
    | 'view-box'
    | (string & {})
    | undefined;
  WebkitMaskComposite?:
    | Globals
    | 'add'
    | 'clear'
    | 'copy'
    | 'destination-atop'
    | 'destination-in'
    | 'destination-out'
    | 'destination-over'
    | 'exclude'
    | 'intersect'
    | 'source-atop'
    | 'source-in'
    | 'source-out'
    | 'source-over'
    | 'subtract'
    | 'xor'
    | (string & {})
    | undefined;
  WebkitMaskImage?: Globals | 'none' | (string & {}) | undefined;
  WebkitMaskOrigin?:
    | Globals
    | 'border'
    | 'border-box'
    | 'content'
    | 'content-box'
    | 'fill-box'
    | 'padding'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  WebkitMaskPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  WebkitMaskPositionX?:
    | Globals
    | Overrides
    | 'center'
    | 'left'
    | 'right'
    | (string & {})
    | undefined;
  WebkitMaskPositionY?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'top'
    | (string & {})
    | undefined;
  WebkitMaskRepeat?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  WebkitMaskRepeatX?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | Variable
    | undefined;
  WebkitMaskRepeatY?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | Variable
    | undefined;
  WebkitMaskSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  WebkitMaxInlineSize?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitOrder?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitOverflowScrolling?: Globals | 'auto' | 'touch' | Variable | undefined;
  WebkitPaddingEnd?: Globals | Overrides | (string & {}) | undefined;
  WebkitPaddingStart?: Globals | Overrides | (string & {}) | undefined;
  WebkitPerspective?: Globals | Overrides | 'none' | Variable | undefined;
  WebkitPerspectiveOrigin?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  WebkitPrintColorAdjust?: Globals | 'economy' | 'exact' | Variable | undefined;
  WebkitRubyPosition?:
    | Globals
    | 'alternate'
    | 'inter-character'
    | 'over'
    | 'under'
    | (string & {})
    | undefined;
  WebkitScrollSnapType?:
    | Globals
    | 'block'
    | 'both'
    | 'inline'
    | 'none'
    | 'pair'
    | 'x'
    | 'y'
    | (string & {})
    | undefined;
  WebkitShapeMargin?: Globals | Overrides | (string & {}) | undefined;
  WebkitTapHighlightColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitTextCombine?:
    | Globals
    | 'all'
    | 'digits'
    | 'none'
    | (string & {})
    | undefined;
  WebkitTextDecorationColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitTextDecorationLine?:
    | Globals
    | 'blink'
    | 'grammar-error'
    | 'line-through'
    | 'none'
    | 'overline'
    | 'spelling-error'
    | 'underline'
    | (string & {})
    | undefined;
  WebkitTextDecorationSkip?:
    | Globals
    | 'auto'
    | 'box-decoration'
    | 'edges'
    | 'leading-spaces'
    | 'none'
    | 'objects'
    | 'spaces'
    | 'trailing-spaces'
    | (string & {})
    | undefined;
  WebkitTextDecorationStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'solid'
    | 'wavy'
    | Variable
    | undefined;
  WebkitTextEmphasis?:
    | Globals
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'circle'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dot'
    | 'double-circle'
    | 'filled'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'open'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sesame'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'triangle'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  WebkitTextEmphasisColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitTextEmphasisPosition?:
    | Globals
    | 'auto'
    | 'over'
    | 'under'
    | (string & {})
    | undefined;
  WebkitTextEmphasisStyle?:
    | Globals
    | 'circle'
    | 'dot'
    | 'double-circle'
    | 'filled'
    | 'none'
    | 'open'
    | 'sesame'
    | 'triangle'
    | (string & {})
    | undefined;
  WebkitTextFillColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitTextOrientation?:
    | Globals
    | 'mixed'
    | 'sideways'
    | 'upright'
    | Variable
    | undefined;
  WebkitTextSizeAdjust?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  WebkitTextStroke?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'hairline'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  WebkitTextStrokeColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  WebkitTextStrokeWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  WebkitTextUnderlinePosition?:
    | Globals
    | 'auto'
    | 'from-font'
    | 'left'
    | 'right'
    | 'under'
    | (string & {})
    | undefined;
  WebkitTouchCallout?: Globals | 'default' | 'none' | Variable | undefined;
  WebkitTransform?: Globals | 'none' | (string & {}) | undefined;
  WebkitTransformOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  WebkitTransformStyle?:
    | Globals
    | 'flat'
    | 'preserve-3d'
    | Variable
    | undefined;
  WebkitTransition?:
    | Globals
    | 'all'
    | 'allow-discrete'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'none'
    | 'normal'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  WebkitTransitionDelay?: Globals | (string & {}) | undefined;
  WebkitTransitionDuration?: Globals | (string & {}) | undefined;
  WebkitTransitionProperty?:
    | Globals
    | 'all'
    | 'none'
    | (string & {})
    | undefined;
  WebkitTransitionTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  WebkitUserModify?:
    | Globals
    | 'read-only'
    | 'read-write'
    | 'read-write-plaintext-only'
    | Variable
    | undefined;
  WebkitUserSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | Variable
    | undefined;
  WebkitWritingMode?:
    | Globals
    | 'horizontal-tb'
    | 'sideways-lr'
    | 'sideways-rl'
    | 'vertical-lr'
    | 'vertical-rl'
    | Variable
    | undefined;
  accentColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  alignContent?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  alignItems?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  alignSelf?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'auto'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  alignTracks?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'normal'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  alignmentBaseline?:
    | Globals
    | 'alphabetic'
    | 'baseline'
    | 'central'
    | 'hanging'
    | 'ideographic'
    | 'mathematical'
    | 'middle'
    | 'text-after-edge'
    | 'text-before-edge'
    | 'text-bottom'
    | 'text-top'
    | Variable
    | undefined;
  all?: Globals | 'revert-rule' | Variable | undefined;
  anchorName?: Globals | 'none' | (string & {}) | undefined;
  anchorScope?: Globals | 'all' | 'none' | (string & {}) | undefined;
  animation?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'auto'
    | 'backwards'
    | 'both'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'forwards'
    | 'infinite'
    | 'linear'
    | 'none'
    | 'normal'
    | 'paused'
    | 'reverse'
    | 'running'
    | 'step-end'
    | 'step-start'
    | (number & {})
    | (string & {})
    | undefined;
  animationComposition?:
    | Globals
    | 'accumulate'
    | 'add'
    | 'replace'
    | (string & {})
    | undefined;
  animationDelay?: Globals | (string & {}) | undefined;
  animationDelayEnd?: Globals | (string & {}) | undefined;
  animationDelayStart?: Globals | (string & {}) | undefined;
  animationDirection?:
    | Globals
    | 'alternate'
    | 'alternate-reverse'
    | 'normal'
    | 'reverse'
    | (string & {})
    | undefined;
  animationDuration?: Globals | 'auto' | (string & {}) | undefined;
  animationFillMode?:
    | Globals
    | 'backwards'
    | 'both'
    | 'forwards'
    | 'none'
    | (string & {})
    | undefined;
  animationIterationCount?:
    | Globals
    | 'infinite'
    | (number & {})
    | (string & {})
    | undefined;
  animationName?: Globals | 'none' | (string & {}) | undefined;
  animationPlayState?:
    | Globals
    | 'paused'
    | 'running'
    | (string & {})
    | undefined;
  animationRange?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  animationRangeCenter?:
    | Globals
    | Overrides
    | 'normal'
    | (string & {})
    | undefined;
  animationRangeEnd?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  animationRangeStart?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  animationTimeline?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  animationTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  animationTrigger?: Globals | 'none' | (string & {}) | undefined;
  appearance?:
    | Globals
    | 'auto'
    | 'base'
    | 'base-select'
    | 'button'
    | 'checkbox'
    | 'listbox'
    | 'menulist'
    | 'menulist-button'
    | 'meter'
    | 'none'
    | 'progress-bar'
    | 'radio'
    | 'searchfield'
    | 'textarea'
    | 'textfield'
    | Variable
    | undefined;
  aspectRatio?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  backdropFilter?: Globals | 'none' | (string & {}) | undefined;
  backfaceVisibility?: Globals | 'hidden' | 'visible' | Variable | undefined;
  background?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'block-end'
    | 'block-start'
    | 'blue'
    | 'blueviolet'
    | 'border-area'
    | 'border-box'
    | 'bottom'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'center'
    | 'chartreuse'
    | 'chocolate'
    | 'content-box'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'firebrick'
    | 'fixed'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inline-end'
    | 'inline-start'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'left'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'local'
    | 'magenta'
    | 'maroon'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'no-repeat'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'padding-box'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'right'
    | 'rosybrown'
    | 'round'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'scroll'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'space'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'text'
    | 'thistle'
    | 'tomato'
    | 'top'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  backgroundAttachment?:
    | Globals
    | 'fixed'
    | 'local'
    | 'scroll'
    | (string & {})
    | undefined;
  backgroundBlendMode?:
    | Globals
    | 'color'
    | 'color-burn'
    | 'color-dodge'
    | 'darken'
    | 'difference'
    | 'exclusion'
    | 'hard-light'
    | 'hue'
    | 'lighten'
    | 'luminosity'
    | 'multiply'
    | 'normal'
    | 'overlay'
    | 'plus-lighter'
    | 'saturation'
    | 'screen'
    | 'soft-light'
    | (string & {})
    | undefined;
  backgroundClip?:
    | Globals
    | 'border-area'
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | 'text'
    | (string & {})
    | undefined;
  backgroundColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  backgroundImage?: Globals | 'none' | (string & {}) | undefined;
  backgroundOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  backgroundPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  backgroundPositionBlock?:
    | Globals
    | Overrides
    | 'center'
    | 'end'
    | 'start'
    | (string & {})
    | undefined;
  backgroundPositionInline?:
    | Globals
    | Overrides
    | 'center'
    | 'end'
    | 'start'
    | (string & {})
    | undefined;
  backgroundPositionX?:
    | Globals
    | Overrides
    | 'center'
    | 'left'
    | 'right'
    | 'x-end'
    | 'x-start'
    | (string & {})
    | undefined;
  backgroundPositionY?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'top'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  backgroundRepeat?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  backgroundRepeatBlock?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  backgroundRepeatInline?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  backgroundRepeatX?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  backgroundRepeatY?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  backgroundSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  backgroundTbd?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'border-area'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'fixed'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'local'
    | 'no-repeat'
    | 'none'
    | 'padding-box'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'right'
    | 'round'
    | 'scroll'
    | 'space'
    | 'text'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  baselineShift?:
    | Globals
    | Overrides
    | 'baseline'
    | 'bottom'
    | 'center'
    | 'sub'
    | 'super'
    | 'top'
    | (string & {})
    | undefined;
  baselineSource?: Globals | 'auto' | 'first' | 'last' | Variable | undefined;
  blockEllipsis?:
    | Globals
    | 'ellipsis'
    | 'no-ellipsis'
    | (string & {})
    | undefined;
  blockSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  blockStep?:
    | Globals
    | Overrides
    | 'auto'
    | 'center'
    | 'content-box'
    | 'down'
    | 'end'
    | 'margin-box'
    | 'nearest'
    | 'none'
    | 'padding-box'
    | 'start'
    | 'up'
    | (string & {})
    | undefined;
  blockStepAlign?:
    | Globals
    | 'auto'
    | 'center'
    | 'end'
    | 'start'
    | Variable
    | undefined;
  blockStepInsert?:
    | Globals
    | 'content-box'
    | 'margin-box'
    | 'padding-box'
    | Variable
    | undefined;
  blockStepRound?: Globals | 'down' | 'nearest' | 'up' | Variable | undefined;
  blockStepSize?: Globals | Overrides | 'none' | Variable | undefined;
  bookmarkLabel?:
    | Globals
    | 'circle'
    | 'close-quote'
    | 'contents'
    | 'disc'
    | 'disclosure-closed'
    | 'disclosure-open'
    | 'no-close-quote'
    | 'no-open-quote'
    | 'open-quote'
    | 'square'
    | (string & {})
    | undefined;
  bookmarkLevel?: Globals | 'none' | (number & {}) | (string & {}) | undefined;
  bookmarkState?: Globals | 'closed' | 'open' | Variable | undefined;
  border?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderBlock?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderBlockClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderBlockColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderBlockEnd?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderBlockEndClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderBlockEndColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderBlockEndRadius?: Globals | Overrides | (string & {}) | undefined;
  borderBlockEndStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderBlockEndWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderBlockStart?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderBlockStartClip?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  borderBlockStartColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderBlockStartRadius?: Globals | Overrides | (string & {}) | undefined;
  borderBlockStartStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderBlockStartWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderBlockStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  borderBlockWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  borderBottom?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderBottomClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderBottomColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderBottomLeftRadius?: Globals | Overrides | (string & {}) | undefined;
  borderBottomRadius?: Globals | Overrides | (string & {}) | undefined;
  borderBottomRightRadius?: Globals | Overrides | (string & {}) | undefined;
  borderBottomStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderBottomWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderBoundary?:
    | Globals
    | 'display'
    | 'none'
    | 'parent'
    | Variable
    | undefined;
  borderClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderCollapse?: Globals | 'collapse' | 'separate' | Variable | undefined;
  borderColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderEndEndRadius?: Globals | Overrides | (string & {}) | undefined;
  borderEndStartRadius?: Globals | Overrides | (string & {}) | undefined;
  borderImage?:
    | Globals
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  borderImageOutset?:
    | Globals
    | Overrides
    | (number & {})
    | (string & {})
    | undefined;
  borderImageRepeat?:
    | Globals
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (string & {})
    | undefined;
  borderImageSlice?: Globals | (number & {}) | (string & {}) | undefined;
  borderImageSource?: Globals | 'none' | (string & {}) | undefined;
  borderImageWidth?:
    | Globals
    | Overrides
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  borderInline?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderInlineClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderInlineColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderInlineEnd?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderInlineEndClip?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  borderInlineEndColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderInlineEndRadius?: Globals | Overrides | (string & {}) | undefined;
  borderInlineEndStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderInlineEndWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderInlineStart?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderInlineStartClip?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  borderInlineStartColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderInlineStartRadius?: Globals | Overrides | (string & {}) | undefined;
  borderInlineStartStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderInlineStartWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderInlineStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  borderInlineWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  borderLeft?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderLeftClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderLeftColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderLeftRadius?: Globals | Overrides | (string & {}) | undefined;
  borderLeftStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderLeftWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderLimit?:
    | Globals
    | 'all'
    | 'corners'
    | 'sides'
    | (string & {})
    | undefined;
  borderRadius?: Globals | Overrides | (string & {}) | undefined;
  borderRight?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderRightClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderRightColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderRightRadius?: Globals | Overrides | (string & {}) | undefined;
  borderRightStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderRightWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderShape?: Globals | 'none' | (string & {}) | undefined;
  borderSpacing?: Globals | Overrides | (string & {}) | undefined;
  borderStartEndRadius?: Globals | Overrides | (string & {}) | undefined;
  borderStartStartRadius?: Globals | Overrides | (string & {}) | undefined;
  borderStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  borderTop?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  borderTopClip?: Globals | Overrides | 'none' | (string & {}) | undefined;
  borderTopColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderTopLeftRadius?: Globals | Overrides | (string & {}) | undefined;
  borderTopRadius?: Globals | Overrides | (string & {}) | undefined;
  borderTopRightRadius?: Globals | Overrides | (string & {}) | undefined;
  borderTopStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  borderTopWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  borderWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  bottom?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  boxAlign?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'start'
    | 'stretch'
    | Variable
    | undefined;
  boxDecorationBreak?: Globals | 'clone' | 'slice' | Variable | undefined;
  boxDirection?: Globals | 'normal' | 'reverse' | Variable | undefined;
  boxFlex?: Globals | (number & {}) | (string & {}) | undefined;
  boxFlexGroup?: Globals | (number & {}) | (string & {}) | undefined;
  boxLines?: Globals | 'multiple' | 'single' | Variable | undefined;
  boxOrdinalGroup?: Globals | (number & {}) | (string & {}) | undefined;
  boxOrient?:
    | Globals
    | 'block-axis'
    | 'horizontal'
    | 'inline-axis'
    | 'vertical'
    | Variable
    | undefined;
  boxPack?:
    | Globals
    | 'center'
    | 'end'
    | 'justify'
    | 'start'
    | Variable
    | undefined;
  boxShadow?: Globals | 'none' | (string & {}) | undefined;
  boxShadowBlur?: Globals | Overrides | (string & {}) | undefined;
  boxShadowColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  boxShadowOffset?: Globals | Overrides | 'none' | (string & {}) | undefined;
  boxShadowPosition?: Globals | 'inset' | 'outset' | (string & {}) | undefined;
  boxShadowSpread?: Globals | Overrides | (string & {}) | undefined;
  boxSizing?: Globals | 'border-box' | 'content-box' | Variable | undefined;
  boxSnap?:
    | Globals
    | 'baseline'
    | 'block-end'
    | 'block-start'
    | 'center'
    | 'last-baseline'
    | 'none'
    | Variable
    | undefined;
  breakAfter?:
    | Globals
    | 'all'
    | 'always'
    | 'auto'
    | 'avoid'
    | 'avoid-column'
    | 'avoid-page'
    | 'avoid-region'
    | 'column'
    | 'left'
    | 'page'
    | 'recto'
    | 'region'
    | 'right'
    | 'verso'
    | Variable
    | undefined;
  breakBefore?:
    | Globals
    | 'all'
    | 'always'
    | 'auto'
    | 'avoid'
    | 'avoid-column'
    | 'avoid-page'
    | 'avoid-region'
    | 'column'
    | 'left'
    | 'page'
    | 'recto'
    | 'region'
    | 'right'
    | 'verso'
    | Variable
    | undefined;
  breakInside?:
    | Globals
    | 'auto'
    | 'avoid'
    | 'avoid-column'
    | 'avoid-page'
    | 'avoid-region'
    | Variable
    | undefined;
  captionSide?: Globals | 'bottom' | 'top' | Variable | undefined;
  caret?:
    | Globals
    | 'auto'
    | 'bar'
    | 'block'
    | 'currentColor'
    | 'manual'
    | 'transparent'
    | 'underscore'
    | (string & {})
    | undefined;
  caretAnimation?: Globals | 'auto' | 'manual' | Variable | undefined;
  caretColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  caretShape?:
    | Globals
    | 'auto'
    | 'bar'
    | 'block'
    | 'underscore'
    | Variable
    | undefined;
  clear?:
    | Globals
    | 'block-end'
    | 'block-start'
    | 'both'
    | 'both-block'
    | 'both-inline'
    | 'bottom'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | 'top'
    | Variable
    | undefined;
  clip?: Globals | 'auto' | (string & {}) | undefined;
  clipPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'half-border-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  clipRule?: Globals | 'evenodd' | 'nonzero' | Variable | undefined;
  color?: Globals | 'currentColor' | 'transparent' | (string & {}) | undefined;
  colorAdjust?: Globals | 'economy' | 'exact' | Variable | undefined;
  colorInterpolation?:
    | Globals
    | 'auto'
    | 'linearRGB'
    | 'sRGB'
    | Variable
    | undefined;
  colorInterpolationFilters?:
    | Globals
    | 'auto'
    | 'linearRGB'
    | 'sRGB'
    | Variable
    | undefined;
  colorScheme?:
    | Globals
    | 'dark'
    | 'light'
    | 'normal'
    | (string & {})
    | undefined;
  columnCount?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  columnFill?:
    | Globals
    | 'auto'
    | 'balance'
    | 'balance-all'
    | Variable
    | undefined;
  columnGap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  columnHeight?: Globals | Overrides | 'auto' | Variable | undefined;
  columnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  columnRuleBreak?:
    | Globals
    | 'intersection'
    | 'none'
    | 'normal'
    | Variable
    | undefined;
  columnRuleColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  columnRuleInset?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetCap?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetCapEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetCapStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetJunction?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetJunctionEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetJunctionStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleInsetStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  columnRuleStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  columnRuleVisibilityItems?:
    | Globals
    | 'all'
    | 'around'
    | 'between'
    | 'normal'
    | Variable
    | undefined;
  columnRuleWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  columnSpan?: Globals | 'all' | 'auto' | 'none' | Variable | undefined;
  columnWidth?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | Variable
    | undefined;
  columnWrap?: Globals | 'auto' | 'nowrap' | 'wrap' | Variable | undefined;
  columns?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  contain?:
    | Globals
    | 'content'
    | 'inline-size'
    | 'layout'
    | 'none'
    | 'paint'
    | 'size'
    | 'strict'
    | 'style'
    | (string & {})
    | undefined;
  containIntrinsicBlockSize?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  containIntrinsicHeight?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  containIntrinsicInlineSize?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  containIntrinsicSize?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  containIntrinsicWidth?:
    | Globals
    | Overrides
    | 'none'
    | (string & {})
    | undefined;
  container?: Globals | 'none' | (string & {}) | undefined;
  containerName?: Globals | 'none' | (string & {}) | undefined;
  containerType?:
    | Globals
    | 'inline-size'
    | 'normal'
    | 'scroll-state'
    | 'size'
    | (string & {})
    | undefined;
  content?:
    | Globals
    | 'circle'
    | 'close-quote'
    | 'contents'
    | 'disc'
    | 'disclosure-closed'
    | 'disclosure-open'
    | 'no-close-quote'
    | 'no-open-quote'
    | 'none'
    | 'normal'
    | 'open-quote'
    | 'square'
    | (string & {})
    | undefined;
  contentVisibility?:
    | Globals
    | 'auto'
    | 'hidden'
    | 'visible'
    | Variable
    | undefined;
  continue?:
    | Globals
    | '-webkit-legacy'
    | 'collapse'
    | 'discard'
    | 'fragments'
    | 'normal'
    | 'overflow'
    | 'paginate'
    | Variable
    | undefined;
  copyInto?: Globals | 'none' | (string & {}) | undefined;
  corner?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBlockEnd?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBlockEndShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBlockStart?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBlockStartShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottom?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottomLeft?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottomLeftShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottomRight?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottomRightShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerBottomShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerEndEnd?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerEndEndShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerEndStart?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerEndStartShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerInlineEnd?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerInlineEndShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerInlineStart?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerInlineStartShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerLeft?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerLeftShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerRight?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerRightShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerStartEnd?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerStartEndShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerStartStart?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerStartStartShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTop?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTopLeft?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTopLeftShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTopRight?:
    | Globals
    | Overrides
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTopRightShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  cornerTopShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | (string & {})
    | undefined;
  counterIncrement?: Globals | 'none' | (string & {}) | undefined;
  counterReset?: Globals | 'none' | (string & {}) | undefined;
  counterSet?: Globals | 'none' | (string & {}) | undefined;
  cue?: Globals | 'none' | (string & {}) | undefined;
  cueAfter?: Globals | 'none' | (string & {}) | undefined;
  cueBefore?: Globals | 'none' | (string & {}) | undefined;
  cursor?:
    | Globals
    | 'alias'
    | 'all-scroll'
    | 'auto'
    | 'cell'
    | 'col-resize'
    | 'context-menu'
    | 'copy'
    | 'crosshair'
    | 'default'
    | 'e-resize'
    | 'ew-resize'
    | 'grab'
    | 'grabbing'
    | 'help'
    | 'move'
    | 'n-resize'
    | 'ne-resize'
    | 'nesw-resize'
    | 'no-drop'
    | 'none'
    | 'not-allowed'
    | 'ns-resize'
    | 'nw-resize'
    | 'nwse-resize'
    | 'pointer'
    | 'progress'
    | 'row-resize'
    | 's-resize'
    | 'se-resize'
    | 'sw-resize'
    | 'text'
    | 'vertical-text'
    | 'w-resize'
    | 'wait'
    | 'zoom-in'
    | 'zoom-out'
    | (string & {})
    | undefined;
  cx?: Globals | Overrides | (string & {}) | undefined;
  cy?: Globals | Overrides | (string & {}) | undefined;
  d?: Globals | 'none' | (string & {}) | undefined;
  direction?: Globals | 'ltr' | 'rtl' | Variable | undefined;
  display?:
    | Globals
    | 'block'
    | 'contents'
    | 'flex'
    | 'flow'
    | 'flow-root'
    | 'grid'
    | 'grid-lanes'
    | 'inline'
    | 'inline-block'
    | 'inline-flex'
    | 'inline-grid'
    | 'inline-grid-lanes'
    | 'inline-list-item'
    | 'inline-table'
    | 'list-item'
    | 'math'
    | 'none'
    | 'ruby'
    | 'ruby-base'
    | 'ruby-base-container'
    | 'ruby-text'
    | 'ruby-text-container'
    | 'run-in'
    | 'table'
    | 'table-caption'
    | 'table-cell'
    | 'table-column'
    | 'table-column-group'
    | 'table-footer-group'
    | 'table-header-group'
    | 'table-row'
    | 'table-row-group'
    | (string & {})
    | undefined;
  dominantBaseline?:
    | Globals
    | 'alphabetic'
    | 'auto'
    | 'central'
    | 'hanging'
    | 'ideographic'
    | 'mathematical'
    | 'middle'
    | 'text-bottom'
    | 'text-top'
    | Variable
    | undefined;
  dynamicRangeLimit?:
    | Globals
    | 'constrained'
    | 'no-limit'
    | 'standard'
    | (string & {})
    | undefined;
  emptyCells?: Globals | 'hide' | 'show' | Variable | undefined;
  environment?:
    | Globals
    | 'auto'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  environmentIntensity?: Globals | (number & {}) | (string & {}) | undefined;
  environmentMap?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  environmentRotate?: Globals | (string & {}) | undefined;
  eventTrigger?: Globals | 'none' | (string & {}) | undefined;
  eventTriggerName?: Globals | 'none' | (string & {}) | undefined;
  eventTriggerSource?: Globals | 'none' | (string & {}) | undefined;
  fieldSizing?: Globals | 'content' | 'fixed' | Variable | undefined;
  fill?:
    | Globals
    | 'child'
    | 'context-fill'
    | 'context-stroke'
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  fillBreak?:
    | Globals
    | 'bounding-box'
    | 'clone'
    | 'slice'
    | Variable
    | undefined;
  fillColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  fillImage?: Globals | 'child' | 'none' | (string & {}) | undefined;
  fillOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  fillOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'match-parent'
    | 'padding-box'
    | 'stroke-box'
    | Variable
    | undefined;
  fillPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  fillRepeat?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  fillRule?: Globals | 'evenodd' | 'nonzero' | Variable | undefined;
  fillSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  filter?: Globals | 'none' | (string & {}) | undefined;
  fitTolerance?:
    | Globals
    | Overrides
    | 'infinite'
    | 'normal'
    | (string & {})
    | undefined;
  flex?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'content'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  flexBasis?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'content'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  flexDirection?:
    | Globals
    | 'column'
    | 'column-reverse'
    | 'row'
    | 'row-reverse'
    | Variable
    | undefined;
  flexFlow?:
    | Globals
    | 'balance'
    | 'column'
    | 'column-reverse'
    | 'nowrap'
    | 'row'
    | 'row-reverse'
    | 'wrap'
    | 'wrap-reverse'
    | (string & {})
    | undefined;
  flexGrow?: Globals | (number & {}) | (string & {}) | undefined;
  flexLineCount?: Globals | (number & {}) | (string & {}) | undefined;
  flexShrink?: Globals | (number & {}) | (string & {}) | undefined;
  flexWrap?:
    | Globals
    | 'balance'
    | 'nowrap'
    | 'wrap'
    | 'wrap-reverse'
    | (string & {})
    | undefined;
  float?:
    | Globals
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'footnote'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | 'snap-block'
    | 'snap-inline'
    | 'top'
    | Variable
    | undefined;
  floatDefer?:
    | Globals
    | 'last'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  floatOffset?: Globals | Overrides | (string & {}) | undefined;
  floatReference?:
    | Globals
    | 'column'
    | 'inline'
    | 'page'
    | 'region'
    | Variable
    | undefined;
  floodColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  floodOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  flowFrom?: Globals | 'none' | (string & {}) | undefined;
  flowInto?: Globals | 'none' | (string & {}) | undefined;
  flowTolerance?: Globals | (string & {}) | undefined;
  font?:
    | Globals
    | 'caption'
    | 'icon'
    | 'menu'
    | 'message-box'
    | 'small-caption'
    | 'status-bar'
    | (string & {})
    | undefined;
  fontFamily?:
    | Globals
    | 'cursive'
    | 'emoji'
    | 'fangsong'
    | 'fantasy'
    | 'math'
    | 'monospace'
    | 'sans-serif'
    | 'serif'
    | 'system-ui'
    | 'ui-monospace'
    | 'ui-rounded'
    | 'ui-sans-serif'
    | 'ui-serif'
    | (string & {})
    | undefined;
  fontFeatureSettings?: Globals | 'normal' | (string & {}) | undefined;
  fontKerning?: Globals | 'auto' | 'none' | 'normal' | Variable | undefined;
  fontLanguageOverride?: Globals | 'normal' | (string & {}) | undefined;
  fontOpticalSizing?: Globals | 'auto' | 'none' | Variable | undefined;
  fontPalette?:
    | Globals
    | 'dark'
    | 'light'
    | 'normal'
    | (string & {})
    | undefined;
  fontSize?:
    | Globals
    | Overrides
    | 'large'
    | 'larger'
    | 'math'
    | 'medium'
    | 'small'
    | 'smaller'
    | 'x-large'
    | 'x-small'
    | 'xx-large'
    | 'xx-small'
    | 'xxx-large'
    | (string & {})
    | undefined;
  fontSizeAdjust?:
    | Globals
    | 'from-font'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  fontSmooth?:
    | Globals
    | Overrides
    | 'always'
    | 'auto'
    | 'large'
    | 'medium'
    | 'never'
    | 'small'
    | 'x-large'
    | 'x-small'
    | 'xx-large'
    | 'xx-small'
    | 'xxx-large'
    | Variable
    | undefined;
  fontStretch?:
    | Globals
    | 'condensed'
    | 'expanded'
    | 'extra-condensed'
    | 'extra-expanded'
    | 'normal'
    | 'semi-condensed'
    | 'semi-expanded'
    | 'ultra-condensed'
    | 'ultra-expanded'
    | (string & {})
    | undefined;
  fontStyle?:
    | Globals
    | 'italic'
    | 'left'
    | 'normal'
    | 'oblique'
    | 'right'
    | (string & {})
    | undefined;
  fontSynthesis?:
    | Globals
    | 'none'
    | 'position'
    | 'small-caps'
    | 'style'
    | 'weight'
    | (string & {})
    | undefined;
  fontSynthesisPosition?: Globals | 'auto' | 'none' | Variable | undefined;
  fontSynthesisSmallCaps?: Globals | 'auto' | 'none' | Variable | undefined;
  fontSynthesisStyle?:
    | Globals
    | 'auto'
    | 'none'
    | 'oblique-only'
    | Variable
    | undefined;
  fontSynthesisWeight?: Globals | 'auto' | 'none' | Variable | undefined;
  fontVariant?:
    | Globals
    | 'all-petite-caps'
    | 'all-small-caps'
    | 'common-ligatures'
    | 'contextual'
    | 'diagonal-fractions'
    | 'discretionary-ligatures'
    | 'emoji'
    | 'full-width'
    | 'historical-forms'
    | 'historical-ligatures'
    | 'jis04'
    | 'jis78'
    | 'jis83'
    | 'jis90'
    | 'lining-nums'
    | 'no-common-ligatures'
    | 'no-contextual'
    | 'no-discretionary-ligatures'
    | 'no-historical-ligatures'
    | 'none'
    | 'normal'
    | 'oldstyle-nums'
    | 'ordinal'
    | 'petite-caps'
    | 'proportional-nums'
    | 'proportional-width'
    | 'ruby'
    | 'simplified'
    | 'slashed-zero'
    | 'small-caps'
    | 'stacked-fractions'
    | 'sub'
    | 'super'
    | 'tabular-nums'
    | 'text'
    | 'titling-caps'
    | 'traditional'
    | 'unicase'
    | 'unicode'
    | (string & {})
    | undefined;
  fontVariantAlternates?:
    | Globals
    | 'historical-forms'
    | 'normal'
    | (string & {})
    | undefined;
  fontVariantCaps?:
    | Globals
    | 'all-petite-caps'
    | 'all-small-caps'
    | 'normal'
    | 'petite-caps'
    | 'small-caps'
    | 'titling-caps'
    | 'unicase'
    | Variable
    | undefined;
  fontVariantEastAsian?:
    | Globals
    | 'full-width'
    | 'jis04'
    | 'jis78'
    | 'jis83'
    | 'jis90'
    | 'normal'
    | 'proportional-width'
    | 'ruby'
    | 'simplified'
    | 'traditional'
    | (string & {})
    | undefined;
  fontVariantEmoji?:
    | Globals
    | 'emoji'
    | 'normal'
    | 'text'
    | 'unicode'
    | Variable
    | undefined;
  fontVariantLigatures?:
    | Globals
    | 'common-ligatures'
    | 'contextual'
    | 'discretionary-ligatures'
    | 'historical-ligatures'
    | 'no-common-ligatures'
    | 'no-contextual'
    | 'no-discretionary-ligatures'
    | 'no-historical-ligatures'
    | 'none'
    | 'normal'
    | (string & {})
    | undefined;
  fontVariantNumeric?:
    | Globals
    | 'diagonal-fractions'
    | 'lining-nums'
    | 'normal'
    | 'oldstyle-nums'
    | 'ordinal'
    | 'proportional-nums'
    | 'slashed-zero'
    | 'stacked-fractions'
    | 'tabular-nums'
    | (string & {})
    | undefined;
  fontVariantPosition?:
    | Globals
    | 'normal'
    | 'sub'
    | 'super'
    | Variable
    | undefined;
  fontVariationSettings?: Globals | 'normal' | (string & {}) | undefined;
  fontWeight?:
    | Globals
    | 'bold'
    | 'bolder'
    | 'lighter'
    | 'normal'
    | (number & {})
    | (string & {})
    | undefined;
  fontWidth?:
    | Globals
    | 'condensed'
    | 'expanded'
    | 'extra-condensed'
    | 'extra-expanded'
    | 'normal'
    | 'semi-condensed'
    | 'semi-expanded'
    | 'ultra-condensed'
    | 'ultra-expanded'
    | (string & {})
    | undefined;
  footnoteDisplay?:
    | Globals
    | 'block'
    | 'compact'
    | 'inline'
    | Variable
    | undefined;
  footnotePolicy?: Globals | 'auto' | 'block' | 'line' | Variable | undefined;
  forcedColorAdjust?:
    | Globals
    | 'auto'
    | 'none'
    | 'preserve-parent-color'
    | Variable
    | undefined;
  frameSizing?:
    | Globals
    | 'auto'
    | 'content-block-size'
    | 'content-height'
    | 'content-inline-size'
    | 'content-width'
    | Variable
    | undefined;
  frontLimit?: Globals | Overrides | 'max' | Variable | undefined;
  gap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  glyphOrientationVertical?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  grid?: Globals | 'none' | (string & {}) | undefined;
  gridArea?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridAutoColumns?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | (string & {})
    | undefined;
  gridAutoFlow?:
    | Globals
    | 'column'
    | 'dense'
    | 'row'
    | (string & {})
    | undefined;
  gridAutoRows?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | (string & {})
    | undefined;
  gridColumn?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridColumnEnd?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridColumnGap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  gridColumnStart?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  gridGap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  gridRow?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridRowEnd?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridRowGap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  gridRowStart?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridTemplate?: Globals | 'none' | (string & {}) | undefined;
  gridTemplateAreas?: Globals | 'none' | (string & {}) | undefined;
  gridTemplateColumns?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'subgrid'
    | (string & {})
    | undefined;
  gridTemplateRows?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'subgrid'
    | (string & {})
    | undefined;
  hangingPunctuation?:
    | Globals
    | 'allow-end'
    | 'first'
    | 'force-end'
    | 'last'
    | 'none'
    | (string & {})
    | undefined;
  height?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  hyphenateCharacter?: Globals | 'auto' | (string & {}) | undefined;
  hyphenateLimitChars?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  hyphenateLimitLast?:
    | Globals
    | 'always'
    | 'column'
    | 'none'
    | 'page'
    | 'spread'
    | Variable
    | undefined;
  hyphenateLimitLines?:
    | Globals
    | 'no-limit'
    | (number & {})
    | (string & {})
    | undefined;
  hyphenateLimitZone?: Globals | Overrides | (string & {}) | undefined;
  hyphens?: Globals | 'auto' | 'manual' | 'none' | Variable | undefined;
  imageAnimation?:
    | Globals
    | 'normal'
    | 'paused'
    | 'running'
    | 'stopped'
    | Variable
    | undefined;
  imageOrientation?:
    | Globals
    | 'flip'
    | 'from-image'
    | 'none'
    | (string & {})
    | undefined;
  imageRendering?:
    | Globals
    | 'auto'
    | 'crisp-edges'
    | 'high-quality'
    | 'pixelated'
    | 'smooth'
    | Variable
    | undefined;
  imageResolution?: Globals | 'from-image' | (string & {}) | undefined;
  imeMode?:
    | Globals
    | 'active'
    | 'auto'
    | 'disabled'
    | 'inactive'
    | 'normal'
    | Variable
    | undefined;
  initialLetter?:
    | Globals
    | 'normal'
    | (number & {})
    | (string & {})
    | undefined;
  initialLetterAlign?:
    | Globals
    | 'alphabetic'
    | 'auto'
    | 'border-box'
    | 'hanging'
    | 'ideographic'
    | 'leading'
    | Variable
    | undefined;
  initialLetterWrap?:
    | Globals
    | Overrides
    | 'all'
    | 'first'
    | 'grid'
    | 'none'
    | (string & {})
    | undefined;
  inlineSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  inlineSizing?: Globals | 'normal' | 'stretch' | Variable | undefined;
  inputSecurity?: Globals | 'auto' | 'none' | Variable | undefined;
  inset?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetArea?:
    | Globals
    | 'back'
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'end'
    | 'front'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'origin'
    | 'right'
    | 'self-block-end'
    | 'self-block-start'
    | 'self-end'
    | 'self-inline-end'
    | 'self-inline-start'
    | 'self-start'
    | 'self-x-end'
    | 'self-x-start'
    | 'self-y-end'
    | 'self-y-start'
    | 'span-all'
    | 'span-back'
    | 'span-block-end'
    | 'span-block-start'
    | 'span-bottom'
    | 'span-end'
    | 'span-front'
    | 'span-inline-end'
    | 'span-inline-start'
    | 'span-left'
    | 'span-right'
    | 'span-self-block-end'
    | 'span-self-block-start'
    | 'span-self-end'
    | 'span-self-inline-end'
    | 'span-self-inline-start'
    | 'span-self-start'
    | 'span-self-x-end'
    | 'span-self-x-start'
    | 'span-self-y-end'
    | 'span-self-y-start'
    | 'span-start'
    | 'span-top'
    | 'span-x-end'
    | 'span-x-self-end'
    | 'span-x-self-start'
    | 'span-x-start'
    | 'span-y-end'
    | 'span-y-self-end'
    | 'span-y-self-start'
    | 'span-y-start'
    | 'start'
    | 'top'
    | 'x-end'
    | 'x-self-end'
    | 'x-self-start'
    | 'x-start'
    | 'y-end'
    | 'y-self-end'
    | 'y-self-start'
    | 'y-start'
    | (string & {})
    | undefined;
  insetBack?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlockEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlockStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBottom?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetFront?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInline?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInlineEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInlineStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetLeft?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetRight?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetTop?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  interactivity?: Globals | 'auto' | 'inert' | Variable | undefined;
  interestDelay?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayEnd?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayStart?: Globals | 'normal' | (string & {}) | undefined;
  interpolateSize?:
    | Globals
    | 'allow-keywords'
    | 'numeric-only'
    | Variable
    | undefined;
  isolation?: Globals | 'auto' | 'isolate' | Variable | undefined;
  justifyContent?:
    | Globals
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'left'
    | 'normal'
    | 'right'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  justifyItems?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'left'
    | 'legacy'
    | 'normal'
    | 'right'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  justifySelf?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'auto'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'left'
    | 'normal'
    | 'right'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  justifyTracks?:
    | Globals
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'left'
    | 'normal'
    | 'right'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  left?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  letterSpacing?: Globals | Overrides | 'normal' | Variable | undefined;
  lightingColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  lineBreak?:
    | Globals
    | 'anywhere'
    | 'auto'
    | 'loose'
    | 'normal'
    | 'strict'
    | Variable
    | undefined;
  lineClamp?:
    | Globals
    | 'auto'
    | 'ellipsis'
    | 'no-ellipsis'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  lineFitEdge?:
    | Globals
    | 'ideographic'
    | 'ideographic-ink'
    | 'leading'
    | 'text'
    | (string & {})
    | undefined;
  lineGrid?: Globals | 'create' | 'match-parent' | Variable | undefined;
  lineHeight?:
    | Globals
    | Overrides
    | 'normal'
    | (number & {})
    | (string & {})
    | undefined;
  lineHeightStep?: Globals | Overrides | Variable | undefined;
  linePadding?: Globals | Overrides | Variable | undefined;
  lineSnap?: Globals | 'baseline' | 'contain' | 'none' | Variable | undefined;
  linkParameters?: Globals | 'none' | (string & {}) | undefined;
  listStyle?:
    | Globals
    | 'inside'
    | 'none'
    | 'outside'
    | (string & {})
    | undefined;
  listStyleImage?: Globals | 'none' | (string & {}) | undefined;
  listStylePosition?: Globals | 'inside' | 'outside' | Variable | undefined;
  listStyleType?: Globals | 'none' | (string & {}) | undefined;
  margin?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlockEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlockStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBottom?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBreak?: Globals | 'auto' | 'discard' | 'keep' | Variable | undefined;
  marginInline?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginInlineEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginInlineStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginLeft?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginRight?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginTop?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginTrim?:
    | Globals
    | 'all'
    | 'block'
    | 'block-end'
    | 'block-start'
    | 'in-flow'
    | 'none'
    | (string & {})
    | undefined;
  marker?: Globals | 'none' | (string & {}) | undefined;
  markerEnd?: Globals | 'none' | (string & {}) | undefined;
  markerMid?: Globals | 'none' | (string & {}) | undefined;
  markerSide?: Globals | 'match-parent' | 'match-self' | Variable | undefined;
  markerStart?: Globals | 'none' | (string & {}) | undefined;
  mask?:
    | Globals
    | Overrides
    | 'add'
    | 'alpha'
    | 'block-end'
    | 'block-start'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'exclude'
    | 'fill-box'
    | 'half-border-box'
    | 'inline-end'
    | 'inline-start'
    | 'intersect'
    | 'left'
    | 'luminance'
    | 'margin-box'
    | 'match-source'
    | 'no-clip'
    | 'no-repeat'
    | 'none'
    | 'padding-box'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'right'
    | 'round'
    | 'space'
    | 'stroke-box'
    | 'subtract'
    | 'top'
    | 'view-box'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  maskBorder?:
    | Globals
    | 'alpha'
    | 'luminance'
    | 'none'
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  maskBorderMode?: Globals | 'alpha' | 'luminance' | Variable | undefined;
  maskBorderOutset?:
    | Globals
    | Overrides
    | (number & {})
    | (string & {})
    | undefined;
  maskBorderRepeat?:
    | Globals
    | 'repeat'
    | 'round'
    | 'space'
    | 'stretch'
    | (string & {})
    | undefined;
  maskBorderSlice?: Globals | (number & {}) | (string & {}) | undefined;
  maskBorderSource?: Globals | 'none' | (string & {}) | undefined;
  maskBorderWidth?:
    | Globals
    | Overrides
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  maskClip?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'no-clip'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  maskComposite?:
    | Globals
    | 'add'
    | 'exclude'
    | 'intersect'
    | 'subtract'
    | (string & {})
    | undefined;
  maskImage?: Globals | 'none' | (string & {}) | undefined;
  maskMode?:
    | Globals
    | 'alpha'
    | 'luminance'
    | 'match-source'
    | (string & {})
    | undefined;
  maskOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  maskPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  maskRepeat?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  maskSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  maskType?: Globals | 'alpha' | 'luminance' | Variable | undefined;
  masonryAutoFlow?:
    | Globals
    | 'definite-first'
    | 'next'
    | 'ordered'
    | 'pack'
    | (string & {})
    | undefined;
  mathDepth?: Globals | 'auto-add' | (number & {}) | (string & {}) | undefined;
  mathShift?: Globals | 'compact' | 'normal' | Variable | undefined;
  mathStyle?: Globals | 'compact' | 'normal' | Variable | undefined;
  maxBlockSize?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxHeight?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxInlineSize?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxLines?:
    | Globals
    | 'auto'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  maxSize?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxWidth?:
    | Globals
    | Overrides
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  minBlockSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  minHeight?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  minInlineSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  minIntrinsicSizing?:
    | Globals
    | 'legacy'
    | 'zero-if-extrinsic'
    | 'zero-if-scroll'
    | (string & {})
    | undefined;
  minSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  minWidth?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  mixBlendMode?:
    | Globals
    | 'color'
    | 'color-burn'
    | 'color-dodge'
    | 'darken'
    | 'difference'
    | 'exclusion'
    | 'hard-light'
    | 'hue'
    | 'lighten'
    | 'luminosity'
    | 'multiply'
    | 'normal'
    | 'overlay'
    | 'plus-darker'
    | 'plus-lighter'
    | 'saturation'
    | 'screen'
    | 'soft-light'
    | Variable
    | undefined;
  motion?:
    | Globals
    | Overrides
    | 'auto'
    | 'block-end'
    | 'block-start'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'fill-box'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'normal'
    | 'padding-box'
    | 'right'
    | 'stroke-box'
    | 'top'
    | 'view-box'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  motionDistance?: Globals | Overrides | (string & {}) | undefined;
  motionPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  motionRotation?: Globals | 'auto' | 'reverse' | (string & {}) | undefined;
  msAccelerator?: Globals | 'false' | 'true' | Variable | undefined;
  msBlockProgression?:
    | Globals
    | 'bt'
    | 'lr'
    | 'rl'
    | 'tb'
    | Variable
    | undefined;
  msContentZoomChaining?: Globals | 'chained' | 'none' | Variable | undefined;
  msContentZoomLimit?: Globals | (string & {}) | undefined;
  msContentZoomLimitMax?: Globals | (string & {}) | undefined;
  msContentZoomLimitMin?: Globals | (string & {}) | undefined;
  msContentZoomSnap?:
    | Globals
    | 'mandatory'
    | 'none'
    | 'proximity'
    | (string & {})
    | undefined;
  msContentZoomSnapPoints?: Globals | (string & {}) | undefined;
  msContentZoomSnapType?:
    | Globals
    | 'mandatory'
    | 'none'
    | 'proximity'
    | Variable
    | undefined;
  msContentZooming?: Globals | 'none' | 'zoom' | Variable | undefined;
  msFilter?: Globals | (string & {}) | undefined;
  msFlex?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'content'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'none'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  msFlexDirection?:
    | Globals
    | 'column'
    | 'column-reverse'
    | 'row'
    | 'row-reverse'
    | Variable
    | undefined;
  msFlexPositive?: Globals | (number & {}) | (string & {}) | undefined;
  msFlowFrom?: Globals | 'none' | (string & {}) | undefined;
  msFlowInto?: Globals | 'none' | (string & {}) | undefined;
  msGridColumns?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | 'none'
    | (string & {})
    | undefined;
  msGridRows?:
    | Globals
    | Overrides
    | 'auto'
    | 'max-content'
    | 'min-content'
    | 'none'
    | (string & {})
    | undefined;
  msHighContrastAdjust?: Globals | 'auto' | 'none' | Variable | undefined;
  msHyphenateLimitChars?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  msHyphenateLimitLines?:
    | Globals
    | 'no-limit'
    | (number & {})
    | (string & {})
    | undefined;
  msHyphenateLimitZone?: Globals | Overrides | (string & {}) | undefined;
  msHyphens?: Globals | 'auto' | 'manual' | 'none' | Variable | undefined;
  msImeAlign?: Globals | 'after' | 'auto' | Variable | undefined;
  msImeMode?: Globals | (string & {}) | undefined;
  msLineBreak?:
    | Globals
    | 'anywhere'
    | 'auto'
    | 'loose'
    | 'normal'
    | 'strict'
    | Variable
    | undefined;
  msOrder?: Globals | (number & {}) | (string & {}) | undefined;
  msOverflowStyle?:
    | Globals
    | '-ms-autohiding-scrollbar'
    | 'auto'
    | 'none'
    | 'scrollbar'
    | Variable
    | undefined;
  msOverflowX?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  msOverflowY?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  msScrollChaining?: Globals | 'chained' | 'none' | Variable | undefined;
  msScrollLimit?: Globals | (string & {}) | undefined;
  msScrollLimitXMax?: Globals | Overrides | 'auto' | Variable | undefined;
  msScrollLimitXMin?: Globals | Overrides | Variable | undefined;
  msScrollLimitYMax?: Globals | Overrides | 'auto' | Variable | undefined;
  msScrollLimitYMin?: Globals | Overrides | Variable | undefined;
  msScrollRails?: Globals | 'none' | 'railed' | Variable | undefined;
  msScrollSnapPointsX?: Globals | (string & {}) | undefined;
  msScrollSnapPointsY?: Globals | (string & {}) | undefined;
  msScrollSnapType?:
    | Globals
    | 'mandatory'
    | 'none'
    | 'proximity'
    | Variable
    | undefined;
  msScrollSnapX?: Globals | (string & {}) | undefined;
  msScrollSnapY?: Globals | (string & {}) | undefined;
  msScrollTranslation?:
    | Globals
    | 'none'
    | 'vertical-to-horizontal'
    | Variable
    | undefined;
  msScrollbarArrowColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarBaseColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarDarkshadowColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarFaceColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarHighlightColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarShadowColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msScrollbarTrackColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  msTextAutospace?:
    | Globals
    | 'ideograph-alpha'
    | 'ideograph-numeric'
    | 'ideograph-parenthesis'
    | 'ideograph-space'
    | 'none'
    | Variable
    | undefined;
  msTextCombineHorizontal?:
    | Globals
    | 'all'
    | 'digits'
    | 'none'
    | (string & {})
    | undefined;
  msTextOverflow?:
    | Globals
    | 'clip'
    | 'ellipsis'
    | 'fade'
    | (string & {})
    | undefined;
  msTouchAction?:
    | Globals
    | 'auto'
    | 'manipulation'
    | 'none'
    | 'pan-down'
    | 'pan-left'
    | 'pan-right'
    | 'pan-up'
    | 'pan-x'
    | 'pan-y'
    | 'pinch-zoom'
    | (string & {})
    | undefined;
  msTouchSelect?: Globals | 'grippers' | 'none' | Variable | undefined;
  msTransform?: Globals | 'none' | (string & {}) | undefined;
  msTransformOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  msTransition?:
    | Globals
    | 'all'
    | 'allow-discrete'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'none'
    | 'normal'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  msTransitionDelay?: Globals | (string & {}) | undefined;
  msTransitionDuration?: Globals | (string & {}) | undefined;
  msTransitionProperty?: Globals | 'all' | 'none' | (string & {}) | undefined;
  msTransitionTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  msUserSelect?: Globals | 'element' | 'none' | 'text' | Variable | undefined;
  msWordBreak?:
    | Globals
    | 'auto-phrase'
    | 'break-all'
    | 'break-word'
    | 'keep-all'
    | 'manual'
    | 'normal'
    | Variable
    | undefined;
  msWrapFlow?:
    | Globals
    | 'auto'
    | 'both'
    | 'clear'
    | 'end'
    | 'maximum'
    | 'start'
    | Variable
    | undefined;
  msWrapMargin?: Globals | Overrides | Variable | undefined;
  msWrapThrough?: Globals | 'none' | 'wrap' | Variable | undefined;
  msWritingMode?:
    | Globals
    | 'horizontal-tb'
    | 'sideways-lr'
    | 'sideways-rl'
    | 'vertical-lr'
    | 'vertical-rl'
    | Variable
    | undefined;
  navDown?: Globals | 'auto' | (string & {}) | undefined;
  navLeft?: Globals | 'auto' | (string & {}) | undefined;
  navRight?: Globals | 'auto' | (string & {}) | undefined;
  navUp?: Globals | 'auto' | (string & {}) | undefined;
  objectFit?:
    | Globals
    | 'contain'
    | 'cover'
    | 'fill'
    | 'none'
    | 'scale-down'
    | Variable
    | undefined;
  objectPosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  objectViewBox?: Globals | 'none' | (string & {}) | undefined;
  offset?:
    | Globals
    | Overrides
    | 'auto'
    | 'block-end'
    | 'block-start'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'fill-box'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'normal'
    | 'padding-box'
    | 'right'
    | 'stroke-box'
    | 'top'
    | 'view-box'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  offsetAnchor?:
    | Globals
    | Overrides
    | 'auto'
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  offsetBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetBlockEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetBlockStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetDistance?: Globals | Overrides | (string & {}) | undefined;
  offsetInline?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetInlineEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetInlineStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  offsetPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  offsetPosition?:
    | Globals
    | Overrides
    | 'auto'
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'normal'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  offsetRotate?: Globals | 'auto' | 'reverse' | (string & {}) | undefined;
  offsetRotation?: Globals | 'auto' | 'reverse' | (string & {}) | undefined;
  opacity?: Globals | (number & {}) | (string & {}) | undefined;
  order?: Globals | (number & {}) | (string & {}) | undefined;
  orphans?: Globals | (number & {}) | (string & {}) | undefined;
  outline?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'auto'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  outlineColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  outlineOffset?: Globals | Overrides | 'inset' | Variable | undefined;
  outlineStyle?:
    | Globals
    | 'auto'
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | Variable
    | undefined;
  outlineWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | Variable
    | undefined;
  overflow?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | (string & {})
    | undefined;
  overflowAnchor?: Globals | 'auto' | 'none' | Variable | undefined;
  overflowBlock?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  overflowClipBox?:
    | Globals
    | 'content-box'
    | 'padding-box'
    | Variable
    | undefined;
  overflowClipMargin?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginBlock?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginBlockEnd?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginBlockStart?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginBottom?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginInline?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginInlineEnd?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginInlineStart?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginLeft?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginRight?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowClipMarginTop?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowInline?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  overflowWrap?:
    | Globals
    | 'anywhere'
    | 'break-word'
    | 'normal'
    | Variable
    | undefined;
  overflowX?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  overflowY?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'scroll'
    | 'visible'
    | Variable
    | undefined;
  overlay?: Globals | 'auto' | 'none' | Variable | undefined;
  overscrollBehavior?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | (string & {})
    | undefined;
  overscrollBehaviorBlock?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | Variable
    | undefined;
  overscrollBehaviorInline?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | Variable
    | undefined;
  overscrollBehaviorX?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | Variable
    | undefined;
  overscrollBehaviorY?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | Variable
    | undefined;
  overscrollContainerType?:
    | Globals
    | 'auto'
    | 'none'
    | 'overlay'
    | 'push'
    | Variable
    | undefined;
  padding?: Globals | Overrides | (string & {}) | undefined;
  paddingBlock?: Globals | Overrides | (string & {}) | undefined;
  paddingBlockEnd?: Globals | Overrides | (string & {}) | undefined;
  paddingBlockStart?: Globals | Overrides | (string & {}) | undefined;
  paddingBottom?: Globals | Overrides | (string & {}) | undefined;
  paddingInline?: Globals | Overrides | (string & {}) | undefined;
  paddingInlineEnd?: Globals | Overrides | (string & {}) | undefined;
  paddingInlineStart?: Globals | Overrides | (string & {}) | undefined;
  paddingLeft?: Globals | Overrides | (string & {}) | undefined;
  paddingRight?: Globals | Overrides | (string & {}) | undefined;
  paddingTop?: Globals | Overrides | (string & {}) | undefined;
  page?: Globals | 'auto' | (string & {}) | undefined;
  pageBreakAfter?:
    | Globals
    | 'always'
    | 'auto'
    | 'avoid'
    | 'left'
    | 'recto'
    | 'right'
    | 'verso'
    | Variable
    | undefined;
  pageBreakBefore?:
    | Globals
    | 'always'
    | 'auto'
    | 'avoid'
    | 'left'
    | 'recto'
    | 'right'
    | 'verso'
    | Variable
    | undefined;
  pageBreakInside?: Globals | 'auto' | 'avoid' | Variable | undefined;
  paintOrder?:
    | Globals
    | 'fill'
    | 'markers'
    | 'normal'
    | 'stroke'
    | (string & {})
    | undefined;
  pathLength?: Globals | Overrides | 'none' | Variable | undefined;
  pause?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  pauseAfter?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  pauseBefore?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  perspective?: Globals | Overrides | 'none' | Variable | undefined;
  perspectiveOrigin?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  placeContent?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'space-around'
    | 'space-between'
    | 'space-evenly'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  placeItems?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  placeSelf?:
    | Globals
    | 'anchor-center'
    | 'anchor-origin'
    | 'auto'
    | 'baseline'
    | 'center'
    | 'end'
    | 'flex-end'
    | 'flex-start'
    | 'flow-end'
    | 'flow-start'
    | 'normal'
    | 'self-end'
    | 'self-start'
    | 'start'
    | 'stretch'
    | (string & {})
    | undefined;
  pointerEvents?:
    | Globals
    | 'all'
    | 'auto'
    | 'bounding-box'
    | 'fill'
    | 'none'
    | 'painted'
    | 'stroke'
    | 'visible'
    | 'visibleFill'
    | 'visiblePainted'
    | 'visibleStroke'
    | Variable
    | undefined;
  pointerTimeline?: Globals | 'none' | (string & {}) | undefined;
  pointerTimelineAxis?:
    | Globals
    | 'block'
    | 'inline'
    | 'x'
    | 'y'
    | (string & {})
    | undefined;
  pointerTimelineName?: Globals | 'none' | (string & {}) | undefined;
  portalAction?:
    | Globals
    | 'none'
    | 'orbit'
    | 'pan'
    | 'pan-block'
    | 'pan-inline'
    | 'pan-x'
    | 'pan-y'
    | 'pan-z'
    | 'resize'
    | (string & {})
    | undefined;
  portalStage?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  portalTransform?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  position?:
    | Globals
    | 'absolute'
    | 'fixed'
    | 'relative'
    | 'spatial-absolute'
    | 'static'
    | 'sticky'
    | Variable
    | undefined;
  positionAnchor?:
    | Globals
    | 'auto'
    | 'match-parent'
    | 'none'
    | 'normal'
    | (string & {})
    | undefined;
  positionArea?:
    | Globals
    | 'back'
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'end'
    | 'front'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'origin'
    | 'right'
    | 'self-block-end'
    | 'self-block-start'
    | 'self-end'
    | 'self-inline-end'
    | 'self-inline-start'
    | 'self-start'
    | 'self-x-end'
    | 'self-x-start'
    | 'self-y-end'
    | 'self-y-start'
    | 'span-all'
    | 'span-back'
    | 'span-block-end'
    | 'span-block-start'
    | 'span-bottom'
    | 'span-end'
    | 'span-front'
    | 'span-inline-end'
    | 'span-inline-start'
    | 'span-left'
    | 'span-right'
    | 'span-self-block-end'
    | 'span-self-block-start'
    | 'span-self-end'
    | 'span-self-inline-end'
    | 'span-self-inline-start'
    | 'span-self-start'
    | 'span-self-x-end'
    | 'span-self-x-start'
    | 'span-self-y-end'
    | 'span-self-y-start'
    | 'span-start'
    | 'span-top'
    | 'span-x-end'
    | 'span-x-self-end'
    | 'span-x-self-start'
    | 'span-x-start'
    | 'span-y-end'
    | 'span-y-self-end'
    | 'span-y-self-start'
    | 'span-y-start'
    | 'start'
    | 'top'
    | 'x-end'
    | 'x-self-end'
    | 'x-self-start'
    | 'x-start'
    | 'y-end'
    | 'y-self-end'
    | 'y-self-start'
    | 'y-start'
    | (string & {})
    | undefined;
  positionContext?: Globals | 'anchor' | 'container' | Variable | undefined;
  positionTry?:
    | Globals
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'end'
    | 'flip-block'
    | 'flip-inline'
    | 'flip-start'
    | 'flip-x'
    | 'flip-y'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | 'self-block-end'
    | 'self-block-start'
    | 'self-end'
    | 'self-inline-end'
    | 'self-inline-start'
    | 'self-start'
    | 'self-x-end'
    | 'self-x-start'
    | 'self-y-end'
    | 'self-y-start'
    | 'span-all'
    | 'span-block-end'
    | 'span-block-start'
    | 'span-bottom'
    | 'span-end'
    | 'span-inline-end'
    | 'span-inline-start'
    | 'span-left'
    | 'span-right'
    | 'span-self-block-end'
    | 'span-self-block-start'
    | 'span-self-end'
    | 'span-self-inline-end'
    | 'span-self-inline-start'
    | 'span-self-start'
    | 'span-self-x-end'
    | 'span-self-x-start'
    | 'span-self-y-end'
    | 'span-self-y-start'
    | 'span-start'
    | 'span-top'
    | 'span-x-end'
    | 'span-x-self-end'
    | 'span-x-self-start'
    | 'span-x-start'
    | 'span-y-end'
    | 'span-y-self-end'
    | 'span-y-self-start'
    | 'span-y-start'
    | 'start'
    | 'top'
    | 'x-end'
    | 'x-self-end'
    | 'x-self-start'
    | 'x-start'
    | 'y-end'
    | 'y-self-end'
    | 'y-self-start'
    | 'y-start'
    | (string & {})
    | undefined;
  positionTryFallbacks?:
    | Globals
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'end'
    | 'flip-block'
    | 'flip-inline'
    | 'flip-start'
    | 'flip-x'
    | 'flip-y'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | 'self-block-end'
    | 'self-block-start'
    | 'self-end'
    | 'self-inline-end'
    | 'self-inline-start'
    | 'self-start'
    | 'self-x-end'
    | 'self-x-start'
    | 'self-y-end'
    | 'self-y-start'
    | 'span-all'
    | 'span-block-end'
    | 'span-block-start'
    | 'span-bottom'
    | 'span-end'
    | 'span-inline-end'
    | 'span-inline-start'
    | 'span-left'
    | 'span-right'
    | 'span-self-block-end'
    | 'span-self-block-start'
    | 'span-self-end'
    | 'span-self-inline-end'
    | 'span-self-inline-start'
    | 'span-self-start'
    | 'span-self-x-end'
    | 'span-self-x-start'
    | 'span-self-y-end'
    | 'span-self-y-start'
    | 'span-start'
    | 'span-top'
    | 'span-x-end'
    | 'span-x-self-end'
    | 'span-x-self-start'
    | 'span-x-start'
    | 'span-y-end'
    | 'span-y-self-end'
    | 'span-y-self-start'
    | 'span-y-start'
    | 'start'
    | 'top'
    | 'x-end'
    | 'x-self-end'
    | 'x-self-start'
    | 'x-start'
    | 'y-end'
    | 'y-self-end'
    | 'y-self-start'
    | 'y-start'
    | (string & {})
    | undefined;
  positionTryOptions?:
    | Globals
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'end'
    | 'flip-block'
    | 'flip-inline'
    | 'flip-start'
    | 'flip-x'
    | 'flip-y'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | 'self-block-end'
    | 'self-block-start'
    | 'self-end'
    | 'self-inline-end'
    | 'self-inline-start'
    | 'self-start'
    | 'self-x-end'
    | 'self-x-start'
    | 'self-y-end'
    | 'self-y-start'
    | 'span-all'
    | 'span-block-end'
    | 'span-block-start'
    | 'span-bottom'
    | 'span-end'
    | 'span-inline-end'
    | 'span-inline-start'
    | 'span-left'
    | 'span-right'
    | 'span-self-block-end'
    | 'span-self-block-start'
    | 'span-self-end'
    | 'span-self-inline-end'
    | 'span-self-inline-start'
    | 'span-self-start'
    | 'span-self-x-end'
    | 'span-self-x-start'
    | 'span-self-y-end'
    | 'span-self-y-start'
    | 'span-start'
    | 'span-top'
    | 'span-x-end'
    | 'span-x-self-end'
    | 'span-x-self-start'
    | 'span-x-start'
    | 'span-y-end'
    | 'span-y-self-end'
    | 'span-y-self-start'
    | 'span-y-start'
    | 'start'
    | 'top'
    | 'x-end'
    | 'x-self-end'
    | 'x-self-start'
    | 'x-start'
    | 'y-end'
    | 'y-self-end'
    | 'y-self-start'
    | 'y-start'
    | (string & {})
    | undefined;
  positionTryOrder?:
    | Globals
    | 'most-block-size'
    | 'most-height'
    | 'most-inline-size'
    | 'most-width'
    | 'normal'
    | Variable
    | undefined;
  positionVisibility?:
    | Globals
    | 'always'
    | 'anchor-valid'
    | 'anchor-visible'
    | 'anchors-valid'
    | 'anchors-visible'
    | 'no-overflow'
    | (string & {})
    | undefined;
  printColorAdjust?: Globals | 'economy' | 'exact' | Variable | undefined;
  quotes?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  r?: Globals | Overrides | (string & {}) | undefined;
  readingFlow?:
    | Globals
    | 'flex-flow'
    | 'flex-visual'
    | 'grid-columns'
    | 'grid-order'
    | 'grid-rows'
    | 'normal'
    | 'source-order'
    | Variable
    | undefined;
  readingOrder?: Globals | (number & {}) | (string & {}) | undefined;
  regionFragment?: Globals | 'auto' | 'break' | Variable | undefined;
  resize?:
    | Globals
    | 'block'
    | 'both'
    | 'horizontal'
    | 'inline'
    | 'none'
    | 'vertical'
    | Variable
    | undefined;
  rest?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  restAfter?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  restBefore?:
    | Globals
    | 'medium'
    | 'none'
    | 'strong'
    | 'weak'
    | 'x-strong'
    | 'x-weak'
    | (string & {})
    | undefined;
  right?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  rotate?: Globals | 'none' | (string & {}) | undefined;
  rowGap?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'normal'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  rowRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  rowRuleBreak?:
    | Globals
    | 'intersection'
    | 'none'
    | 'normal'
    | Variable
    | undefined;
  rowRuleColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  rowRuleInset?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetCap?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetCapEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetCapStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetJunction?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetJunctionEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetJunctionStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleInsetStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  rowRuleStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  rowRuleVisibilityItems?:
    | Globals
    | 'all'
    | 'around'
    | 'between'
    | 'normal'
    | Variable
    | undefined;
  rowRuleWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  rubyAlign?:
    | Globals
    | 'center'
    | 'space-around'
    | 'space-between'
    | 'start'
    | Variable
    | undefined;
  rubyMerge?:
    | Globals
    | 'auto'
    | 'collapse'
    | 'merge'
    | 'separate'
    | Variable
    | undefined;
  rubyOverhang?: Globals | 'auto' | 'none' | 'spaces' | Variable | undefined;
  rubyPosition?:
    | Globals
    | 'alternate'
    | 'inter-character'
    | 'over'
    | 'under'
    | (string & {})
    | undefined;
  rule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'groove'
    | 'hairline'
    | 'hidden'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'inset'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'outset'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'ridge'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  ruleBreak?:
    | Globals
    | 'intersection'
    | 'none'
    | 'normal'
    | Variable
    | undefined;
  ruleColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  ruleInset?: Globals | Overrides | 'overlap-join' | (string & {}) | undefined;
  ruleInsetCap?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  ruleInsetEnd?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  ruleInsetJunction?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  ruleInsetStart?:
    | Globals
    | Overrides
    | 'overlap-join'
    | (string & {})
    | undefined;
  ruleOverlap?:
    | Globals
    | 'column-over-row'
    | 'row-over-column'
    | Variable
    | undefined;
  ruleStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'groove'
    | 'hidden'
    | 'inset'
    | 'none'
    | 'outset'
    | 'ridge'
    | 'solid'
    | (string & {})
    | undefined;
  ruleVisibilityItems?:
    | Globals
    | 'all'
    | 'around'
    | 'between'
    | 'normal'
    | Variable
    | undefined;
  ruleWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  rx?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  ry?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scale?: Globals | 'none' | (number & {}) | (string & {}) | undefined;
  scrollAxisLock?: Globals | 'auto' | 'none' | Variable | undefined;
  scrollBehavior?: Globals | 'auto' | 'smooth' | Variable | undefined;
  scrollInitialTarget?: Globals | 'nearest' | 'none' | Variable | undefined;
  scrollMargin?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginBlock?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginBlockEnd?: Globals | Overrides | Variable | undefined;
  scrollMarginBlockStart?: Globals | Overrides | Variable | undefined;
  scrollMarginBottom?: Globals | Overrides | Variable | undefined;
  scrollMarginInline?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginInlineEnd?: Globals | Overrides | Variable | undefined;
  scrollMarginInlineStart?: Globals | Overrides | Variable | undefined;
  scrollMarginLeft?: Globals | Overrides | Variable | undefined;
  scrollMarginRight?: Globals | Overrides | Variable | undefined;
  scrollMarginTop?: Globals | Overrides | Variable | undefined;
  scrollMarkerGroup?:
    | Globals
    | 'after'
    | 'before'
    | 'links'
    | 'none'
    | 'tabs'
    | (string & {})
    | undefined;
  scrollPadding?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scrollPaddingBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scrollPaddingBlockEnd?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingBlockStart?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingBottom?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingInline?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingInlineEnd?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingInlineStart?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  scrollPaddingLeft?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scrollPaddingRight?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scrollPaddingTop?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  scrollSnapAlign?:
    | Globals
    | 'center'
    | 'end'
    | 'none'
    | 'start'
    | (string & {})
    | undefined;
  scrollSnapCoordinate?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'none'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  scrollSnapDestination?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  scrollSnapMargin?: Globals | Overrides | (string & {}) | undefined;
  scrollSnapMarginBottom?: Globals | Overrides | Variable | undefined;
  scrollSnapMarginLeft?: Globals | Overrides | Variable | undefined;
  scrollSnapMarginRight?: Globals | Overrides | Variable | undefined;
  scrollSnapMarginTop?: Globals | Overrides | Variable | undefined;
  scrollSnapPointsX?: Globals | 'none' | (string & {}) | undefined;
  scrollSnapPointsY?: Globals | 'none' | (string & {}) | undefined;
  scrollSnapStop?: Globals | 'always' | 'normal' | Variable | undefined;
  scrollSnapType?:
    | Globals
    | 'block'
    | 'both'
    | 'inline'
    | 'none'
    | 'pair'
    | 'x'
    | 'y'
    | (string & {})
    | undefined;
  scrollSnapTypeX?:
    | Globals
    | 'mandatory'
    | 'none'
    | 'proximity'
    | Variable
    | undefined;
  scrollSnapTypeY?:
    | Globals
    | 'mandatory'
    | 'none'
    | 'proximity'
    | Variable
    | undefined;
  scrollTargetGroup?: Globals | 'auto' | 'none' | Variable | undefined;
  scrollTimeline?: Globals | 'none' | (string & {}) | undefined;
  scrollTimelineAxis?:
    | Globals
    | 'block'
    | 'inline'
    | 'x'
    | 'y'
    | (string & {})
    | undefined;
  scrollTimelineName?: Globals | 'none' | (string & {}) | undefined;
  scrollbarColor?: Globals | 'auto' | (string & {}) | undefined;
  scrollbarGutter?: Globals | 'auto' | 'stable' | (string & {}) | undefined;
  scrollbarWidth?: Globals | 'auto' | 'none' | 'thin' | Variable | undefined;
  shapeImageThreshold?: Globals | (number & {}) | (string & {}) | undefined;
  shapeInside?:
    | Globals
    | 'auto'
    | 'display'
    | 'outside-shape'
    | 'shape-box'
    | (string & {})
    | undefined;
  shapeMargin?: Globals | Overrides | (string & {}) | undefined;
  shapeOutside?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'half-border-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | (string & {})
    | undefined;
  shapePadding?: Globals | Overrides | (string & {}) | undefined;
  shapeRendering?:
    | Globals
    | 'auto'
    | 'crispEdges'
    | 'geometricPrecision'
    | 'optimizeSpeed'
    | Variable
    | undefined;
  size?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  sliderOrientation?:
    | Globals
    | 'auto'
    | 'bottom-to-top'
    | 'left-to-right'
    | 'right-to-left'
    | 'top-to-bottom'
    | Variable
    | undefined;
  spatial?: Globals | 'none' | 'page' | 'portal' | Variable | undefined;
  spatialNavigationAction?:
    | Globals
    | 'auto'
    | 'focus'
    | 'scroll'
    | Variable
    | undefined;
  spatialNavigationContain?:
    | Globals
    | 'auto'
    | 'contain'
    | Variable
    | undefined;
  spatialNavigationFunction?:
    | Globals
    | 'grid'
    | 'normal'
    | Variable
    | undefined;
  speak?: Globals | 'always' | 'auto' | 'never' | Variable | undefined;
  speakAs?:
    | Globals
    | 'digits'
    | 'literal-punctuation'
    | 'no-punctuation'
    | 'normal'
    | 'spell-out'
    | (string & {})
    | undefined;
  stopColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  stopOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  stringSet?: Globals | 'none' | (string & {}) | undefined;
  stroke?:
    | Globals
    | 'child'
    | 'context-fill'
    | 'context-stroke'
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  strokeAlign?: Globals | 'center' | 'inset' | 'outset' | Variable | undefined;
  strokeAlignment?:
    | Globals
    | 'center'
    | 'inner'
    | 'outer'
    | Variable
    | undefined;
  strokeBreak?:
    | Globals
    | 'bounding-box'
    | 'clone'
    | 'slice'
    | Variable
    | undefined;
  strokeColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  strokeDashCorner?: Globals | Overrides | 'none' | Variable | undefined;
  strokeDashJustify?:
    | Globals
    | 'compress'
    | 'dashes'
    | 'gaps'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  strokeDashadjust?:
    | Globals
    | 'compress'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  strokeDasharray?:
    | Globals
    | Overrides
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  strokeDashcorner?: Globals | Overrides | 'none' | Variable | undefined;
  strokeDashoffset?:
    | Globals
    | Overrides
    | (number & {})
    | (string & {})
    | undefined;
  strokeImage?: Globals | 'child' | 'none' | (string & {}) | undefined;
  strokeLinecap?: Globals | 'butt' | 'round' | 'square' | Variable | undefined;
  strokeLinejoin?:
    | Globals
    | 'arcs'
    | 'bevel'
    | 'crop'
    | 'fallback'
    | 'miter'
    | 'miter-clip'
    | 'round'
    | Variable
    | undefined;
  strokeMiterlimit?: Globals | (number & {}) | (string & {}) | undefined;
  strokeOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  strokeOrigin?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'match-parent'
    | 'padding-box'
    | 'stroke-box'
    | Variable
    | undefined;
  strokePosition?:
    | Globals
    | Overrides
    | 'block-end'
    | 'block-start'
    | 'bottom'
    | 'center'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  strokeRepeat?:
    | Globals
    | 'no-repeat'
    | 'repeat'
    | 'repeat-block'
    | 'repeat-inline'
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  strokeSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  strokeWidth?:
    | Globals
    | Overrides
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (number & {})
    | (string & {})
    | undefined;
  tabSize?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
  tableLayout?: Globals | 'auto' | 'fixed' | Variable | undefined;
  textAlign?:
    | Globals
    | 'center'
    | 'end'
    | 'justify'
    | 'justify-all'
    | 'left'
    | 'match-parent'
    | 'right'
    | 'start'
    | Variable
    | undefined;
  textAlignAll?:
    | Globals
    | 'center'
    | 'end'
    | 'justify'
    | 'left'
    | 'match-parent'
    | 'right'
    | 'start'
    | (string & {})
    | undefined;
  textAlignLast?:
    | Globals
    | 'auto'
    | 'center'
    | 'end'
    | 'justify'
    | 'left'
    | 'match-parent'
    | 'right'
    | 'start'
    | Variable
    | undefined;
  textAnchor?: Globals | 'end' | 'middle' | 'start' | Variable | undefined;
  textAutospace?:
    | Globals
    | 'auto'
    | 'ideograph-alpha'
    | 'ideograph-numeric'
    | 'insert'
    | 'no-autospace'
    | 'normal'
    | 'punctuation'
    | 'replace'
    | (string & {})
    | undefined;
  textAutospaceSize?: Globals | (number & {}) | (string & {}) | undefined;
  textBox?:
    | Globals
    | 'auto'
    | 'cap'
    | 'ex'
    | 'ideographic'
    | 'ideographic-ink'
    | 'none'
    | 'normal'
    | 'text'
    | 'trim-both'
    | 'trim-end'
    | 'trim-start'
    | (string & {})
    | undefined;
  textBoxEdge?:
    | Globals
    | 'auto'
    | 'cap'
    | 'ex'
    | 'ideographic'
    | 'ideographic-ink'
    | 'text'
    | (string & {})
    | undefined;
  textBoxTrim?:
    | Globals
    | 'none'
    | 'trim-both'
    | 'trim-end'
    | 'trim-start'
    | Variable
    | undefined;
  textCombineUpright?:
    | Globals
    | 'all'
    | 'digits'
    | 'none'
    | (string & {})
    | undefined;
  textDecoration?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'auto'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blink'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'dashed'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dotted'
    | 'double'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'from-font'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'grammar-error'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'hairline'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'line-through'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'medium'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'overline'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'solid'
    | 'spelling-error'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thick'
    | 'thin'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'underline'
    | 'violet'
    | 'wavy'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  textDecorationColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  textDecorationInset?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  textDecorationLine?:
    | Globals
    | 'blink'
    | 'grammar-error'
    | 'line-through'
    | 'none'
    | 'overline'
    | 'spelling-error'
    | 'underline'
    | (string & {})
    | undefined;
  textDecorationSkip?:
    | Globals
    | 'auto'
    | 'box-decoration'
    | 'edges'
    | 'leading-spaces'
    | 'none'
    | 'objects'
    | 'spaces'
    | 'trailing-spaces'
    | (string & {})
    | undefined;
  textDecorationSkipBox?: Globals | 'all' | 'none' | Variable | undefined;
  textDecorationSkipInk?:
    | Globals
    | 'all'
    | 'auto'
    | 'none'
    | Variable
    | undefined;
  textDecorationSkipSelf?:
    | Globals
    | 'auto'
    | 'no-skip'
    | 'skip-all'
    | 'skip-line-through'
    | 'skip-overline'
    | 'skip-underline'
    | (string & {})
    | undefined;
  textDecorationSkipSpaces?:
    | Globals
    | 'all'
    | 'end'
    | 'none'
    | 'start'
    | (string & {})
    | undefined;
  textDecorationStyle?:
    | Globals
    | 'dashed'
    | 'dotted'
    | 'double'
    | 'solid'
    | 'wavy'
    | Variable
    | undefined;
  textDecorationThickness?:
    | Globals
    | Overrides
    | 'auto'
    | 'from-font'
    | 'hairline'
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  textEmphasis?:
    | Globals
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveBorder'
    | 'ActiveCaption'
    | 'ActiveText'
    | 'AppWorkspace'
    | 'Background'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonHighlight'
    | 'ButtonShadow'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'CaptionText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'InactiveBorder'
    | 'InactiveCaption'
    | 'InactiveCaptionText'
    | 'InfoBackground'
    | 'InfoText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'Menu'
    | 'MenuText'
    | 'Scrollbar'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'ThreeDDarkShadow'
    | 'ThreeDFace'
    | 'ThreeDHighlight'
    | 'ThreeDLightShadow'
    | 'ThreeDShadow'
    | 'VisitedText'
    | 'Window'
    | 'WindowFrame'
    | 'WindowText'
    | 'aliceblue'
    | 'antiquewhite'
    | 'aqua'
    | 'aquamarine'
    | 'azure'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'blue'
    | 'blueviolet'
    | 'brown'
    | 'burlywood'
    | 'cadetblue'
    | 'chartreuse'
    | 'chocolate'
    | 'circle'
    | 'coral'
    | 'cornflowerblue'
    | 'cornsilk'
    | 'crimson'
    | 'currentColor'
    | 'cyan'
    | 'darkblue'
    | 'darkcyan'
    | 'darkgoldenrod'
    | 'darkgray'
    | 'darkgreen'
    | 'darkgrey'
    | 'darkkhaki'
    | 'darkmagenta'
    | 'darkolivegreen'
    | 'darkorange'
    | 'darkorchid'
    | 'darkred'
    | 'darksalmon'
    | 'darkseagreen'
    | 'darkslateblue'
    | 'darkslategray'
    | 'darkslategrey'
    | 'darkturquoise'
    | 'darkviolet'
    | 'deeppink'
    | 'deepskyblue'
    | 'dimgray'
    | 'dimgrey'
    | 'dodgerblue'
    | 'dot'
    | 'double-circle'
    | 'filled'
    | 'firebrick'
    | 'floralwhite'
    | 'forestgreen'
    | 'fuchsia'
    | 'gainsboro'
    | 'ghostwhite'
    | 'gold'
    | 'goldenrod'
    | 'gray'
    | 'green'
    | 'greenyellow'
    | 'grey'
    | 'honeydew'
    | 'hotpink'
    | 'indianred'
    | 'indigo'
    | 'ivory'
    | 'khaki'
    | 'lavender'
    | 'lavenderblush'
    | 'lawngreen'
    | 'lemonchiffon'
    | 'lightblue'
    | 'lightcoral'
    | 'lightcyan'
    | 'lightgoldenrodyellow'
    | 'lightgray'
    | 'lightgreen'
    | 'lightgrey'
    | 'lightpink'
    | 'lightsalmon'
    | 'lightseagreen'
    | 'lightskyblue'
    | 'lightslategray'
    | 'lightslategrey'
    | 'lightsteelblue'
    | 'lightyellow'
    | 'lime'
    | 'limegreen'
    | 'linen'
    | 'magenta'
    | 'maroon'
    | 'mediumaquamarine'
    | 'mediumblue'
    | 'mediumorchid'
    | 'mediumpurple'
    | 'mediumseagreen'
    | 'mediumslateblue'
    | 'mediumspringgreen'
    | 'mediumturquoise'
    | 'mediumvioletred'
    | 'midnightblue'
    | 'mintcream'
    | 'mistyrose'
    | 'moccasin'
    | 'navajowhite'
    | 'navy'
    | 'none'
    | 'oldlace'
    | 'olive'
    | 'olivedrab'
    | 'open'
    | 'orange'
    | 'orangered'
    | 'orchid'
    | 'palegoldenrod'
    | 'palegreen'
    | 'paleturquoise'
    | 'palevioletred'
    | 'papayawhip'
    | 'peachpuff'
    | 'peru'
    | 'pink'
    | 'plum'
    | 'powderblue'
    | 'purple'
    | 'rebeccapurple'
    | 'red'
    | 'rosybrown'
    | 'royalblue'
    | 'saddlebrown'
    | 'salmon'
    | 'sandybrown'
    | 'seagreen'
    | 'seashell'
    | 'sesame'
    | 'sienna'
    | 'silver'
    | 'skyblue'
    | 'slateblue'
    | 'slategray'
    | 'slategrey'
    | 'snow'
    | 'springgreen'
    | 'steelblue'
    | 'tan'
    | 'teal'
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'triangle'
    | 'turquoise'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  textEmphasisColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  textEmphasisPosition?:
    | Globals
    | 'auto'
    | 'over'
    | 'under'
    | (string & {})
    | undefined;
  textEmphasisSkip?:
    | Globals
    | 'narrow'
    | 'punctuation'
    | 'spaces'
    | 'symbols'
    | (string & {})
    | undefined;
  textEmphasisStyle?:
    | Globals
    | 'circle'
    | 'dot'
    | 'double-circle'
    | 'filled'
    | 'none'
    | 'open'
    | 'sesame'
    | 'triangle'
    | (string & {})
    | undefined;
  textFit?: Globals | 'grow' | 'none' | 'shrink' | (string & {}) | undefined;
  textGroupAlign?:
    | Globals
    | 'center'
    | 'end'
    | 'left'
    | 'none'
    | 'right'
    | 'start'
    | Variable
    | undefined;
  textIndent?: Globals | Overrides | (string & {}) | undefined;
  textJustify?:
    | Globals
    | 'auto'
    | 'inter-character'
    | 'inter-word'
    | 'no-compress'
    | 'none'
    | 'ruby'
    | Variable
    | undefined;
  textOrientation?:
    | Globals
    | 'mixed'
    | 'sideways'
    | 'upright'
    | Variable
    | undefined;
  textOverflow?:
    | Globals
    | 'clip'
    | 'ellipsis'
    | 'fade'
    | (string & {})
    | undefined;
  textRendering?:
    | Globals
    | 'auto'
    | 'geometricPrecision'
    | 'optimizeLegibility'
    | 'optimizeSpeed'
    | Variable
    | undefined;
  textShadow?: Globals | 'none' | (string & {}) | undefined;
  textSizeAdjust?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  textSpacing?:
    | Globals
    | 'allow-end'
    | 'auto'
    | 'ideograph-alpha'
    | 'ideograph-numeric'
    | 'insert'
    | 'no-autospace'
    | 'none'
    | 'punctuation'
    | 'replace'
    | 'space-adjacent'
    | 'space-all'
    | 'space-end'
    | 'space-first'
    | 'space-start'
    | 'trim-adjacent'
    | 'trim-all'
    | 'trim-both'
    | 'trim-end'
    | 'trim-start'
    | (string & {})
    | undefined;
  textSpacingTrim?:
    | Globals
    | 'allow-end'
    | 'auto'
    | 'normal'
    | 'space-adjacent'
    | 'space-all'
    | 'space-end'
    | 'space-first'
    | 'space-start'
    | 'trim-adjacent'
    | 'trim-all'
    | 'trim-both'
    | 'trim-end'
    | 'trim-start'
    | Variable
    | undefined;
  textTransform?:
    | Globals
    | 'capitalize'
    | 'full-size-kana'
    | 'full-width'
    | 'lowercase'
    | 'math-auto'
    | 'none'
    | 'uppercase'
    | (string & {})
    | undefined;
  textUnderlineOffset?:
    | Globals
    | Overrides
    | 'auto'
    | (string & {})
    | undefined;
  textUnderlinePosition?:
    | Globals
    | 'auto'
    | 'from-font'
    | 'left'
    | 'right'
    | 'under'
    | (string & {})
    | undefined;
  textWrap?:
    | Globals
    | 'auto'
    | 'avoid-short-last-line'
    | 'balance'
    | 'nowrap'
    | 'pretty'
    | 'stable'
    | 'wrap'
    | (string & {})
    | undefined;
  textWrapMode?: Globals | 'nowrap' | 'wrap' | Variable | undefined;
  textWrapStyle?:
    | Globals
    | 'auto'
    | 'avoid-short-last-line'
    | 'balance'
    | 'pretty'
    | 'stable'
    | Variable
    | undefined;
  timelineScope?: Globals | 'all' | 'none' | (string & {}) | undefined;
  timelineTrigger?: Globals | 'none' | (string & {}) | undefined;
  timelineTriggerActivationRange?:
    | Globals
    | Overrides
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerActivationRangeEnd?:
    | Globals
    | Overrides
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerActivationRangeStart?:
    | Globals
    | Overrides
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerActiveRange?:
    | Globals
    | Overrides
    | 'auto'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerActiveRangeEnd?:
    | Globals
    | Overrides
    | 'auto'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerActiveRangeStart?:
    | Globals
    | Overrides
    | 'auto'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerExitRange?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerExitRangeEnd?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerExitRangeStart?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerName?: Globals | 'none' | (string & {}) | undefined;
  timelineTriggerRange?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerRangeEnd?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerRangeStart?:
    | Globals
    | Overrides
    | 'contain'
    | 'cover'
    | 'entry'
    | 'entry-crossing'
    | 'exit'
    | 'exit-crossing'
    | 'normal'
    | (string & {})
    | undefined;
  timelineTriggerSource?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  top?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  touchAction?:
    | Globals
    | 'auto'
    | 'manipulation'
    | 'none'
    | 'pan-down'
    | 'pan-left'
    | 'pan-right'
    | 'pan-up'
    | 'pan-x'
    | 'pan-y'
    | 'pinch-zoom'
    | (string & {})
    | undefined;
  transform?: Globals | 'none' | (string & {}) | undefined;
  transformBox?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'stroke-box'
    | 'view-box'
    | Variable
    | undefined;
  transformOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | (string & {})
    | undefined;
  transformStyle?: Globals | 'flat' | 'preserve-3d' | Variable | undefined;
  transition?:
    | Globals
    | 'all'
    | 'allow-discrete'
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'none'
    | 'normal'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  transitionBehavior?:
    | Globals
    | 'allow-discrete'
    | 'normal'
    | (string & {})
    | undefined;
  transitionDelay?: Globals | (string & {}) | undefined;
  transitionDuration?: Globals | (string & {}) | undefined;
  transitionProperty?: Globals | 'all' | 'none' | (string & {}) | undefined;
  transitionTimingFunction?:
    | Globals
    | 'ease'
    | 'ease-in'
    | 'ease-in-out'
    | 'ease-out'
    | 'linear'
    | 'step-end'
    | 'step-start'
    | (string & {})
    | undefined;
  translate?: Globals | Overrides | 'none' | (string & {}) | undefined;
  triggerScope?: Globals | 'all' | 'none' | (string & {}) | undefined;
  unicodeBidi?:
    | Globals
    | 'bidi-override'
    | 'embed'
    | 'isolate'
    | 'isolate-override'
    | 'normal'
    | 'plaintext'
    | Variable
    | undefined;
  userSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | Variable
    | undefined;
  vectorEffect?:
    | Globals
    | 'fixed-position'
    | 'non-rotation'
    | 'non-scaling-size'
    | 'non-scaling-stroke'
    | 'none'
    | Variable
    | undefined;
  verticalAlign?:
    | Globals
    | Overrides
    | 'alphabetic'
    | 'baseline'
    | 'bottom'
    | 'center'
    | 'central'
    | 'first'
    | 'hanging'
    | 'ideographic'
    | 'last'
    | 'mathematical'
    | 'middle'
    | 'sub'
    | 'super'
    | 'text-bottom'
    | 'text-top'
    | 'top'
    | (string & {})
    | undefined;
  viewTimeline?: Globals | 'none' | (string & {}) | undefined;
  viewTimelineAxis?:
    | Globals
    | 'block'
    | 'inline'
    | 'x'
    | 'y'
    | (string & {})
    | undefined;
  viewTimelineInset?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  viewTimelineName?: Globals | 'none' | (string & {}) | undefined;
  viewTransitionClass?: Globals | 'none' | (string & {}) | undefined;
  viewTransitionGroup?:
    | Globals
    | 'contain'
    | 'nearest'
    | 'normal'
    | (string & {})
    | undefined;
  viewTransitionName?:
    | Globals
    | 'match-element'
    | 'none'
    | (string & {})
    | undefined;
  viewTransitionScope?: Globals | 'all' | 'none' | Variable | undefined;
  visibility?:
    | Globals
    | 'collapse'
    | 'force-hidden'
    | 'hidden'
    | 'visible'
    | Variable
    | undefined;
  voiceBalance?:
    | Globals
    | 'center'
    | 'left'
    | 'leftwards'
    | 'right'
    | 'rightwards'
    | (number & {})
    | (string & {})
    | undefined;
  voiceDuration?: Globals | 'auto' | (string & {}) | undefined;
  voiceFamily?: Globals | 'preserve' | (string & {}) | undefined;
  voicePitch?:
    | Globals
    | 'high'
    | 'low'
    | 'medium'
    | 'x-high'
    | 'x-low'
    | (string & {})
    | undefined;
  voiceRange?:
    | Globals
    | 'high'
    | 'low'
    | 'medium'
    | 'x-high'
    | 'x-low'
    | (string & {})
    | undefined;
  voiceRate?:
    | Globals
    | 'fast'
    | 'medium'
    | 'normal'
    | 'slow'
    | 'x-fast'
    | 'x-slow'
    | (string & {})
    | undefined;
  voiceStress?:
    | Globals
    | 'moderate'
    | 'none'
    | 'normal'
    | 'reduced'
    | 'strong'
    | Variable
    | undefined;
  voiceVolume?:
    | Globals
    | 'loud'
    | 'medium'
    | 'silent'
    | 'soft'
    | 'x-loud'
    | 'x-soft'
    | (string & {})
    | undefined;
  whiteSpace?:
    | Globals
    | 'break-spaces'
    | 'collapse'
    | 'discard'
    | 'discard-after'
    | 'discard-before'
    | 'discard-inner'
    | 'none'
    | 'normal'
    | 'nowrap'
    | 'pre'
    | 'pre-line'
    | 'pre-wrap'
    | 'preserve'
    | 'preserve-breaks'
    | 'preserve-spaces'
    | 'wrap'
    | (string & {})
    | undefined;
  whiteSpaceCollapse?:
    | Globals
    | 'break-spaces'
    | 'collapse'
    | 'discard'
    | 'preserve'
    | 'preserve-breaks'
    | 'preserve-spaces'
    | Variable
    | undefined;
  whiteSpaceTrim?:
    | Globals
    | 'discard-after'
    | 'discard-before'
    | 'discard-inner'
    | 'none'
    | (string & {})
    | undefined;
  widows?: Globals | (number & {}) | (string & {}) | undefined;
  width?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'fit-content'
    | 'max-content'
    | 'min-content'
    | 'stretch'
    | (string & {})
    | undefined;
  willChange?:
    | Globals
    | 'auto'
    | 'contents'
    | 'scroll-position'
    | (string & {})
    | undefined;
  windowDrag?: Globals | 'move' | 'none' | Variable | undefined;
  wordBreak?:
    | Globals
    | 'auto-phrase'
    | 'break-all'
    | 'break-word'
    | 'keep-all'
    | 'manual'
    | 'normal'
    | Variable
    | undefined;
  wordSpaceTransform?:
    | Globals
    | 'ideographic-space'
    | 'none'
    | 'space'
    | (string & {})
    | undefined;
  wordSpacing?: Globals | Overrides | 'normal' | Variable | undefined;
  wordWrap?:
    | Globals
    | 'anywhere'
    | 'break-word'
    | 'normal'
    | Variable
    | undefined;
  wrapAfter?:
    | Globals
    | 'auto'
    | 'avoid'
    | 'avoid-flex'
    | 'avoid-line'
    | 'flex'
    | 'line'
    | Variable
    | undefined;
  wrapBefore?:
    | Globals
    | 'auto'
    | 'avoid'
    | 'avoid-flex'
    | 'avoid-line'
    | 'flex'
    | 'line'
    | Variable
    | undefined;
  wrapFlow?:
    | Globals
    | 'auto'
    | 'both'
    | 'clear'
    | 'end'
    | 'maximum'
    | 'minimum'
    | 'start'
    | Variable
    | undefined;
  wrapInside?: Globals | 'auto' | 'avoid' | Variable | undefined;
  wrapThrough?: Globals | 'none' | 'wrap' | Variable | undefined;
  writingMode?:
    | Globals
    | 'horizontal-tb'
    | 'sideways-lr'
    | 'sideways-rl'
    | 'vertical-lr'
    | 'vertical-rl'
    | Variable
    | undefined;
  x?: Globals | Overrides | (string & {}) | undefined;
  y?: Globals | Overrides | (string & {}) | undefined;
  zAlignItems?:
    | Globals
    | 'anchor-origin'
    | 'back'
    | 'center'
    | 'front'
    | 'normal'
    | (string & {})
    | undefined;
  zAlignSelf?:
    | Globals
    | 'anchor-origin'
    | 'auto'
    | 'back'
    | 'center'
    | 'front'
    | 'normal'
    | (string & {})
    | undefined;
  zIndex?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  zoom?:
    | Globals
    | 'normal'
    | 'reset'
    | (number & {})
    | (string & {})
    | undefined;
}
