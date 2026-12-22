/**
 * Bundled open-source (OFL) fonts. Only the URLs are imported here — a font file is
 * downloaded only when a resume actually uses it.
 */
import inter400 from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url';
import inter400i from '@expo-google-fonts/inter/400Regular_Italic/Inter_400Regular_Italic.ttf?url';
import inter700 from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url';
import inter700i from '@expo-google-fonts/inter/700Bold_Italic/Inter_700Bold_Italic.ttf?url';
import ss400 from '@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf?url';
import ss400i from '@expo-google-fonts/source-sans-3/400Regular_Italic/SourceSans3_400Regular_Italic.ttf?url';
import ss700 from '@expo-google-fonts/source-sans-3/700Bold/SourceSans3_700Bold.ttf?url';
import ss700i from '@expo-google-fonts/source-sans-3/700Bold_Italic/SourceSans3_700Bold_Italic.ttf?url';
import carlito400 from '@expo-google-fonts/carlito/400Regular/Carlito_400Regular.ttf?url';
import carlito400i from '@expo-google-fonts/carlito/400Regular_Italic/Carlito_400Regular_Italic.ttf?url';
import carlito700 from '@expo-google-fonts/carlito/700Bold/Carlito_700Bold.ttf?url';
import carlito700i from '@expo-google-fonts/carlito/700Bold_Italic/Carlito_700Bold_Italic.ttf?url';
import plex400 from '@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf?url';
import plex400i from '@expo-google-fonts/ibm-plex-sans/400Regular_Italic/IBMPlexSans_400Regular_Italic.ttf?url';
import plex700 from '@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf?url';
import plex700i from '@expo-google-fonts/ibm-plex-sans/700Bold_Italic/IBMPlexSans_700Bold_Italic.ttf?url';
import noto400 from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import noto400i from '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf?url';
import noto700 from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
import noto700i from '@expo-google-fonts/noto-sans/700Bold_Italic/NotoSans_700Bold_Italic.ttf?url';
import serif400 from '@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf?url';
import serif400i from '@expo-google-fonts/source-serif-4/400Regular_Italic/SourceSerif4_400Regular_Italic.ttf?url';
import serif700 from '@expo-google-fonts/source-serif-4/700Bold/SourceSerif4_700Bold.ttf?url';
import serif700i from '@expo-google-fonts/source-serif-4/700Bold_Italic/SourceSerif4_700Bold_Italic.ttf?url';
import garamond400 from '@expo-google-fonts/eb-garamond/400Regular/EBGaramond_400Regular.ttf?url';
import garamond400i from '@expo-google-fonts/eb-garamond/400Regular_Italic/EBGaramond_400Regular_Italic.ttf?url';
import garamond700 from '@expo-google-fonts/eb-garamond/700Bold/EBGaramond_700Bold.ttf?url';
import garamond700i from '@expo-google-fonts/eb-garamond/700Bold_Italic/EBGaramond_700Bold_Italic.ttf?url';
import merri400 from '@expo-google-fonts/merriweather/400Regular/Merriweather_400Regular.ttf?url';
import merri400i from '@expo-google-fonts/merriweather/400Regular_Italic/Merriweather_400Regular_Italic.ttf?url';
import merri700 from '@expo-google-fonts/merriweather/700Bold/Merriweather_700Bold.ttf?url';
import merri700i from '@expo-google-fonts/merriweather/700Bold_Italic/Merriweather_700Bold_Italic.ttf?url';
import notoserif400 from '@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf?url';
import notoserif400i from '@expo-google-fonts/noto-serif/400Regular_Italic/NotoSerif_400Regular_Italic.ttf?url';
import notoserif700 from '@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf?url';
import notoserif700i from '@expo-google-fonts/noto-serif/700Bold_Italic/NotoSerif_700Bold_Italic.ttf?url';
import mono400 from '@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf?url';
import mono700 from '@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf?url';
import type { FontId } from '@/lib/model/schema';

export type FontStyle = 'regular' | 'italic' | 'bold' | 'bolditalic';
export type AnyFontId = FontId | 'jetbrains-mono';

export interface FontFamily {
  id: AnyFontId;
  label: string;
  category: 'sans' | 'serif' | 'mono';
  note?: string;
  /** Font name written into DOCX files — chosen to exist on typical Word installs. */
  docxName: string;
  /** Used per character when this family lacks a glyph. */
  fallback: FontId | null;
  files: Record<FontStyle, string>;
}

const styles = (regular: string, italic: string, bold: string, bolditalic: string) => ({
  regular,
  italic,
  bold,
  bolditalic,
});

export const FONT_FAMILIES: Record<AnyFontId, FontFamily> = {
  inter: {
    id: 'inter',
    label: 'Inter',
    category: 'sans',
    note: 'Modern, very legible',
    docxName: 'Calibri',
    fallback: 'noto-sans',
    files: styles(inter400, inter400i, inter700, inter700i),
  },
  'source-sans': {
    id: 'source-sans',
    label: 'Source Sans 3',
    category: 'sans',
    note: 'Compact and clean',
    docxName: 'Calibri',
    fallback: 'noto-sans',
    files: styles(ss400, ss400i, ss700, ss700i),
  },
  carlito: {
    id: 'carlito',
    label: 'Carlito (Calibri style)',
    category: 'sans',
    note: 'Metric-compatible with Calibri',
    docxName: 'Calibri',
    fallback: 'noto-sans',
    files: styles(carlito400, carlito400i, carlito700, carlito700i),
  },
  'plex-sans': {
    id: 'plex-sans',
    label: 'IBM Plex Sans',
    category: 'sans',
    note: 'Technical character',
    docxName: 'Arial',
    fallback: 'noto-sans',
    files: styles(plex400, plex400i, plex700, plex700i),
  },
  'noto-sans': {
    id: 'noto-sans',
    label: 'Noto Sans',
    category: 'sans',
    note: 'Widest language support',
    docxName: 'Arial',
    fallback: null,
    files: styles(noto400, noto400i, noto700, noto700i),
  },
  'source-serif': {
    id: 'source-serif',
    label: 'Source Serif 4',
    category: 'serif',
    note: 'Contemporary serif',
    docxName: 'Cambria',
    fallback: 'noto-serif',
    files: styles(serif400, serif400i, serif700, serif700i),
  },
  garamond: {
    id: 'garamond',
    label: 'EB Garamond',
    category: 'serif',
    note: 'Classic academic',
    docxName: 'Garamond',
    fallback: 'noto-serif',
    files: styles(garamond400, garamond400i, garamond700, garamond700i),
  },
  merriweather: {
    id: 'merriweather',
    label: 'Merriweather',
    category: 'serif',
    note: 'Warm, wide serif',
    docxName: 'Georgia',
    fallback: 'noto-serif',
    files: styles(merri400, merri400i, merri700, merri700i),
  },
  'noto-serif': {
    id: 'noto-serif',
    label: 'Noto Serif',
    category: 'serif',
    note: 'Widest language support',
    docxName: 'Georgia',
    fallback: null,
    files: styles(notoserif400, notoserif400i, notoserif700, notoserif700i),
  },
  'jetbrains-mono': {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'mono',
    docxName: 'Consolas',
    fallback: 'noto-sans',
    files: styles(mono400, mono400, mono700, mono700),
  },
};

export const SELECTABLE_FONTS = (Object.values(FONT_FAMILIES) as FontFamily[]).filter(
  (f): f is FontFamily & { id: FontId } => f.category !== 'mono',
);
