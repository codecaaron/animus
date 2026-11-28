/* oxlint-disable anti-slop/no-shape-in-symbol-names */
import type { Globals } from 'csstype';

export interface SpecificationProperties<Overrides = (string & {}) | 0> {
  animationTrigger?: Globals | 'none' | (string & {}) | undefined;
  baselineSource?:
    | Globals
    | 'auto'
    | 'first'
    | 'last'
    | (string & {})
    | undefined;
  borderShape?: Globals | 'none' | (string & {}) | undefined;
  columnHeight?: Globals | Overrides | 'auto' | (string & {}) | undefined;
  columnRuleBreak?:
    | Globals
    | 'intersection'
    | 'none'
    | 'normal'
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
  columnRuleVisibilityItems?:
    | Globals
    | 'all'
    | 'around'
    | 'between'
    | 'normal'
    | (string & {})
    | undefined;
  columnWrap?: Globals | 'auto' | 'nowrap' | 'wrap' | (string & {}) | undefined;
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
  dynamicRangeLimit?:
    | Globals
    | 'constrained'
    | 'no-limit'
    | 'standard'
    | (string & {})
    | undefined;
  fitTolerance?:
    | Globals
    | Overrides
    | 'infinite'
    | 'normal'
    | (string & {})
    | undefined;
  frameSizing?:
    | Globals
    | 'auto'
    | 'content-block-size'
    | 'content-height'
    | 'content-inline-size'
    | 'content-width'
    | (string & {})
    | undefined;
  interactivity?: Globals | 'auto' | 'inert' | (string & {}) | undefined;
  interestDelay?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayEnd?: Globals | 'normal' | (string & {}) | undefined;
  interestDelayStart?: Globals | 'normal' | (string & {}) | undefined;
  pageBreakAfter?:
    | Globals
    | 'always'
    | 'auto'
    | 'avoid'
    | 'inherit'
    | 'left'
    | 'right'
    | (string & {})
    | undefined;
  pageBreakBefore?:
    | Globals
    | 'always'
    | 'auto'
    | 'avoid'
    | 'inherit'
    | 'left'
    | 'right'
    | (string & {})
    | undefined;
  pageBreakInside?:
    | Globals
    | 'auto'
    | 'avoid'
    | 'inherit'
    | (string & {})
    | undefined;
  readingFlow?:
    | Globals
    | 'flex-flow'
    | 'flex-visual'
    | 'grid-columns'
    | 'grid-order'
    | 'grid-rows'
    | 'normal'
    | 'source-order'
    | (string & {})
    | undefined;
  readingOrder?: Globals | (string & {}) | undefined;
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
    | (string & {})
    | undefined;
  rowRuleColor?:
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
    | (string & {})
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
    | (string & {})
    | undefined;
  ruleColor?:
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
    | (string & {})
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
    | (string & {})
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
  scrollAxisLock?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  scrollMarkerGroup?:
    | Globals
    | 'after'
    | 'before'
    | 'links'
    | 'none'
    | 'tabs'
    | (string & {})
    | undefined;
  scrollTargetGroup?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  textDecorationInset?:
    | Globals
    | Overrides
    | 'auto'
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
  textFit?: Globals | 'grow' | 'none' | 'shrink' | (string & {}) | undefined;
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
  timelineTriggerSource?: Globals | 'auto' | 'none' | (string & {}) | undefined;
  triggerScope?: Globals | 'all' | 'none' | (string & {}) | undefined;
  viewTransitionScope?: Globals | 'all' | 'none' | (string & {}) | undefined;
  windowDrag?: Globals | 'move' | 'none' | (string & {}) | undefined;
}
