/* oxlint-disable anti-slop/no-shape-in-symbol-names */
export type Globals =
  | '-moz-initial'
  | 'inherit'
  | 'initial'
  | 'revert'
  | 'revert-layer'
  | 'unset';

export interface CssProperties<Overrides = (string & {}) | 0> {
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
    | 'auto'
    | 'base-select'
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
    | 'meter'
    | 'meterbar'
    | 'meterchunk'
    | 'none'
    | 'progress-bar'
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
    | 'textarea'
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
    | undefined;
  MozBackfaceVisibility?: Globals | 'hidden' | 'visible' | undefined;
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
    | undefined;
  MozBorderEndWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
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
    | undefined;
  MozBoxAlign?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'start'
    | 'stretch'
    | undefined;
  MozBoxDirection?: Globals | 'normal' | 'reverse' | undefined;
  MozBoxFlex?: Globals | (number & {}) | (string & {}) | undefined;
  MozBoxOrdinalGroup?: Globals | (number & {}) | (string & {}) | undefined;
  MozBoxOrient?:
    | Globals
    | 'block-axis'
    | 'horizontal'
    | 'inline-axis'
    | 'vertical'
    | undefined;
  MozBoxPack?: Globals | 'center' | 'end' | 'justify' | 'start' | undefined;
  MozBoxSizing?: Globals | 'border-box' | 'content-box' | undefined;
  MozColumnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  MozColumnWidth?: Globals | Overrides | 'auto' | undefined;
  MozColumns?:
    | Globals
    | Overrides
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  MozFloatEdge?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'margin-box'
    | 'padding-box'
    | undefined;
  MozFontFeatureSettings?: Globals | 'normal' | (string & {}) | undefined;
  MozFontLanguageOverride?: Globals | 'normal' | (string & {}) | undefined;
  MozForceBrokenImageIcon?: Globals | (number & {}) | (string & {}) | undefined;
  MozHyphens?: Globals | 'auto' | 'manual' | 'none' | undefined;
  MozMarginEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  MozMarginStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  MozOrient?:
    | Globals
    | 'block'
    | 'horizontal'
    | 'inline'
    | 'vertical'
    | undefined;
  MozOsxFontSmoothing?: Globals | 'auto' | 'grayscale' | undefined;
  MozPaddingEnd?: Globals | Overrides | (string & {}) | undefined;
  MozPaddingStart?: Globals | Overrides | (string & {}) | undefined;
  MozPerspective?: Globals | Overrides | 'none' | undefined;
  MozPerspectiveOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  MozTabSize?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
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
  MozTransformStyle?: Globals | 'flat' | 'preserve-3d' | undefined;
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
  MozUserSelect?:
    | Globals
    | '-moz-none'
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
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
  WebkitAppRegion?: Globals | (string & {}) | undefined;
  WebkitAppearance?:
    | Globals
    | '-apple-pay-button'
    | 'auto'
    | 'base-select'
    | 'button'
    | 'button-bevel'
    | 'caps-lock-indicator'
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
    | 'scrollbarbutton-down'
    | 'scrollbarbutton-left'
    | 'scrollbarbutton-right'
    | 'scrollbarbutton-up'
    | 'scrollbargripper-horizontal'
    | 'scrollbargripper-vertical'
    | 'scrollbarthumb-horizontal'
    | 'scrollbarthumb-vertical'
    | 'scrollbartrack-horizontal'
    | 'scrollbartrack-vertical'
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
    | undefined;
  WebkitBackdropFilter?: Globals | 'none' | (string & {}) | undefined;
  WebkitBackfaceVisibility?: Globals | 'hidden' | 'visible' | undefined;
  WebkitBackgroundClip?:
    | Globals
    | 'border'
    | 'border-box'
    | 'content'
    | 'content-box'
    | 'padding'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  WebkitBorderHorizontalSpacing?: Globals | (string & {}) | undefined;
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
  WebkitBorderVerticalSpacing?: Globals | (string & {}) | undefined;
  WebkitBoxAlign?:
    | Globals
    | 'baseline'
    | 'center'
    | 'end'
    | 'start'
    | 'stretch'
    | undefined;
  WebkitBoxDecorationBreak?: Globals | 'clone' | 'slice' | undefined;
  WebkitBoxDirection?: Globals | 'normal' | 'reverse' | undefined;
  WebkitBoxFlex?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitBoxFlexGroup?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitBoxLines?: Globals | 'multiple' | 'single' | undefined;
  WebkitBoxOrdinalGroup?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitBoxOrient?:
    | Globals
    | 'block-axis'
    | 'horizontal'
    | 'inline-axis'
    | 'vertical'
    | undefined;
  WebkitBoxPack?: Globals | 'center' | 'end' | 'justify' | 'start' | undefined;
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
  WebkitBoxSizing?: Globals | 'border-box' | 'content-box' | undefined;
  WebkitClipPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  WebkitColumnAxis?: Globals | (string & {}) | undefined;
  WebkitColumnBreakAfter?: Globals | 'always' | 'auto' | 'avoid' | undefined;
  WebkitColumnBreakBefore?: Globals | 'always' | 'auto' | 'avoid' | undefined;
  WebkitColumnBreakInside?: Globals | 'always' | 'auto' | 'avoid' | undefined;
  WebkitColumnCount?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitColumnFill?: Globals | 'auto' | 'balance' | undefined;
  WebkitColumnProgression?: Globals | (string & {}) | undefined;
  WebkitColumnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  WebkitColumnSpan?: Globals | 'all' | 'none' | undefined;
  WebkitColumnWidth?: Globals | Overrides | 'auto' | undefined;
  WebkitColumns?:
    | Globals
    | Overrides
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitCursorVisibility?: Globals | (string & {}) | undefined;
  WebkitFilter?: Globals | 'none' | (string & {}) | undefined;
  WebkitFlex?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitFlexBasis?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-auto'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitFlexDirection?:
    | Globals
    | 'column'
    | 'column-reverse'
    | 'row'
    | 'row-reverse'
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
    | undefined;
  WebkitFontFeatureSettings?: Globals | 'normal' | (string & {}) | undefined;
  WebkitFontKerning?: Globals | 'auto' | 'none' | 'normal' | undefined;
  WebkitFontSmoothing?:
    | Globals
    | 'antialiased'
    | 'auto'
    | 'none'
    | 'subpixel-antialiased'
    | undefined;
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
  WebkitHyphenateLimitAfter?: Globals | (string & {}) | undefined;
  WebkitHyphenateLimitBefore?: Globals | (string & {}) | undefined;
  WebkitHyphenateLimitLines?:
    | Globals
    | 'no-limit'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitHyphens?: Globals | 'auto' | 'manual' | 'none' | undefined;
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
  WebkitLineAlign?: Globals | (string & {}) | undefined;
  WebkitLineBoxContain?: Globals | (string & {}) | undefined;
  WebkitLineBreak?:
    | Globals
    | 'anywhere'
    | 'auto'
    | 'loose'
    | 'normal'
    | 'strict'
    | undefined;
  WebkitLineClamp?:
    | Globals
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  WebkitLineGrid?: Globals | (string & {}) | undefined;
  WebkitLineSnap?: Globals | (string & {}) | undefined;
  WebkitLocale?: Globals | (string & {}) | undefined;
  WebkitLogicalHeight?: Globals | (string & {}) | undefined;
  WebkitLogicalWidth?: Globals | (string & {}) | undefined;
  WebkitMarginAfter?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginBefore?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMarginStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  WebkitMask?:
    | Globals
    | Overrides
    | 'add'
    | 'alpha'
    | 'border'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content'
    | 'content-box'
    | 'exclude'
    | 'fill-box'
    | 'intersect'
    | 'left'
    | 'luminance'
    | 'match-source'
    | 'no-clip'
    | 'no-repeat'
    | 'none'
    | 'padding'
    | 'padding-box'
    | 'repeat'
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
    | '-webkit-border'
    | '-webkit-content'
    | '-webkit-padding'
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
    | 'bottom'
    | 'center'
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
    | 'repeat-x'
    | 'repeat-y'
    | 'round'
    | 'space'
    | (string & {})
    | undefined;
  WebkitMaskSize?:
    | Globals
    | Overrides
    | 'auto'
    | 'contain'
    | 'cover'
    | (string & {})
    | undefined;
  WebkitMaskSourceType?: Globals | (string & {}) | undefined;
  WebkitMaxInlineSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  WebkitMaxLogicalHeight?: Globals | (string & {}) | undefined;
  WebkitMaxLogicalWidth?: Globals | (string & {}) | undefined;
  WebkitMinLogicalHeight?: Globals | (string & {}) | undefined;
  WebkitMinLogicalWidth?: Globals | (string & {}) | undefined;
  WebkitNbspMode?: Globals | (string & {}) | undefined;
  WebkitOrder?: Globals | (number & {}) | (string & {}) | undefined;
  WebkitOverflowScrolling?: Globals | 'auto' | 'touch' | undefined;
  WebkitPaddingEnd?: Globals | Overrides | (string & {}) | undefined;
  WebkitPaddingStart?: Globals | Overrides | (string & {}) | undefined;
  WebkitPerspective?: Globals | Overrides | 'none' | undefined;
  WebkitPerspectiveOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  WebkitPerspectiveOriginX?: Globals | (string & {}) | undefined;
  WebkitPerspectiveOriginY?: Globals | (string & {}) | undefined;
  WebkitPrintColorAdjust?: Globals | 'economy' | 'exact' | undefined;
  WebkitRtlOrdering?: Globals | (string & {}) | undefined;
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
  WebkitTextCombine?: Globals | (string & {}) | undefined;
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
    | undefined;
  WebkitTextDecorationsInEffect?: Globals | (string & {}) | undefined;
  WebkitTextEmphasis?:
    | Globals
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'sideways-right'
    | 'upright'
    | undefined;
  WebkitTextSecurity?:
    | Globals
    | 'circle'
    | 'disc'
    | 'none'
    | 'square'
    | undefined;
  WebkitTextSizeAdjust?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  WebkitTextStroke?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  WebkitTextStrokeWidth?: Globals | Overrides | undefined;
  WebkitTextUnderlinePosition?:
    | Globals
    | 'auto'
    | 'from-font'
    | 'left'
    | 'right'
    | 'under'
    | (string & {})
    | undefined;
  WebkitTextZoom?: Globals | (string & {}) | undefined;
  WebkitTouchCallout?: Globals | 'default' | 'none' | undefined;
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
  WebkitTransformOriginX?: Globals | (string & {}) | undefined;
  WebkitTransformOriginY?: Globals | (string & {}) | undefined;
  WebkitTransformOriginZ?: Globals | (string & {}) | undefined;
  WebkitTransformStyle?: Globals | 'flat' | 'preserve-3d' | undefined;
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
  WebkitUserDrag?: Globals | 'auto' | 'element' | 'none' | undefined;
  WebkitUserModify?:
    | Globals
    | 'read-only'
    | 'read-write'
    | 'read-write-plaintext-only'
    | undefined;
  WebkitUserSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | undefined;
  WebkitWritingMode?:
    | Globals
    | 'horizontal-tb'
    | 'lr'
    | 'lr-tb'
    | 'rl'
    | 'rl-tb'
    | 'sideways-lr'
    | 'sideways-rl'
    | 'tb'
    | 'tb-rl'
    | 'vertical-lr'
    | 'vertical-rl'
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
  alignmentBaseline?:
    | Globals
    | 'after-edge'
    | 'alphabetic'
    | 'auto'
    | 'baseline'
    | 'before-edge'
    | 'central'
    | 'hanging'
    | 'ideographic'
    | 'mathematical'
    | 'middle'
    | 'text-after-edge'
    | 'text-before-edge'
    | 'text-bottom'
    | 'text-top'
    | undefined;
  all?: Globals | undefined;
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
    | undefined;
  aspectRatio?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  backdropFilter?: Globals | 'none' | (string & {}) | undefined;
  backfaceVisibility?: Globals | 'hidden' | 'visible' | undefined;
  background?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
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
    | 'repeat-x'
    | 'repeat-y'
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
  baselineShift?:
    | Globals
    | Overrides
    | 'baseline'
    | 'bottom'
    | 'center'
    | 'sub'
    | 'super'
    | 'top'
    | (number & {})
    | (string & {})
    | undefined;
  baselineSource?: Globals | 'auto' | 'first' | 'last' | undefined;
  blockSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  border?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderBlock?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderBlockEndColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderBlockEndWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | undefined;
  borderBlockStart?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderBlockStartColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderBlockStartWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderBottomColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderBottomLeftRadius?: Globals | Overrides | (string & {}) | undefined;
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
    | undefined;
  borderBottomWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | undefined;
  borderCollapse?: Globals | 'collapse' | 'separate' | undefined;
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderInlineEndColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderInlineEndWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | undefined;
  borderInlineStart?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderInlineStartColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderInlineStartWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderLeftColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderLeftWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | undefined;
  borderRadius?: Globals | Overrides | (string & {}) | undefined;
  borderRight?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderRightColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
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
    | undefined;
  borderRightWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  borderTopColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  borderTopLeftRadius?: Globals | Overrides | (string & {}) | undefined;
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
    | undefined;
  borderTopWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | undefined;
  borderWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  bottom?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  boxDecorationBreak?: Globals | 'clone' | 'slice' | undefined;
  boxShadow?: Globals | 'none' | (string & {}) | undefined;
  boxSizing?: Globals | 'border-box' | 'content-box' | undefined;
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
    | undefined;
  breakInside?:
    | Globals
    | 'auto'
    | 'avoid'
    | 'avoid-column'
    | 'avoid-page'
    | 'avoid-region'
    | undefined;
  bufferedRendering?: Globals | 'auto' | 'dynamic' | 'static' | undefined;
  captionSide?: Globals | 'bottom' | 'top' | undefined;
  caret?:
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
    | 'auto'
    | 'azure'
    | 'bar'
    | 'beige'
    | 'bisque'
    | 'black'
    | 'blanchedalmond'
    | 'block'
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
    | 'manual'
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
    | 'thistle'
    | 'tomato'
    | 'transparent'
    | 'turquoise'
    | 'underscore'
    | 'violet'
    | 'wheat'
    | 'white'
    | 'whitesmoke'
    | 'yellow'
    | 'yellowgreen'
    | (string & {})
    | undefined;
  caretAnimation?: Globals | 'auto' | 'manual' | undefined;
  caretColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  caretShape?: Globals | 'auto' | 'bar' | 'block' | 'underscore' | undefined;
  clear?:
    | Globals
    | 'both'
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | undefined;
  clip?: Globals | 'auto' | (string & {}) | undefined;
  clipPath?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'fill-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | 'stroke-box'
    | 'view-box'
    | (string & {})
    | undefined;
  clipRule?: Globals | 'evenodd' | 'nonzero' | undefined;
  color?: Globals | 'currentColor' | 'transparent' | (string & {}) | undefined;
  colorAdjust?: Globals | 'economy' | 'exact' | undefined;
  colorInterpolation?: Globals | 'auto' | 'linearRGB' | 'sRGB' | undefined;
  colorInterpolationFilters?:
    | Globals
    | 'auto'
    | 'linearRGB'
    | 'sRGB'
    | undefined;
  colorRendering?:
    | Globals
    | 'auto'
    | 'optimizeQuality'
    | 'optimizeSpeed'
    | undefined;
  colorScheme?:
    | Globals
    | 'dark'
    | 'light'
    | 'normal'
    | (string & {})
    | undefined;
  columnCount?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  columnFill?: Globals | 'auto' | 'balance' | undefined;
  columnGap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
  columnHeight?: Globals | Overrides | 'auto' | undefined;
  columnRule?:
    | Globals
    | Overrides
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  columnRuleBreak?: Globals | 'intersection' | 'none' | 'normal' | undefined;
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
    | undefined;
  columnRuleWidth?:
    | Globals
    | Overrides
    | 'medium'
    | 'thick'
    | 'thin'
    | (string & {})
    | undefined;
  columnSpan?: Globals | 'all' | 'none' | undefined;
  columnWidth?: Globals | Overrides | 'auto' | undefined;
  columnWrap?: Globals | 'auto' | 'nowrap' | 'wrap' | undefined;
  columns?:
    | Globals
    | Overrides
    | 'auto'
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
    | 'close-quote'
    | 'contents'
    | 'no-close-quote'
    | 'no-open-quote'
    | 'none'
    | 'normal'
    | 'open-quote'
    | (string & {})
    | undefined;
  contentVisibility?: Globals | 'auto' | 'hidden' | 'visible' | undefined;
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
    | '-moz-grab'
    | '-moz-grabbing'
    | '-moz-zoom-in'
    | '-moz-zoom-out'
    | '-webkit-grab'
    | '-webkit-grabbing'
    | '-webkit-zoom-in'
    | '-webkit-zoom-out'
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
    | 'hand'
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
  direction?: Globals | 'ltr' | 'rtl' | undefined;
  display?:
    | Globals
    | '-moz-box'
    | '-moz-inline-box'
    | '-moz-inline-stack'
    | '-ms-grid'
    | '-ms-inline-flexbox'
    | '-ms-inline-grid'
    | '-webkit-box'
    | '-webkit-flex'
    | '-webkit-inline-box'
    | '-webkit-inline-flex'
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
    | 'no-change'
    | 'reset-size'
    | 'text-after-edge'
    | 'text-before-edge'
    | 'text-bottom'
    | 'text-top'
    | 'use-script'
    | undefined;
  dynamicRangeLimit?:
    | Globals
    | 'constrained'
    | 'no-limit'
    | 'standard'
    | (string & {})
    | undefined;
  emptyCells?: Globals | 'hide' | 'show' | undefined;
  fieldSizing?: Globals | 'content' | 'fixed' | undefined;
  fill?:
    | Globals
    | 'context-fill'
    | 'context-stroke'
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  fillOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  fillRule?: Globals | 'evenodd' | 'nonzero' | undefined;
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
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (number & {})
    | (string & {})
    | undefined;
  flexBasis?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-auto'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  flexDirection?:
    | Globals
    | 'column'
    | 'column-reverse'
    | 'row'
    | 'row-reverse'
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
    | undefined;
  float?:
    | Globals
    | 'inline-end'
    | 'inline-start'
    | 'left'
    | 'none'
    | 'right'
    | undefined;
  floodColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  floodOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  flowTolerance?:
    | Globals
    | Overrides
    | 'infinite'
    | 'normal'
    | (string & {})
    | undefined;
  font?:
    | Globals
    | '-apple-system-body'
    | '-apple-system-caption1'
    | '-apple-system-caption2'
    | '-apple-system-footnote'
    | '-apple-system-headline'
    | '-apple-system-short-body'
    | '-apple-system-short-caption1'
    | '-apple-system-short-footnote'
    | '-apple-system-short-headline'
    | '-apple-system-short-subheadline'
    | '-apple-system-subheadline'
    | '-apple-system-tall-body'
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
    | '-apple-system'
    | 'BlinkMacSystemFont'
    | 'cursive'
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
  fontKerning?: Globals | 'auto' | 'none' | 'normal' | undefined;
  fontLanguageOverride?: Globals | 'normal' | (string & {}) | undefined;
  fontOpticalSizing?: Globals | 'auto' | 'none' | undefined;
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
    | 'normal'
    | 'oblique'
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
  fontSynthesisPosition?: Globals | 'auto' | 'none' | undefined;
  fontSynthesisSmallCaps?: Globals | 'auto' | 'none' | undefined;
  fontSynthesisStyle?: Globals | 'auto' | 'none' | 'oblique-only' | undefined;
  fontSynthesisWeight?: Globals | 'auto' | 'none' | undefined;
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
  fontVariantPosition?: Globals | 'normal' | 'sub' | 'super' | undefined;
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
  forcedColorAdjust?:
    | Globals
    | 'auto'
    | 'none'
    | 'preserve-parent-color'
    | undefined;
  frameSizing?:
    | Globals
    | 'auto'
    | 'content-block-size'
    | 'content-height'
    | 'content-inline-size'
    | 'content-width'
    | undefined;
  gap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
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
  gridColumnGap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
  gridColumnStart?:
    | Globals
    | 'auto'
    | (number & {})
    | (string & {})
    | undefined;
  gridGap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
  gridRow?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridRowEnd?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  gridRowGap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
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
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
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
  hyphenateLimitLines?:
    | Globals
    | 'no-limit'
    | (number & {})
    | (string & {})
    | undefined;
  hyphens?: Globals | 'auto' | 'manual' | 'none' | undefined;
  imageOrientation?:
    | Globals
    | 'flip'
    | 'from-image'
    | 'none'
    | (string & {})
    | undefined;
  imageRendering?:
    | Globals
    | '-moz-crisp-edges'
    | '-webkit-optimize-contrast'
    | 'auto'
    | 'crisp-edges'
    | 'optimizeQuality'
    | 'optimizeSpeed'
    | 'pixelated'
    | 'smooth'
    | undefined;
  imageResolution?: Globals | 'from-image' | (string & {}) | undefined;
  imeMode?:
    | Globals
    | 'active'
    | 'auto'
    | 'disabled'
    | 'inactive'
    | 'normal'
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
    | undefined;
  inlineSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  inset?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlockEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetBlockStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInline?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInlineEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  insetInlineStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  interactivity?: Globals | 'auto' | 'inert' | undefined;
  interestDelay?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayEnd?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayStart?: Globals | 'normal' | (string & {}) | undefined;
  interpolateSize?: Globals | 'allow-keywords' | 'numeric-only' | undefined;
  isolation?: Globals | 'auto' | 'isolate' | undefined;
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
  left?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  letterSpacing?: Globals | Overrides | 'normal' | undefined;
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
    | undefined;
  lineClamp?:
    | Globals
    | 'auto'
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  lineHeight?:
    | Globals
    | Overrides
    | 'normal'
    | (number & {})
    | (string & {})
    | undefined;
  lineHeightStep?: Globals | Overrides | undefined;
  listStyle?:
    | Globals
    | 'inside'
    | 'none'
    | 'outside'
    | (string & {})
    | undefined;
  listStyleImage?: Globals | 'none' | (string & {}) | undefined;
  listStylePosition?: Globals | 'inside' | 'outside' | undefined;
  listStyleType?: Globals | 'none' | (string & {}) | undefined;
  margin?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlock?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlockEnd?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBlockStart?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  marginBottom?: Globals | Overrides | 'auto' | (string & {}) | undefined;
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
    | undefined;
  marker?: Globals | 'none' | (string & {}) | undefined;
  markerEnd?: Globals | 'none' | (string & {}) | undefined;
  markerMid?: Globals | 'none' | (string & {}) | undefined;
  markerStart?: Globals | 'none' | (string & {}) | undefined;
  mask?:
    | Globals
    | Overrides
    | 'add'
    | 'alpha'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'exclude'
    | 'fill-box'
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
  maskBorderMode?: Globals | 'alpha' | 'luminance' | undefined;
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
    | 'bottom'
    | 'center'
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
  maskType?: Globals | 'alpha' | 'luminance' | undefined;
  mathDepth?: Globals | 'auto-add' | (number & {}) | (string & {}) | undefined;
  mathShift?: Globals | 'compact' | 'normal' | undefined;
  mathStyle?: Globals | 'compact' | 'normal' | undefined;
  maxBlockSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxHeight?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxInlineSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  maxLines?: Globals | 'none' | (number & {}) | (string & {}) | undefined;
  maxWidth?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'none'
    | 'stretch'
    | (string & {})
    | undefined;
  minBlockSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  minHeight?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  minInlineSize?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
    | 'stretch'
    | (string & {})
    | undefined;
  minWidth?:
    | Globals
    | Overrides
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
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
    | undefined;
  motion?:
    | Globals
    | Overrides
    | 'auto'
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'fill-box'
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
  msHighContrastAdjust?:
    | Globals
    | 'auto'
    | 'none'
    | 'preserve-parent-color'
    | undefined;
  objectFit?:
    | Globals
    | 'contain'
    | 'cover'
    | 'fill'
    | 'none'
    | 'scale-down'
    | undefined;
  objectPosition?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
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
    | 'border-box'
    | 'bottom'
    | 'center'
    | 'content-box'
    | 'fill-box'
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
    | 'bottom'
    | 'center'
    | 'left'
    | 'right'
    | 'top'
    | 'x-end'
    | 'x-start'
    | 'y-end'
    | 'y-start'
    | (string & {})
    | undefined;
  offsetDistance?: Globals | Overrides | (string & {}) | undefined;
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
    | 'bottom'
    | 'center'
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  outlineOffset?: Globals | Overrides | 'inset' | undefined;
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
    | undefined;
  outlineWidth?: Globals | Overrides | 'medium' | 'thick' | 'thin' | undefined;
  overflow?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'overlay'
    | 'scroll'
    | 'visible'
    | (string & {})
    | undefined;
  overflowAnchor?: Globals | 'auto' | 'none' | undefined;
  overflowBlock?:
    | Globals
    | '-moz-hidden-unscrollable'
    | '-moz-scrollbars-horizontal'
    | '-moz-scrollbars-none'
    | '-moz-scrollbars-vertical'
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'overlay'
    | 'scroll'
    | 'visible'
    | undefined;
  overflowClipMargin?:
    | Globals
    | Overrides
    | 'border-box'
    | 'content-box'
    | 'padding-box'
    | (string & {})
    | undefined;
  overflowInline?:
    | Globals
    | '-moz-hidden-unscrollable'
    | '-moz-scrollbars-horizontal'
    | '-moz-scrollbars-none'
    | '-moz-scrollbars-vertical'
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'overlay'
    | 'scroll'
    | 'visible'
    | undefined;
  overflowWrap?: Globals | 'anywhere' | 'break-word' | 'normal' | undefined;
  overflowX?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'overlay'
    | 'scroll'
    | 'visible'
    | undefined;
  overflowY?:
    | Globals
    | 'auto'
    | 'clip'
    | 'hidden'
    | 'overlay'
    | 'scroll'
    | 'visible'
    | undefined;
  overlay?: Globals | 'auto' | 'none' | undefined;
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
    | undefined;
  overscrollBehaviorInline?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | undefined;
  overscrollBehaviorX?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
    | undefined;
  overscrollBehaviorY?:
    | Globals
    | 'auto'
    | 'chain'
    | 'contain'
    | 'none'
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
    | undefined;
  pageBreakInside?: Globals | 'auto' | 'avoid' | undefined;
  paintOrder?:
    | Globals
    | 'fill'
    | 'markers'
    | 'normal'
    | 'stroke'
    | (string & {})
    | undefined;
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
  perspective?: Globals | Overrides | 'none' | undefined;
  perspectiveOrigin?:
    | Globals
    | Overrides
    | 'bottom'
    | 'center'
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
    | undefined;
  position?:
    | Globals
    | '-webkit-sticky'
    | 'absolute'
    | 'fixed'
    | 'relative'
    | 'static'
    | 'sticky'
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
  positionTryOrder?:
    | Globals
    | 'most-block-size'
    | 'most-height'
    | 'most-inline-size'
    | 'most-width'
    | 'normal'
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
  printColorAdjust?: Globals | 'economy' | 'exact' | undefined;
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
    | undefined;
  readingOrder?: Globals | (number & {}) | (string & {}) | undefined;
  resize?:
    | Globals
    | 'block'
    | 'both'
    | 'horizontal'
    | 'inline'
    | 'none'
    | 'vertical'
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
  rowGap?: Globals | Overrides | 'normal' | (string & {}) | undefined;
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
  rowRuleBreak?: Globals | 'intersection' | 'none' | 'normal' | undefined;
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
    | undefined;
  rubyMerge?: Globals | 'auto' | 'collapse' | 'merge' | 'separate' | undefined;
  rubyOverhang?: Globals | 'auto' | 'none' | 'spaces' | undefined;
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
  ruleBreak?: Globals | 'intersection' | 'none' | 'normal' | undefined;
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
  ruleOverlap?: Globals | 'column-over-row' | 'row-over-column' | undefined;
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
  scrollAxisLock?: Globals | 'auto' | 'none' | undefined;
  scrollBehavior?: Globals | 'auto' | 'smooth' | undefined;
  scrollInitialTarget?: Globals | 'nearest' | 'none' | undefined;
  scrollMargin?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginBlock?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginBlockEnd?: Globals | Overrides | undefined;
  scrollMarginBlockStart?: Globals | Overrides | undefined;
  scrollMarginBottom?: Globals | Overrides | undefined;
  scrollMarginInline?: Globals | Overrides | (string & {}) | undefined;
  scrollMarginInlineEnd?: Globals | Overrides | undefined;
  scrollMarginInlineStart?: Globals | Overrides | undefined;
  scrollMarginLeft?: Globals | Overrides | undefined;
  scrollMarginRight?: Globals | Overrides | undefined;
  scrollMarginTop?: Globals | Overrides | undefined;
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
  scrollSnapMargin?: Globals | Overrides | (string & {}) | undefined;
  scrollSnapMarginBottom?: Globals | Overrides | undefined;
  scrollSnapMarginLeft?: Globals | Overrides | undefined;
  scrollSnapMarginRight?: Globals | Overrides | undefined;
  scrollSnapMarginTop?: Globals | Overrides | undefined;
  scrollSnapStop?: Globals | 'always' | 'normal' | undefined;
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
  scrollTargetGroup?: Globals | 'auto' | 'none' | undefined;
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
  scrollbarColor?:
    | Globals
    | 'auto'
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  scrollbarGutter?: Globals | 'auto' | 'stable' | (string & {}) | undefined;
  scrollbarWidth?: Globals | 'auto' | 'none' | 'thin' | undefined;
  shapeImageThreshold?: Globals | (number & {}) | (string & {}) | undefined;
  shapeMargin?: Globals | Overrides | (string & {}) | undefined;
  shapeOutside?:
    | Globals
    | 'border-box'
    | 'content-box'
    | 'margin-box'
    | 'none'
    | 'padding-box'
    | (string & {})
    | undefined;
  shapeRendering?:
    | Globals
    | 'auto'
    | 'crispEdges'
    | 'geometricPrecision'
    | 'optimizeSpeed'
    | undefined;
  speak?: Globals | 'always' | 'auto' | 'never' | undefined;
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
  stroke?:
    | Globals
    | 'context-fill'
    | 'context-stroke'
    | 'currentColor'
    | 'none'
    | 'transparent'
    | (string & {})
    | undefined;
  strokeColor?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (string & {})
    | undefined;
  strokeDasharray?:
    | Globals
    | Overrides
    | 'none'
    | (number & {})
    | (string & {})
    | undefined;
  strokeDashoffset?:
    | Globals
    | Overrides
    | (number & {})
    | (string & {})
    | undefined;
  strokeLinecap?: Globals | 'butt' | 'round' | 'square' | undefined;
  strokeLinejoin?: Globals | 'bevel' | 'miter' | 'round' | undefined;
  strokeMiterlimit?: Globals | (number & {}) | (string & {}) | undefined;
  strokeOpacity?: Globals | (number & {}) | (string & {}) | undefined;
  strokeWidth?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
  tabSize?: Globals | Overrides | (number & {}) | (string & {}) | undefined;
  tableLayout?: Globals | 'auto' | 'fixed' | undefined;
  textAlign?:
    | Globals
    | '-khtml-center'
    | '-khtml-left'
    | '-khtml-right'
    | '-moz-center'
    | '-moz-left'
    | '-moz-right'
    | '-webkit-center'
    | '-webkit-left'
    | '-webkit-match-parent'
    | '-webkit-right'
    | 'center'
    | 'end'
    | 'justify'
    | 'left'
    | 'match-parent'
    | 'right'
    | 'start'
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
    | undefined;
  textAnchor?: Globals | 'end' | 'middle' | 'start' | undefined;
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
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  textDecorationSkipInk?: Globals | 'all' | 'auto' | 'none' | undefined;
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
    | undefined;
  textDecorationThickness?:
    | Globals
    | Overrides
    | 'auto'
    | 'from-font'
    | (string & {})
    | undefined;
  textEmphasis?:
    | Globals
    | 'AccentColor'
    | 'AccentColorText'
    | 'ActiveText'
    | 'ButtonBorder'
    | 'ButtonFace'
    | 'ButtonText'
    | 'Canvas'
    | 'CanvasText'
    | 'Field'
    | 'FieldText'
    | 'GrayText'
    | 'Highlight'
    | 'HighlightText'
    | 'LinkText'
    | 'Mark'
    | 'MarkText'
    | 'SelectedItem'
    | 'SelectedItemText'
    | 'VisitedText'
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
  textIndent?: Globals | Overrides | (string & {}) | undefined;
  textJustify?:
    | Globals
    | 'auto'
    | 'distribute'
    | 'inter-character'
    | 'inter-word'
    | 'no-compress'
    | 'none'
    | 'ruby'
    | undefined;
  textOrientation?:
    | Globals
    | 'mixed'
    | 'sideways'
    | 'sideways-right'
    | 'upright'
    | undefined;
  textOverflow?: Globals | 'clip' | 'ellipsis' | (string & {}) | undefined;
  textRendering?:
    | Globals
    | 'auto'
    | 'geometricPrecision'
    | 'optimizeLegibility'
    | 'optimizeSpeed'
    | undefined;
  textShadow?: Globals | 'none' | (string & {}) | undefined;
  textSizeAdjust?: Globals | 'auto' | 'none' | (string & {}) | undefined;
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
    | 'balance'
    | 'nowrap'
    | 'pretty'
    | 'stable'
    | 'wrap'
    | (string & {})
    | undefined;
  textWrapMode?: Globals | 'nowrap' | 'wrap' | undefined;
  textWrapStyle?:
    | Globals
    | 'auto'
    | 'avoid-short-last-line'
    | 'balance'
    | 'pretty'
    | 'stable'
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
  transformStyle?: Globals | 'flat' | 'preserve-3d' | undefined;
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
    | '-moz-isolate'
    | '-moz-isolate-override'
    | '-moz-plaintext'
    | '-webkit-isolate'
    | '-webkit-isolate-override'
    | '-webkit-plaintext'
    | 'bidi-override'
    | 'embed'
    | 'isolate'
    | 'isolate-override'
    | 'normal'
    | 'plaintext'
    | undefined;
  userSelect?:
    | Globals
    | 'all'
    | 'auto'
    | 'contain'
    | 'none'
    | 'text'
    | undefined;
  vectorEffect?:
    | Globals
    | 'fixed-position'
    | 'non-rotation'
    | 'non-scaling-size'
    | 'non-scaling-stroke'
    | 'none'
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
  viewTransitionScope?: Globals | 'all' | 'none' | undefined;
  visibility?: Globals | 'collapse' | 'hidden' | 'visible' | undefined;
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
  voiceFamily?:
    | Globals
    | 'female'
    | 'male'
    | 'neutral'
    | 'preserve'
    | (string & {})
    | undefined;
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
    | 'preserve'
    | 'preserve-breaks'
    | 'preserve-spaces'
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
    | '-moz-available'
    | '-moz-fit-content'
    | '-moz-max-content'
    | '-moz-min-content'
    | '-webkit-fill-available'
    | '-webkit-fit-content'
    | '-webkit-max-content'
    | '-webkit-min-content'
    | 'auto'
    | 'fit-content'
    | 'intrinsic'
    | 'max-content'
    | 'min-content'
    | 'min-intrinsic'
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
  windowDrag?: Globals | 'move' | 'none' | undefined;
  wordBreak?:
    | Globals
    | 'auto-phrase'
    | 'break-all'
    | 'break-word'
    | 'keep-all'
    | 'normal'
    | undefined;
  wordSpacing?: Globals | Overrides | 'normal' | undefined;
  wordWrap?: Globals | 'anywhere' | 'break-word' | 'normal' | undefined;
  wrapInside?: Globals | 'auto' | 'avoid' | undefined;
  writingMode?:
    | Globals
    | 'horizontal-tb'
    | 'lr'
    | 'lr-tb'
    | 'rl'
    | 'rl-tb'
    | 'sideways-lr'
    | 'sideways-rl'
    | 'tb'
    | 'tb-rl'
    | 'vertical-lr'
    | 'vertical-rl'
    | undefined;
  x?: Globals | Overrides | (string & {}) | undefined;
  y?: Globals | Overrides | (string & {}) | undefined;
  zIndex?: Globals | 'auto' | (number & {}) | (string & {}) | undefined;
  zoom?:
    | Globals
    | 'normal'
    | 'reset'
    | (number & {})
    | (string & {})
    | undefined;
}
