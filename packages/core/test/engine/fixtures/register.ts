// Stands in for upstream src/quill.ts: registers the formats the specs rely on.
import Quill from '../../../src/engine/core.js';
import { AlignClass } from '../../../src/engine/formats/align.js';
import { BackgroundStyle } from '../../../src/engine/formats/background.js';
import Blockquote from '../../../src/engine/formats/blockquote.js';
import Bold from '../../../src/engine/formats/bold.js';
import CodeBlock, { Code } from '../../../src/engine/formats/code.js';
import { ColorStyle } from '../../../src/engine/formats/color.js';
import { DirectionClass } from '../../../src/engine/formats/direction.js';
import { FontClass } from '../../../src/engine/formats/font.js';
import Header from '../../../src/engine/formats/header.js';
import Indent from '../../../src/engine/formats/indent.js';
import Italic from '../../../src/engine/formats/italic.js';
import Link from '../../../src/engine/formats/link.js';
import List from '../../../src/engine/formats/list.js';
import { SizeClass } from '../../../src/engine/formats/size.js';
import Strike from '../../../src/engine/formats/strike.js';
import Underline from '../../../src/engine/formats/underline.js';
import Image from './image.js';
import Video from './video.js';

Quill.register(
  {
    'formats/align': AlignClass,
    'formats/direction': DirectionClass,
    'formats/indent': Indent,
    'formats/background': BackgroundStyle,
    'formats/color': ColorStyle,
    'formats/font': FontClass,
    'formats/size': SizeClass,
    'formats/blockquote': Blockquote,
    'formats/code-block': CodeBlock,
    'formats/header': Header,
    'formats/list': List,
    'formats/bold': Bold,
    'formats/code': Code,
    'formats/italic': Italic,
    'formats/link': Link,
    'formats/strike': Strike,
    'formats/underline': Underline,
    'formats/image': Image,
    'formats/video': Video,
  },
  true,
);
